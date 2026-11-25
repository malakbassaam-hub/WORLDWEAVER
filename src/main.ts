import './ui/styles.css';
import { applyEvent } from './core/reducer';
import { WorldStore } from './core/store';
import type { EntityId, WorldEventBody } from './core/types';
import { SceneRenderer, WebGLUnavailableError } from './render/SceneRenderer';
import { buildMorphTransition, createTransitionCoordinator } from './core/presentation';
import { pinClosure } from './director/morph';
import { fetchHealth, requestProposal } from './director/client';
import { DirectorController } from './director/controller';
import type { StudioActions } from './ui/actions';
import { DirectorPanel } from './ui/director';
import { isTypingTarget } from './ui/dom';
import { HierarchyPanel } from './ui/hierarchy';
import { InspectorPanel } from './ui/inspector';
import { SelectionModel } from './ui/selection';
import { StudioShell, type ViewMode } from './ui/shell';
import { TimelinePanel } from './ui/timeline';
import { mountLedgerFutures } from './ui/ledgerFutures';
import { SceneRendererFuturePreviewPresenter } from './render/future-preview-presenter';
import { buildCrystalKingdom } from './worlds/crystalKingdom';
import { worldFingerprint } from './core/fingerprint';
import type { World } from './core/types';
import { createPersistence, startupWorld, type RestoreInfo } from './persistence/controller';
import { browserStorage, LocalSaveSlots } from './persistence/localSave';
import { PersistencePanel } from './ui/persistencePanel';
import { createRebooter, FALLBACK_NOTICE } from './persistence/reboot';
import { SEA_LEVEL } from './render/environment';
import { BlueprintStore } from './worldgen/blueprintStore';
import { requestAiInterpretation } from './worldgen/aiClient';
import { requestAiScene } from './scenekit/aiClient';
import type { BuildableScene } from './ui/sceneModel';
import { buildShowcase } from './worldgen/showcase';
import { buildSceneEnvironment } from './worldgen/sceneEnvironment';
import { buildGeneratedWorld, groundFor, resolveGeneratedSession, worldgenYOffset } from './worldgen/session';
import type { WorldBlueprint } from './worldgen/types';
import { WorldgenPanel } from './ui/worldgenPanel';

/** What a session starts from. `restored` is true for any world loaded from a save or file. */
interface SessionStart {
  readonly world: World;
  readonly restored: boolean;
  readonly notice: string | null;
  readonly baselineFingerprint?: string;
  /** Set when the world was just built by the World Generator. */
  readonly blueprint?: WorldBlueprint;
}

const slots = new LocalSaveSlots(browserStorage());
/** Terrain, water and paths of generated worlds (the save file keeps entities only). */
const blueprints = new BlueprintStore(browserStorage());
/** Health is fetched once; a session reboot (Restore/Import) must not wait on the proxy again. */
let healthOnce: ReturnType<typeof fetchHealth> | null = null;

/**
 * Composition root. Data flow is one-directional:
 *   UI intent -> StudioActions.edit -> WorldStore.dispatch -> reducer
 *   WorldStore change -> renderer.sync + panel.update
 *
 * Restore and Import never dispatch into the live store. They validate a World
 * and call `requestReboot`, which tears this session down and boots a new one
 * whose store, ledger, futures and undo history start from that world
 * (docs/persistence/PERSISTENCE.md, v1 restore policy).
 */
async function boot(
  host: HTMLElement,
  start: SessionStart,
  requestReboot: (world: World, info: RestoreInfo, previous: World) => void,
  replaceSession: (next: SessionStart, previous: World) => void,
) {
  const genesis = start.world;
  // A generated world shows its blueprint's terrain, water and paths.
  const generated = resolveGeneratedSession(genesis, start.blueprint ?? null, blueprints);
  const store = new WorldStore(genesis);
  const selection = new SelectionModel();
  let renderer: SceneRenderer | null = null;
  let lf: ReturnType<typeof mountLedgerFutures> | null = null;

  // World Morph activation is server-side only. Never read import.meta.env in
  // client code (steering rule). The /api/director/health endpoint reports
  // morphEnabled from DIRECTOR_MORPH on the server process. Default off.
  healthOnce ??= fetchHealth();
  const health = await healthOnce;
  const MORPH_ENABLED = health?.morphEnabled === true;

  const shell = new StudioShell(host, genesis, {
    undo: () => actions.undo(),
    redo: () => actions.redo(),
    resetCamera: () => actions.resetCamera(),
    toggleQuality: () => {
      if (!renderer) return;
      const next = renderer.getQuality() === 'cinematic' ? 'performance' : 'cinematic';
      renderer.setQuality(next);
      shell.setQualityLabel(next);
    },
    toggleMode: () => {
      const nextMode: ViewMode = shell.getMode() === 'studio' ? 'immersive' : 'studio';
      shell.setMode(nextMode);
      if (nextMode === 'studio') {
        actions.select(null); // Deselect on exit to immersive
      }
    },
    showHelp: () => shell.showHelpPopover(),
    toggleTools: () => shell.setToolsVisible(!shell.getToolsVisible()),
  });

  const actions: StudioActions = {
    store,
    selection,
    edit(event: WorldEventBody) {
      const probe = applyEvent(store.getState(), { ...event, source: 'user' });
      if (!probe.ok && probe.reason === 'No change.') {
        if ('id' in event) renderer?.revertPreview(event.id);
        return false;
      }
      const result = store.dispatch({ ...event, source: 'user' });
      if (!result.ok && result.reason !== 'No change.') shell.toast(result.reason, 'warn');
      if (!result.ok && 'id' in event) renderer?.revertPreview(event.id);
      return result.ok;
    },
    undo() {
      if (!store.undo()) shell.toast('Nothing to undo.');
    },
    redo() {
      if (!store.redo()) shell.toast('Nothing to redo.');
    },
    select(id: EntityId | null) {
      selection.set(id && store.getState().entities[id] ? id : null);
    },
    focus(id: EntityId) {
      renderer?.focus(id);
    },
    resetCamera() {
      renderer?.resetCamera();
    },
    preview(id, visual) {
      renderer?.previewVisual(id, visual);
    },
    revertPreview(id) {
      renderer?.revertPreview(id);
    },
    notify(message, tone = 'info') {
      shell.toast(message, tone);
    },
    togglePanel(side) {
      // Deprecated - kept for compatibility with ledger/futures
      if (side === 'left' || side === 'right') {
        const toolId = side === 'left' ? 'hierarchy' : 'inspector';
        shell.setActiveTool(shell.getActiveTool() === toolId ? null : toolId);
      } else if (side === 'bottom') {
        shell.setDrawerOpen(!shell.isDrawerOpen());
      }
    },
  };

  const hierarchy = new HierarchyPanel(actions);
  const inspector = new InspectorPanel(actions);
  const timeline = new TimelinePanel(actions, { seq: genesis.seq, entities: genesis.order.length, seed: genesis.seed, restored: start.restored });

  // World persistence (Save / Restore / Export / Import). Mounted before the
  // renderer so it keeps working when WebGL is unavailable.
  const persistence = createPersistence({
    store,
    slots,
    ...(start.baselineFingerprint ? { baselineFingerprint: start.baselineFingerprint } : {}),
    replaceWorld: (world, info) => requestReboot(world, info, store.getState()),
    // Save and Export carry a generated world's terrain in the same file.
    blueprintFor: (world) => (generated.blueprint && generated.blueprint.identity.id === world.id ? generated.blueprint : null),
    // `lf` is mounted later, with the renderer; read it lazily.
    openFutures: () => lf?.manager.list().length ?? 0,
  });
  const persistencePanel = new PersistencePanel(persistence, { notify: (m, t) => shell.toast(m, t) });
  const onBeforeUnload = (e: BeforeUnloadEvent) => {
    if (persistence.status().dirty) e.preventDefault();
  };
  window.addEventListener('beforeunload', onBeforeUnload);
  const disposePersistence = () => {
    window.removeEventListener('beforeunload', onBeforeUnload);
    persistencePanel.dispose();
    persistence.dispose();
  };
  // Shown once the studio is ready (below): renderer start-up can block the main
  // thread for longer than a toast lasts on slow or software GPUs.
  const showNotice = () => {
    if (start.notice) shell.toast(start.notice);
    if (generated.notice) shell.toast(generated.notice, 'warn');
  };

  // Terrain height of a generated session world; shared by the Director,
  // World Morph and Parallel Futures (a future shares its origin's terrain).
  const sessionGround = generated.blueprint ? groundFor(generated.blueprint, SEA_LEVEL) : undefined;

  // AI World Director: talks only to the same-origin proxy at /api/director.
  const director = new DirectorController({
    store,
    request: (body, signal) => requestProposal(body, { signal }),
    health: (signal) => fetchHealth({ signal }),
    morph: { enabled: MORPH_ENABLED },
    // In generated worlds, Director and Morph "add" placements stand on the terrain.
    ...(sessionGround ? { ground: sessionGround } : {}),
  });
  const directorPanel = new DirectorPanel(director, store, {
    onApplied: (entityIds, label) => {
      const first = entityIds.find((id) => store.getState().entities[id]);
      if (first) {
        actions.select(first);
        actions.focus(first);
      }
      shell.toast(`${label} · Undo with Ctrl+Z.`);
    },
    focusEntity: (id) => {
      actions.select(id);
      actions.focus(id);
    },
  });
  void director.refreshHealth();

  // World Generator: deterministic WorldGen planning (not AI). Building a
  // candidate replaces the session world, like Import (v1 restore policy).
  const buildBlueprint = (bp: WorldBlueprint, origin: string) => {
    const built = buildGeneratedWorld(bp, SEA_LEVEL);
    if (!built.ok) {
      shell.toast(`The world could not be built: ${built.reason}`, 'warn');
      return;
    }
    const stored = blueprints.save(bp);
    const keep = stored.ok ? 'Save or Export to keep it.' : stored.message;
    replaceSession(
      {
        world: built.world,
        restored: false,
        notice: `Built "${bp.identity.title}" with ${built.world.order.length} editable objects (${origin}). ${keep} Undo history, the ledger and futures start fresh.`,
        blueprint: bp,
      },
      store.getState(),
    );
  };
  // Realistic scene: catalog assets laid out deterministically; the world is already built and validated.
  const buildSceneSession = (scene: BuildableScene) => {
    const bp = scene.blueprint;
    const stored = blueprints.save(bp);
    const keep = stored.ok ? 'Save or Export to keep it.' : stored.message;
    const origin = bp.identity.generator.aiInference ? 'Gemini plan, deterministic layout' : 'keyword plan, not AI';
    replaceSession(
      {
        world: scene.world,
        restored: false,
        notice: `Built "${bp.identity.title}" with ${scene.world.order.length} editable objects (${origin}). ${keep} Undo history, the ledger and futures start fresh.`,
        blueprint: bp,
      },
      store.getState(),
    );
  };
  const worldgenPanel = new WorldgenPanel({
    scene: {
      studioSeaLevel: SEA_LEVEL,
      interpret: (prompt, signal) => requestAiScene(prompt, { signal }),
      build: buildSceneSession,
    },
    // Say who interpreted the prompt, from the blueprint's own provenance.
    build: (bp) => buildBlueprint(bp, bp.identity.generator.aiInference ? 'Gemini interpretation, deterministic layout' : 'deterministic planner, not AI'),
    loadShowcase: () => {
      const showcase = buildShowcase();
      if (!showcase.ok) shell.toast(showcase.message, 'warn');
      else buildBlueprint(showcase.blueprint, 'showcase, deterministic planner, not AI');
    },
    loadCrystalKingdom: () =>
      replaceSession({ world: buildCrystalKingdom(), restored: false, notice: 'Crystal Kingdom loaded. Undo history, the ledger and futures start fresh.' }, store.getState()),
    hasUnsavedWork: () => persistence.status().dirty || (lf?.manager.list().length ?? 0) > 0,
    currentBlueprintId: generated.blueprint?.identity.id ?? null,
    currentWorldNotice: generated.notice,
    // Gemini interpretation through the same-origin proxy; the key stays on the server.
    ai: {
      available: health?.liveReady === true,
      model: health?.model ?? 'unknown',
      interpret: (prompt, signal) => requestAiInterpretation(prompt, { signal }),
    },
  });

  // Register tools in the dock (order matters for display)
  shell.registerTool({ id: 'hierarchy', label: 'Scene Hierarchy', iconName: 'hierarchy', element: hierarchy.element });
  shell.registerTool({ id: 'director', label: 'AI World Director', iconName: 'director', element: directorPanel.element });
  shell.registerTool({ id: 'worldgen', label: 'World Generator', iconName: 'spark', element: worldgenPanel.element });
  shell.registerTool({ id: 'inspector', label: 'Inspector', iconName: 'inspector', element: inspector.element });
  shell.registerTool({ id: 'persistence', label: 'World File', iconName: 'ledger', element: persistencePanel.element });
  shell.registerTool({ id: 'timeline', label: 'Timeline', iconName: 'timeline', element: timeline.element });

  // Mount Causal Ledger and Parallel Futures panels (per docs/ledger-futures/UI_INTEGRATION.md).
  // The presenter bridges Kiro's FuturePreviewPresenter contract to Kilo's
  // SceneRenderer previewFuture/cancelFuture API.
  lf = mountLedgerFutures({
    store,
    initial: genesis,
    request: (body, signal) => requestProposal(body, { signal }),
    morphEnabled: MORPH_ENABLED,
    presenter: new SceneRendererFuturePreviewPresenter(renderer!),
    ...(sessionGround ? { ground: sessionGround } : {}),
    notify: (message, tone) => shell.toast(message, tone),
    focusEntity: (id) => {
      actions.select(id);
      actions.focus(id);
    },
    reducedMotion: () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false,
    onError: (e) => console.error(e),
    togglePanel: (side) => {
      if (side === 'bottom') shell.setDrawerOpen(!shell.isDrawerOpen());
    },
  });

  // Register ledger and futures tools after mount
  if (lf?.ledger?.element) shell.registerTool({ id: 'ledger', label: 'Causal Ledger', iconName: 'ledger', element: lf.ledger.element });
  if (lf?.futures?.element) shell.registerTool({ id: 'futures', label: 'Parallel Futures', iconName: 'futures', element: lf.futures.element });

  // Timeline and Ledger go in the bottom drawer
  shell.appendToDrawer(timeline.element);
  if (lf?.ledger?.element) shell.appendToDrawer(lf.ledger.element);
  if (lf?.futures?.element) shell.appendToDrawer(lf.futures.element);

  const render = () => {
    const world = store.getState();
    renderer?.sync(world);
    renderer?.setSelection(selection.get());
    hierarchy.update(world);
    inspector.update(world);
    timeline.update(world, store.getLog());
    shell.setHistory(store.canUndo(), store.canRedo());
  };

  // World Morph transition coordinator (renderer side, Kilo Code).
  // Wired per docs/world-morph/KILO_HANDOFF.md §2b. Assigned after the
  // renderer exists so the presenter is wired immediately.
  let transitions: ReturnType<typeof createTransitionCoordinator> | null = null;

  try {
    renderer = new SceneRenderer(
      shell.viewport,
      {
        onSelect: (id) => actions.select(id),
        onHover: (id, x, y) => shell.showTooltip(id ? (store.getState().entities[id]?.name ?? null) : null, x, y),
        onContextLost: () => {
          shell.showFallback('The 3D context was lost', 'The GPU reset or ran out of memory. The viewport will restore automatically.');
          transitions?.cancel();
          lf?.onContextLost();
        },
        onContextRestored: () => {
          if (!renderer) return;
          renderer.sync(store.getState());
          renderer.setSelection(selection.get());
          shell.hideFallback(renderer.domElement);
          shell.setQualityLabel(renderer.getQuality());
          lf?.onContextRestored();
        },
      },
      genesis.seed,
    );
    shell.setQualityLabel(renderer.getQuality());
    // Not shown in the UI: lets tests and reports say whether WebGL is software (SwiftShader) or a real GPU.
    document.documentElement.dataset.wwGpu = renderer.getGpuInfo().class;
    shell.setStats(`WebGL ${renderer.getWebGLVersion()} · ${renderer.getQuality()} quality`);
    if (generated.blueprint) {
      const bp = generated.blueprint;
      renderer.setWorldgenEnvironment(buildSceneEnvironment(bp, { yOffset: worldgenYOffset(bp, SEA_LEVEL) }));
      // Cinematic opening: a wide, high glide into the blueprint's establishing shot.
      renderer.playIntro();
    }
    // Exposed for browser tests and debugging: which blueprint's terrain and look are on screen.
    shell.viewport.dataset.worldgenLayer = renderer.getWorldgenBlueprintId() ?? 'none';
    shell.viewport.dataset.atmosphere = renderer.getAtmosphereLabel() ?? 'luminous-night';

    transitions = createTransitionCoordinator(
      { play: (t) => renderer!.playTransition(t), cancel: () => renderer!.cancelTransition() },
      {
        reducedMotion: () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false,
        performanceMode: () => renderer!.getQuality() === 'performance',
      },
    );

    let previous = store.getState();
    const unsubscribeStore = store.subscribe((world, log) => {
      const id = selection.get();
      if (id && !store.getState().entities[id]) selection.set(null);
      const entry = log.at(-1);
      if (entry?.kind === 'batch' && entry.ok && entry.meta?.details?.kind === 'morph' && entry.events) {
        void transitions!.play(buildMorphTransition(previous, world, entry.events, pinClosure(previous).pinned));
      } else {
        transitions!.cancel(); // undo, redo, any edit or rejected entry
      }
      previous = world;
      render();
    });
    const unsubscribeSelection = selection.subscribe((id) => renderer?.setSelection(id));
    render();

    const onKey = (event: KeyboardEvent) => {
      if (isTypingTarget(event.target)) return;
      const mod = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();
      if (mod && key === 'z') {
        event.preventDefault();
        if (event.shiftKey) actions.redo();
        else actions.undo();
      } else if (mod && key === 'y') {
        event.preventDefault();
        actions.redo();
      } else if (!mod && key === 'escape') {
        if (shell.getMode() === 'immersive') {
          shell.setMode('studio');
        } else if (shell.getActiveTool()) {
          shell.setActiveTool(null);
        } else if (shell.isDrawerOpen()) {
          shell.setDrawerOpen(false);
        } else {
          actions.select(null);
        }
      } else if (!mod && key === 'f') {
        const id = selection.get();
        if (id) actions.focus(id);
      } else if (!mod && key === 'home') {
        actions.resetCamera();
      } else if (!mod && key === 't') {
        // Toggle tools visibility
        shell.setToolsVisible(!shell.getToolsVisible());
      } else if (!mod && key === 'b') {
        // Toggle bottom drawer
        shell.setDrawerOpen(!shell.isDrawerOpen());
      }
    };
    window.addEventListener('keydown', onKey);

    const statsTimer = window.setInterval(() => {
      if (!renderer) return;
      const s = renderer.getStats();
      shell.setStats(`${s.fps} fps · ${s.drawCalls} draws · ${(s.triangles / 1000).toFixed(0)}k tris · ${s.entities} entities`);
    }, 500);

    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        shell.ready();
        showNotice();
      }),
    );

    return () => {
      window.removeEventListener('keydown', onKey);
      window.clearInterval(statsTimer);
      disposePersistence();
      lf?.dispose();
      worldgenPanel.dispose();
      directorPanel.dispose();
      director.dispose();
      unsubscribeStore();
      unsubscribeSelection();
      const canvas = renderer?.domElement;
      renderer?.dispose();
      // Restore and Import reboot the session; without this each old context
      // lingers until garbage collection (WW-033). dispose() has already removed
      // the renderer's context-loss listeners, so this triggers no UI.
      releaseWebGLContext(canvas);
      host.replaceChildren();
    };
  } catch (error) {
    renderer = null;
    if (error instanceof WebGLUnavailableError) {
      shell.showFallback(
        '3D viewport unavailable',
        `${error.message} WebGL1: ${error.webgl1 ? 'yes' : 'no'}, WebGL2: ${error.webgl2 ? 'yes' : 'no'}. Enable hardware acceleration, update GPU drivers, or try Chrome/Firefox/Edge. Panels still work.`,
      );
    } else {
      const message = `The renderer failed to start: ${(error as Error).message}`;
      shell.showFallback('3D viewport unavailable', message);
    }
    shell.setQualityLabel('unavailable');
    console.error(error);
    // Still render without a renderer so panels work.
    render();
    showNotice();
    return () => {
      disposePersistence();
      lf?.dispose();
      worldgenPanel.dispose();
      directorPanel.dispose();
      director.dispose();
      host.replaceChildren();
    };
  }
}

/** Frees a disposed renderer's WebGL context now instead of at garbage collection. Best effort. */
function releaseWebGLContext(canvas: HTMLCanvasElement | undefined): void {
  if (!canvas) return;
  try {
    // getContext returns the canvas's existing context (null for the other WebGL version).
    const gl = (canvas.getContext('webgl2') ?? canvas.getContext('webgl')) as WebGLRenderingContext | null;
    if (gl && !gl.isContextLost()) gl.getExtension('WEBGL_lose_context')?.loseContext();
  } catch {
    /* the context is released at garbage collection instead */
  }
}

const appElement = document.getElementById('app');
if (!appElement) throw new Error('#app element missing');
const host: HTMLElement = appElement;

/**
 * Restore and Import replace the whole session through `rebooter`
 * (src/persistence/reboot.ts): deferred out of the click handler, falling back
 * to the previous world if the new session fails to start.
 */
function loadNotice(info: RestoreInfo): string {
  if (info.recoveredFrom) return `The latest local save was damaged (${info.recoveredFrom}). The backup was restored. Undo history, the ledger and futures start fresh.`;
  return `${info.source === 'import' ? 'World imported.' : 'Local save restored.'}${info.blueprint ? ' Terrain, water and paths included.' : ''} Undo history, the ledger and futures start fresh.`;
}

const rebooter = createRebooter<SessionStart>({
  launch: (session) => boot(host, session, requestReboot, replaceSession),
  clearHost: () => host.replaceChildren(),
  report: (error) => console.error(error),
  showFatal: (message) => {
    const p = document.createElement('p');
    p.className = 'ww-fatal';
    p.setAttribute('role', 'alert');
    p.textContent = message;
    host.replaceChildren(p);
  },
});

function requestReboot(world: World, info: RestoreInfo, previous: World): void {
  // A file or save that carried verified terrain makes the world complete on
  // this device: keep it for later reloads and hand it to the new session.
  const blueprint = info.blueprint ?? undefined;
  if (blueprint) blueprints.save(blueprint);
  void rebooter.request(
    { world, restored: true, notice: loadNotice(info), baselineFingerprint: worldFingerprint(world), ...(blueprint ? { blueprint } : {}) },
    { world: previous, restored: false, notice: FALLBACK_NOTICE, baselineFingerprint: worldFingerprint(previous) },
  );
}

/**
 * Replaces the session with a new world (World Generator build, or back to the
 * Crystal Kingdom). Falls back to the previous world if the new session fails;
 * a generated previous world gets its terrain back from the blueprint store.
 */
function replaceSession(next: SessionStart, previous: World): void {
  void rebooter.request(next, { world: previous, restored: false, notice: FALLBACK_NOTICE, baselineFingerprint: worldFingerprint(previous) });
}

const initial = startupWorld(slots, buildCrystalKingdom);
void rebooter.start({ world: initial.world, restored: initial.from !== 'fresh', notice: initial.notice, ...(initial.baselineFingerprint ? { baselineFingerprint: initial.baselineFingerprint } : {}) });
if (import.meta.hot) import.meta.hot.dispose(() => rebooter.dispose());