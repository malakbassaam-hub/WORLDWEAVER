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
import { h, icon, isTypingTarget } from './ui/dom';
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
import type { SavedHistory } from './persistence/saveFile';
import { replayStore } from './core/replay';
import { restoreFutures, serializeFutures, type SerializedFuture } from './core/futures';
import { createRebooter, FALLBACK_NOTICE } from './persistence/reboot';
import { SEA_LEVEL } from './render/environment';
import { BlueprintStore } from './worldgen/blueprintStore';
import { requestAiImageWorld, requestAiInterpretation } from './worldgen/aiClient';
import { requestAiImageScene, requestAiScene } from './scenekit/aiClient';
import type { BuildableScene } from './ui/sceneModel';
import { CommandBar } from './ui/commandBar';
import { engineScene } from './engine/session';
import { adaptiveLiving } from './engine/worlds/adaptiveLiving';
import { Gallery } from './ui/gallery';
import { buildWorldContext } from './director/context';
import { createCaptureAdapter } from './director/humanlensCaptureAdapter';
import { runLiveHumanLensSession } from './director/humanlensSession';
import { createHumanLensSystem } from './ui/humanLensProgress';
import { buildGuidedRoute } from './engine/guidedWalk';
import { GuidedWalkPlayer } from './ui/guidedWalkPlayer';
import { isEngineWorld, openingsOf, roomsOf } from './engine/worldQuery';
import { modelCosts } from './render/scenekit-archetypes';
import { buildShowcase } from './worldgen/showcase';
import { buildSceneEnvironment } from './worldgen/sceneEnvironment';
import { buildGeneratedWorld, groundFor, resolveGeneratedSession, worldgenYOffset } from './worldgen/session';
import type { WorldBlueprint } from './worldgen/types';
import { AIWorldStudio } from './ui/aiWorldStudio';
import { LivingCharacters } from './ui/livingCharacters';
import { CausalLedgerPanel } from './ui/causalLedgerPanel';
import { importPrompt, precheckFile } from './ui/persistenceModel';
import type { ImportCheck } from './persistence/controller';
import { MAX_IMPORT_BYTES } from './persistence/controller';
import { NovaReception } from './humanova/novaReception';
import { HumanovaZoneManager } from './humanova/zoneAdapter';
import { HUMANOVA_ZONES } from './humanova/zoneRegistry';

const slots = new LocalSaveSlots(browserStorage());
const blueprints = new BlueprintStore(browserStorage());
let healthOnce: ReturnType<typeof fetchHealth> | null = null;

interface SessionStart {
  readonly world: World;
  readonly restored: boolean;
  readonly notice: string | null;
  readonly baselineFingerprint?: string;
  readonly blueprint?: WorldBlueprint;
  /** Verified session history (initial world + log) to restore the ledger and undo/redo. */
  readonly history?: SavedHistory | null;
  /** Open Parallel Futures to rehydrate (against history) after the store is built. */
  readonly futures?: readonly SerializedFuture[] | null;
  /**
   * HUMANOVA "Guided Tour with NOVA" entry (2026-11-29): once this session is ready, start the
   * existing Guided Walk Experience automatically, exactly as if the user had pressed Walk. Not
   * a second navigation system — it calls the same `toggleWalk()` the Walk button and the `G`
   * key already use.
   */
  readonly autoGuidedWalk?: boolean;
  /**
   * Flat-floor interior walk start (2026-11-29 renderer fix), from the originating `WorldSpec`'s
   * own `walk` field, when this session was built directly from an engine `WorldSpec` (not every
   * engine-built scene has one available at this call site; CommandBar/Director-built scenekit
   * interiors do not carry a `WorldSpec` forward today and fall back to the guided route's own
   * entry point instead, same as before this fix).
   */
  readonly interiorWalk?: { readonly x: number; readonly z: number; readonly lookX: number; readonly lookZ: number };
  /**
   * HUMANOVA reception session (2026-11-29): adds the reception-only NOVA presentation object
   * near the entrance and shows an "Open the AI World Studio" control. Not set for ordinary
   * Studio sessions (Crystal Kingdom, a save, a generated/described world), which look exactly
   * as they always did.
   */
  readonly humanova?: boolean;
  /**
   * Live-AI scene build waiting for its post-boot HumanLens visual review. Attached when
   * `buildSceneSession` queues a reboot so HumanLens captures and edits the NEW booted world
   * and renderer rather than the pre-reboot session that is being torn down.
   */
  pendingHumanLens?: { readonly prompt: string; readonly requirements: readonly string[] };
}

function sceneRequirements(scene: BuildableScene): string[] {
  const plan = scene.built.plan;
  const reqs: string[] = [];
  if (plan.kind === 'interior') {
    for (const r of plan.rooms.slice(0, 6)) reqs.push(r.label);
    if (plan.style?.glazing === 'glass-walls') reqs.push('glass walls');
    if (plan.accessible) reqs.push('accessible clearances and doorways');
  } else {
    for (const g of plan.gardens.slice(0, 2)) reqs.push(g.name);
  }
  return reqs.slice(0, 12);
}

function interiorCaptureViews(world: World): { readonly entry?: { x: number; z: number; lookX: number; lookZ: number }; readonly functional?: { x: number; z: number; lookX: number; lookZ: number } } | undefined {
  if (!isEngineWorld(world)) return undefined;
  const rooms = roomsOf(world);
  const entry = fallbackInteriorWalkStart(world);
  const second = rooms.length > 1 ? rooms[1]! : rooms[0];
  const functional = second ? { x: second.cx - second.w * 0.25, z: second.cz - second.d * 0.25, lookX: second.cx, lookZ: second.cz } : undefined;
  if (!entry && !functional) return undefined;
  return { ...(entry ? { entry } : {}), ...(functional ? { functional } : {}) };
}

let lastCreatePrompt = '';

async function boot(
  host: HTMLElement,
  start: SessionStart,
  requestReboot: (world: World, info: RestoreInfo, previous: World) => void,
  replaceSession: (next: SessionStart, previous: World) => void,
) {
  const genesis = start.world;
  const generated = resolveGeneratedSession(genesis, start.blueprint ?? null, blueprints);
  // When a save carries verified history, rebuild the store by replaying its log so the
  // Causal Ledger and undo/redo survive the reload; otherwise start a fresh store.
  const history = start.history ?? null;
  const replayed = history ? replayStore(history.initial, history.log) : null;
  const store = replayed ? replayed.store : new WorldStore(genesis);
  const replayInitial = history ? history.initial : genesis;
  const selection = new SelectionModel();
  let renderer: SceneRenderer | null = null;
  // Tracks the in-flight automatic HumanLens review (if any), so creating a new live scene can
  // cancel a stale one instead of letting two overlap against the same renderer/world.
  let currentHumanLensReview: { readonly controller: AbortController; readonly host: HTMLElement } | null = null;
  let lf: ReturnType<typeof mountLedgerFutures> | null = null;
  let queuedSceneSession: { readonly session: SessionStart; readonly requirements: readonly string[] } | null = null;

  healthOnce ??= fetchHealth();
  const health = await healthOnce;
  const MORPH_ENABLED = health?.morphEnabled === true;

  let confirmDialog: HTMLElement | null = null;
  const closeConfirm = () => {
    if (confirmDialog) { confirmDialog.remove(); confirmDialog = null; }
  };
  const showConfirm = (text: string, action: string, run: () => void): void => {
    if (confirmDialog) confirmDialog.remove();
    const backdrop = h('div', { class: 'ww-confirm-backdrop', attrs: { 'aria-hidden': 'true' }, on: { click: () => closeConfirm() } });
    const panel = h('div', { class: 'ww-confirm-panel ww-glass', attrs: { role: 'dialog', 'aria-modal': 'true', 'aria-label': text } }, [
      h('p', { class: 'ww-confirm-text', text }),
      h('div', { class: 'ww-btn-row' }, [
        h('button', { class: 'ww-btn is-primary', text: action, attrs: { type: 'button' }, on: { click: () => { closeConfirm(); run(); } } }),
        h('button', { class: 'ww-btn', text: 'Cancel', attrs: { type: 'button' }, on: { click: closeConfirm } }),
      ]),
    ]);
    confirmDialog = h('div', { class: 'ww-confirm-dialog', attrs: { role: 'presentation' } }, [backdrop, panel]);
    host.append(confirmDialog);
  };
  /**
   * Promise form of `showConfirm`, used by the HumanLens approval gate: HumanLens recommends
   * repairs, the user decides. Resolves true only when the user explicitly accepts; a dismissed
   * dialog, a throwing render or a cancel all resolve false (never consent by default).
   */
  const confirmAsync = (text: string, action: string): Promise<boolean> =>
    new Promise((resolve) => {
      if (confirmDialog) confirmDialog.remove();
      const finish = (value: boolean) => {
        closeConfirm();
        resolve(value);
      };
      const backdrop = h('div', { class: 'ww-confirm-backdrop', attrs: { 'aria-hidden': 'true' }, on: { click: () => finish(false) } });
      const panel = h('div', { class: 'ww-confirm-panel ww-glass', attrs: { role: 'dialog', 'aria-modal': 'true', 'aria-label': text } }, [
        h('p', { class: 'ww-confirm-text', text }),
        h('div', { class: 'ww-btn-row' }, [
          h('button', { class: 'ww-btn is-primary', text: action, attrs: { type: 'button' }, on: { click: () => finish(true) } }),
          h('button', { class: 'ww-btn', text: 'Cancel', attrs: { type: 'button' }, on: { click: () => finish(false) } }),
        ]),
      ]);
      confirmDialog = h('div', { class: 'ww-confirm-dialog', attrs: { role: 'presentation' } }, [backdrop, panel]);
      host.append(confirmDialog);
    });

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
      if (nextMode === 'studio') stopWalk();
      shell.setMode(nextMode);
      if (nextMode === 'studio') {
        actions.select(null);
      }
    },
    showHelp: () => shell.showHelpPopover(),
    toggleTools: () => shell.setToolsVisible(!shell.getToolsVisible()),
    saveWorld: () => {
      const r = persistence.save();
      if (r.ok) shell.toast('World saved in this browser.');
      else shell.toast(r.message, 'warn');
    },
    restoreWorld: () => {
      const c = persistence.confirmation();
      if (!c.required) return void persistence.restoreLocal();
      showConfirm(`Restore the local save? ${c.reason}`, 'Restore', () => persistence.restoreLocal());
    },
    exportWorld: () => {
      const r = persistence.exportFile();
      if (!r.ok) return void shell.toast(r.message, 'warn');
      if (lastExportUrl) URL.revokeObjectURL(lastExportUrl);
      lastExportUrl = URL.createObjectURL(new Blob([r.file.text], { type: r.file.mime }));
      const a = h('a', { attrs: { href: lastExportUrl, download: r.file.filename } });
      document.body.append(a);
      a.click();
      a.remove();
      shell.toast(`Exported ${r.file.filename}.`);
    },
    exportGlb: () => {
      if (!renderer) return void shell.toast('The 3D viewport is not available, so there is nothing to export.', 'warn');
      const name = store.getState().name.replace(/[^a-z0-9-_]+/gi, '-').replace(/^-+|-+$/g, '') || 'world';
      void renderer.exportGlb().then((r) => {
        if (!r.ok) return void shell.toast(`GLB export failed: ${r.message}`, 'warn');
        if (lastExportUrl) URL.revokeObjectURL(lastExportUrl);
        lastExportUrl = URL.createObjectURL(new Blob([r.data], { type: r.mime }));
        const a = h('a', { attrs: { href: lastExportUrl, download: `${name}.glb` } });
        document.body.append(a);
        a.click();
        a.remove();
        shell.toast(`Downloaded ${name}.glb.`);
      });
    },
    importWorld: () => {
      importFileInput.click();
    },
    renameWorld: (name) => {
      actions.rename(name);
    },
  });

  let lastExportUrl: string | null = null;
  const importFileInput = h('input', { attrs: { type: 'file', accept: '.world,.json,application/json', 'aria-label': 'Import a world file', hidden: '' } });
  importFileInput.addEventListener('change', async () => {
    const file = importFileInput.files?.[0];
    importFileInput.value = '';
    if (!file) return;
    const pre = precheckFile(file);
    if (pre) return void shell.toast(pre, 'warn');
    let text: string;
    try {
      text = await file.slice(0, MAX_IMPORT_BYTES + 1).text();
    } catch {
      return void shell.toast('The file could not be read.', 'warn');
    }
    const check: ImportCheck = persistence.checkImport(text);
    if (!check.ok) return void shell.toast(`Import refused: ${check.message}`, 'warn');
    const c = persistence.confirmation();
    if (!c.required) return void persistence.applyImport(check);
    showConfirm(importPrompt(check, c.reason), 'Import', () => persistence.applyImport(check));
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
    rename(name: string) {
      const trimmed = name.trim();
      if (!trimmed) {
        shell.toast('The world name cannot be empty.', 'warn');
        return false;
      }
      const ok = actions.edit({ type: 'world/renamed', name: trimmed });
      if (ok) shell.setWorldName(store.getState().name);
      return ok;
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
    togglePanel() {
      shell.setActiveTool(null);
    },
  };

  const persistence = createPersistence({
    store,
    slots,
    ...(start.baselineFingerprint ? { baselineFingerprint: start.baselineFingerprint } : {}),
    replaceWorld: (world, info) => requestReboot(world, info, store.getState()),
    blueprintFor: (world) => (generated.blueprint && generated.blueprint.identity.id === world.id ? generated.blueprint : null),
    historyFor: () => (history ? { initial: history.initial, log: store.getLog() } : null),
    futuresFor: () => (lf ? serializeFutures(lf.manager) : []),
    openFutures: () => lf?.manager.list().length ?? 0,
  });
  // Walking. Default is the Guided Walk Experience (2026-11-28): an automatic, layout-aware tour
  // of the generated world's actual rooms, derived from src/engine/guidedWalk.ts and played back
  // through the SAME SceneRenderer walk primitives manual WASD already used (no second camera
  // system). Manual exploration remains available as an explicit opt-out. Leaves immersive mode
  // when either mode ends.
  let guidedWalk: GuidedWalkPlayer | null = null;
  const guidedWalkControls = h('div', { class: 'ww-guided-walk-controls', attrs: { hidden: '' } }, [
    h('button', { class: 'ww-btn is-ghost', attrs: { type: 'button', 'data-testid': 'walk-pause' }, text: 'Pause', on: { click: () => guidedWalk?.pause() } }),
    h('button', { class: 'ww-btn is-ghost', attrs: { type: 'button', 'data-testid': 'walk-resume' }, text: 'Resume', on: { click: () => guidedWalk?.resume() } }),
    h('button', { class: 'ww-btn is-ghost', attrs: { type: 'button', 'data-testid': 'walk-replay' }, text: 'Replay', on: { click: () => guidedWalk?.replay() } }),
    h('button', { class: 'ww-btn is-ghost', attrs: { type: 'button', 'data-testid': 'walk-manual' }, text: 'Walk manually', on: { click: () => startManualWalk() } }),
    h('button', { class: 'ww-btn is-ghost', attrs: { type: 'button', 'data-testid': 'walk-exit' }, text: 'Exit', on: { click: () => stopWalk() } }),
  ]);
  shell.root.append(guidedWalkControls);
  const stopWalk = () => {
    guidedWalk?.exit();
    guidedWalk = null;
    if (renderer?.isWalking()) renderer.exitWalk();
    shell.root.classList.remove('is-walking');
    guidedWalkControls.setAttribute('hidden', '');
    shell.setMode('studio');
  };
  /** Explicit opt-out: leaves the guided tour running state behind and starts plain WASD walking. */
  const startManualWalk = () => {
    if (!renderer) return;
    guidedWalk?.exit();
    guidedWalk = null;
    guidedWalkControls.setAttribute('hidden', '');
    if (!renderer.isWalking() && !renderer.enterWalk()) return;
    shell.toast('Walking manually: W A S D to move, Shift to hurry, drag to look, Esc to leave.');
  };
  const toggleWalk = () => {
    if (!renderer) return;
    if (renderer.isWalking() || guidedWalk) {
      stopWalk();
      return;
    }
    if (!renderer.canWalk()) {
      // `canWalk()` currently requires a WorldGen terrain layer (SceneRenderer.ts's
      // `worldgenEnv`), which an engine-built interior scene (a home, clinic, museum or lab from
      // the shared generation pipeline) never sets. The route/player code below already handles
      // these worlds correctly (flat floors, real rooms); only the renderer's own walk-mode gate
      // does not yet recognize them as walkable. Reported specifically rather than with the
      // generic "no ground" message, and tracked as an explicit cross-worktree integration item:
      // see docs/integration/GUIDED_WALK_RENDERER_CONTRACT.md.
      const msg = isEngineWorld(store.getState())
        ? 'Walking in a generated interior is not available yet (a renderer-side limitation, tracked for Kilo). The world itself is ready to tour once that is resolved.'
        : 'Walking needs a generated world with ground. Create a scene first.';
      shell.toast(msg, 'warn');
      return;
    }
    shell.setMode('immersive');
    const route = buildGuidedRoute(store.getState());
    if (route.waypoints.length === 0) {
      // No rooms to tour (e.g. the Crystal Kingdom showcase world, which has no engine rooms):
      // fall back to manual walking rather than claiming a guided tour that cannot exist.
      startManualWalk();
      return;
    }
    guidedWalk = new GuidedWalkPlayer(renderer, route, {
      onUnavailable: (reason) => shell.toast(reason, 'warn'),
      onChange: (state, _index, wp) => {
        if (state === 'playing' && wp) shell.toast(`Guided tour: ${wp.roomLabel}.`);
        if (state === 'finished') shell.toast('Guided tour complete. Replay or Exit, or walk manually.');
      },
    });
    if (route.unreachableRooms.length > 0) {
      shell.toast(`Guided tour: ${route.unreachableRooms.length} room${route.unreachableRooms.length === 1 ? '' : 's'} could not be reached (${route.unreachableRooms.join(', ')}).`, 'warn');
    }
    guidedWalk.start();
    if (guidedWalk.getState() === 'playing') {
      shell.root.classList.add('is-walking');
      guidedWalkControls.removeAttribute('hidden');
    } else {
      guidedWalk = null;
    }
  };
  const onBeforeUnload = (e: BeforeUnloadEvent) => {
    if (persistence.status().dirty) e.preventDefault();
  };
  window.addEventListener('beforeunload', onBeforeUnload);
  const disposePersistence = () => {
    window.removeEventListener('beforeunload', onBeforeUnload);
    persistence.dispose();
  };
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
  void director.refreshHealth();

  const buildBlueprint = (bp: WorldBlueprint, origin: string) => {
    const built = buildGeneratedWorld(bp, SEA_LEVEL, lastCreatePrompt);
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
  const buildSceneSession = (scene: BuildableScene, originOverride?: string) => {
    const bp = scene.blueprint;
    const stored = blueprints.save(bp);
    const keep = stored.ok ? 'Save or Export to keep it.' : stored.message;
    const origin = originOverride ?? (bp.identity.generator.aiInference ? 'Gemini plan, deterministic layout' : 'keyword plan, not AI');
    const next: SessionStart = {
      world: scene.world,
      restored: false,
      notice: `Built "${bp.identity.title}" with ${scene.world.order.length} editable objects (${origin}). ${keep} Undo history, the ledger and futures start fresh.`,
      blueprint: bp,
    };
    queuedSceneSession = { session: next, requirements: sceneRequirements(scene) };
    replaceSession(next, store.getState());
  };

  const aiWorldStudio = new AIWorldStudio({
    store,
    controller: director,
    actions,
    build: (bp) => buildBlueprint(bp, bp.identity.generator.aiInference ? 'Gemini interpretation, deterministic layout' : 'deterministic planner, not AI'),
    scene: {
      studioSeaLevel: SEA_LEVEL,
      interpret: (prompt, signal) => requestAiScene(prompt, { signal }),
      build: buildSceneSession,
    },
    loadCrystalKingdom: () =>
      replaceSession({ world: buildCrystalKingdom(), restored: false, notice: 'Crystal Kingdom loaded. Undo history, the ledger and futures start fresh.' }, store.getState()),
    loadShowcase: () => {
      const showcase = buildShowcase();
      if (!showcase.ok) shell.toast(showcase.message, 'warn');
      else buildBlueprint(showcase.blueprint, 'showcase, deterministic planner, not AI');
    },
    hasUnsavedWork: () => persistence.status().dirty || (lf?.manager.list().length ?? 0) > 0,
    currentBlueprintId: generated.blueprint?.identity.id ?? null,
    currentWorldNotice: generated.notice,
    ai: {
      available: health?.liveReady === true,
      model: health?.model ?? 'unknown',
      interpret: (prompt, signal) => requestAiInterpretation(prompt, { signal }),
    },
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
    notify: (message, tone) => shell.toast(message, tone),
  });

  const livingCharacters = new LivingCharacters({ actions, characterClient: null });
  const timeline = new TimelinePanel(actions, { seq: genesis.seq, entities: genesis.order.length, seed: genesis.seed, restored: start.restored });

  lf = mountLedgerFutures({
    store,
    initial: replayInitial,
    request: (body, signal) => requestProposal(body, { signal }),
    morphEnabled: MORPH_ENABLED,
    presenter: new SceneRendererFuturePreviewPresenter(() => renderer),
    ...(sessionGround ? { ground: sessionGround } : {}),
    notify: (message, tone) => shell.toast(message, tone),
    focusEntity: (id) => {
      actions.select(id);
      actions.focus(id);
    },
    reducedMotion: () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false,
    onError: (e) => console.error(e),
    togglePanel: () => shell.setActiveTool(null),
  });

  // Rehydrate open Parallel Futures from the save (base reconstructed from history).
  if (start.futures && start.futures.length > 0) {
    const { restored, dropped } = restoreFutures(lf.manager, start.futures, history ? { initial: history.initial, log: store.getLog() } : null);
    if (dropped > 0) shell.toast(`Restored ${restored} future${restored === 1 ? '' : 's'}; ${dropped} could not be restored and were dropped.`, 'warn');
  }

  const causalLedger = new CausalLedgerPanel(lf.ledger.element, timeline.element);

  shell.registerTool({ id: 'livingCharacters', label: 'Living Characters', iconName: 'hierarchy', element: livingCharacters.element });
  shell.registerTool({ id: 'parallelFutures', label: 'Parallel Futures', iconName: 'futures', element: lf.futures.element });
  shell.registerTool({ id: 'causalLedger', label: 'Causal Ledger', iconName: 'ledger', element: causalLedger.element });
  // Technical generator (manual source/strategy selection, plan then build). Secondary on purpose.
  shell.registerTool({ id: 'aiWorldStudio', label: 'Advanced generator', iconName: 'spark', element: aiWorldStudio.element });

  // Replacing the world asks first only when that would lose unsaved work or open futures.
  const confirmReplace = (proceed: () => void) => {
    if (persistence.status().dirty || (lf?.manager.list().length ?? 0) > 0) showConfirm('Replace the current world? Unsaved changes and open futures will be lost.', 'Replace', proceed);
    else proceed();
  };

  // The one primary control: a sentence box that creates or edits.
  const commandBar = new CommandBar({
    store,
    director,
    aiAvailable: health?.liveReady === true,
    model: health?.model ?? 'unknown',
    studioSeaLevel: SEA_LEVEL,
    sceneInterpret: (prompt, signal) => requestAiScene(prompt, { signal }),
    imageSceneInterpret: (image, prompt, signal) => requestAiImageScene(image, prompt, { signal }),
    imageWorldInterpret: (image, prompt, signal) => requestAiImageWorld(image, prompt, { signal }),
    landscapeInterpret: (prompt, signal) => requestAiInterpretation(prompt, { signal }),
    buildScene: buildSceneSession,
    buildLandscape: (bp) => buildBlueprint(bp, bp.identity.generator.aiInference ? 'Gemini interpretation, deterministic layout' : 'deterministic planner, not AI'),
    setCreatePrompt: (p) => {
      lastCreatePrompt = p;
    },
    confirmReplace,
    currentBlueprint: generated.blueprint,
    onApplied: (entityIds, label) => {
      const first = entityIds.find((id) => store.getState().entities[id]);
      if (first) actions.select(first);
      shell.toast(`${label} ? Undo with Ctrl+Z.`);
    },
    undo: () => actions.undo(),
    notify: (message, tone) => shell.toast(message, tone),
    onLiveSceneBuilt: (prompt) => {
      // Attach to the queued post-reboot session so HumanLens runs against the newly booted
      // world & renderer rather than the old session that `replaceSession` is tearing down.
      if (queuedSceneSession) {
        queuedSceneSession.session.pendingHumanLens = { prompt, requirements: queuedSceneSession.requirements };
        queuedSceneSession = null;
      }
    },
  });
  shell.root.append(commandBar.element);

  // World gallery: Crystal Kingdom, Alpine Village (viewer), Verdant Village, saved world.
  const gallery = new Gallery({
    host: shell.root,
    loadCrystalKingdom: () => replaceSession({ world: buildCrystalKingdom(), restored: false, notice: 'Crystal Kingdom loaded. Undo history, the ledger and futures start fresh.' }, store.getState()),
    loadVerdant: () => {
      const showcase = buildShowcase();
      if (!showcase.ok) shell.toast(showcase.message, 'warn');
      else buildBlueprint(showcase.blueprint, 'showcase, deterministic planner, not AI');
    },
    loadAdaptiveLiving: () => {
      const r = engineScene(adaptiveLiving, SEA_LEVEL);
      if (!r.ok) shell.toast(`Adaptive Living could not be built: ${r.reason}`, 'warn');
      else buildSceneSession(r.scene, 'HUMANOVA exhibit, shared engine, written specification, not AI');
    },
    restoreSaved: () => {
      const c = persistence.confirmation();
      if (!c.required) return void persistence.restoreLocal();
      showConfirm(`Restore the local save? ${c.reason}`, 'Restore', () => persistence.restoreLocal());
    },
    describeNew: () => commandBar.focus(),
    onViewerChange: (open) => renderer?.setSuspended(open),
    confirmReplace,
  });
  shell.root.querySelector('.ww-topbar-actions')?.prepend(gallery.button);
  const render = () => {
    const world = store.getState();
    shell.setWorldName(world.name);
    renderer?.sync(world);
    renderer?.setSelection(selection.get());
    livingCharacters.update(world);
    timeline.update(world, store.getLog());
    shell.setHistory(store.canUndo(), store.canRedo());
  };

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
    const walkBtn = h('button', { class: 'ww-btn is-ghost', title: 'Walk at eye level (G)', attrs: { type: 'button', 'aria-label': 'Walk at eye level', 'data-testid': 'walk-btn' }, on: { click: toggleWalk } }, [icon('camera'), h('span', { text: 'Walk' })]);
    shell.root.querySelector('.ww-topbar-actions')?.prepend(walkBtn);

    // HUMANOVA (2026-11-29): reception-only NOVA (idle + a one-shot welcome wave, no scripted
    // tour) at the entrance, plus a real, visible way out to the ordinary Studio. Both are
    // additive to the same renderer and shell every other session uses.
    let nova: NovaReception | null = null;
    let zones: HumanovaZoneManager | null = null;
    let zonePanel: HTMLElement | null = null;
    let currentZoneId: string | null = null;
    if (start.humanova) {
      nova = new NovaReception(1);
      const start2 = start.interiorWalk;
      // Stand a little inside the entrance the world itself defines, facing into the room, so
      // NOVA greets whoever enters through Walk without blocking the doorway.
      if (start2) nova.group.position.set(start2.x + (start2.lookX - start2.x) * 0.4, 0, start2.z + (start2.lookZ - start2.z) * 0.4);
      renderer.addPresentationObject(nova.group);
      const openStudioBtn = h(
        'button',
        { class: 'ww-btn is-primary', title: 'Open the AI World Studio', attrs: { type: 'button', 'aria-label': 'Open the AI World Studio', 'data-testid': 'open-studio-btn' }, on: { click: () => replaceSession(studioSessionStart(), store.getState()) } },
        [icon('spark'), h('span', { text: 'AI World Studio' })],
      );
      shell.root.querySelector('.ww-topbar-actions')?.prepend(openStudioBtn);

      // HUMANOVA exhibition zones (2026-11-29): entrance/reception, Courage Pavilion, Sensory
      // Sanctuary, Discovery Gateway, Possibility Lab. Lazily built (no GLB fetch happens until a
      // zone is actually entered), added to the SAME renderer as presentation-only geometry, and
      // registered as Walk-mode colliders. Adaptive Living itself is reached separately (it is
      // the session's own starting world, already real and editable).
      zones = new HumanovaZoneManager(renderer, HUMANOVA_ZONES);
      const enterZone = async (id: string) => {
        if (!renderer) return;
        if (currentZoneId && currentZoneId !== id) zones?.leave(currentZoneId);
        const handle = await zones?.enter(id);
        if (!handle) return;
        if (handle.state === 'failed') {
          shell.toast(`${handle.label} could not be loaded: ${handle.error ?? 'unknown error'}`, 'warn');
          return;
        }
        currentZoneId = id;
        const entry = zones?.entryPoint(id);
        if (entry) {
          renderer.setInteriorWalkStart(entry);
          // Guided Walk renderer fix's own enterWalk() cancels any running camera tween and
          // disables OrbitControls before placing the camera; walkPlace() re-places a camera
          // already in walk mode. Diagnostic logging (2026-11-29 zone integration): the
          // zone-entry camera occasionally did not visually move in a browser test despite
          // enterWalk()/walkPlace() reporting success; narrowing down whether that is a stale
          // return value, a race with the constructor's own intro flyTo(), or something else.
          const wasWalking = renderer.isWalking();
          const entered = wasWalking ? true : renderer.enterWalk();
          if (wasWalking) renderer.walkPlace(entry.x, entry.z, entry.lookX, entry.lookZ);
          (window as unknown as { __wwZoneDebug?: unknown }).__wwZoneDebug = { id, entry, wasWalking, entered, camAfter: renderer.getCameraState() };
        }
        shell.toast(`Entered ${handle.label}.`);
      };
      const leaveZone = () => {
        if (currentZoneId) {
          zones?.leave(currentZoneId);
          currentZoneId = null;
        }
        if (start2) renderer?.setInteriorWalkStart(start2);
        if (renderer?.isWalking()) {
          const back = start2 ?? { x: 0, z: 6, lookX: 0, lookZ: 0 };
          renderer.walkPlace(back.x, back.z, back.lookX, back.lookZ);
        }
        shell.toast('Returned to HUMANOVA reception.');
      };
      zonePanel = h('div', { class: 'ww-humanova-zones', attrs: { hidden: '' } }, [
        h('p', { class: 'ww-note', text: 'HUMANOVA exhibition' }),
        ...HUMANOVA_ZONES.map((z) =>
          h('button', { class: 'ww-btn is-small', attrs: { type: 'button', 'data-testid': `zone-${z.id}` }, text: z.label, on: { click: () => void enterZone(z.id) } }),
        ),
        h('button', { class: 'ww-btn is-small is-ghost', attrs: { type: 'button', 'data-testid': 'zone-return' }, text: 'Return to reception', on: { click: leaveZone } }),
      ]);
      const zonesBtn = h(
        'button',
        { class: 'ww-btn is-ghost', title: 'HUMANOVA exhibition zones', attrs: { type: 'button', 'aria-label': 'HUMANOVA exhibition zones', 'data-testid': 'zones-btn' }, on: { click: () => zonePanel?.toggleAttribute('hidden') } },
        [icon('hierarchy'), h('span', { text: 'Exhibition' })],
      );
      shell.root.querySelector('.ww-topbar-actions')?.prepend(zonesBtn);
      shell.root.append(zonePanel);
    }
    // Exposed for browser tests: the renderer's walk hooks (presentation only).
    // `capture`: runs the real HumanLens CaptureProvider against the live renderer, for browser
    // tests (tests/e2e/humanlens-capture.spec.ts) that need a real WebGL canvas and a real 2D
    // context, neither of which exist in the unit-test (jsdom) environment. Returns plain data
    // (not a live object), so it serialises across Playwright's page.evaluate() boundary cleanly.
    (window as unknown as { __ww?: unknown }).__ww = {
      walk: toggleWalk,
      step: (f: number, r = 0) => renderer?.walkStep(f, r),
      turn: (a: number) => renderer?.walkTurn(a),
      place: (x: number, z: number, lx: number, lz: number) => renderer?.walkPlace(x, z, lx, lz),
      stats: () => renderer?.getStats(),
      models: () => modelCosts(),
      context: () => buildWorldContext(store.getState()).entities,
      setQuality: (q: 'cinematic' | 'performance') => {
        renderer?.setQuality(q);
        shell.setQualityLabel(q);
      },
      capture: async (views: readonly { label: string }[]) => {
        if (!renderer) return { ok: false, reason: 'No renderer.' };
        const provider = createCaptureAdapter(renderer);
        const controller = new AbortController();
        return provider({ worldId: 'browser-test', views, signal: controller.signal });
      },
      // Pre-aborted signal, for a browser test proving the cancellation path specifically
      // (tests/e2e/humanlens-capture.spec.ts): same adapter, same renderer, signal already
      // aborted before capture starts.
      captureCancelled: async (views: readonly { label: string }[]) => {
        if (!renderer) return { ok: false, reason: 'No renderer.' };
        const provider = createCaptureAdapter(renderer);
        const controller = new AbortController();
        controller.abort();
        return provider({ worldId: 'browser-test-cancel', views, signal: controller.signal });
      },
      cameraState: () => renderer?.getCameraState(),
    };
    // Not shown in the UI: lets tests and reports say whether WebGL is software (SwiftShader) or a real GPU.
    document.documentElement.dataset.wwGpu = renderer.getGpuInfo().class;
    shell.setStats(`WebGL ${renderer.getWebGLVersion()} · ${renderer.getQuality()} quality`);
    // Guided Walk renderer fix (2026-11-29): `generated.blueprint` is set for BOTH real WorldGen
    // terrain worlds and engine-built interiors (scenekit room scenes share the same blueprint ID
    // namespace — see src/scenekit/build.ts — so the ID alone cannot tell them apart). Calling
    // setWorldgenEnvironment() for an interior built a flat terrain+sky layer from stub camera-path
    // data (`baseHeight`, no real rooms) and walked the camera to a meaningless position, verified
    // directly against a built Adaptive Living scene. `isEngineWorld()` (checks for the engine's
    // own `arch.slab` room entities, which WorldGen terrain never creates) reliably tells the two
    // apart. Engine interiors get the real WorldSpec.walk position instead of a terrain layer at
    // all; WorldGen terrain worlds are completely unchanged.
    if (generated.blueprint && !isEngineWorld(genesis)) {
      const bp = generated.blueprint;
      renderer.setWorldgenEnvironment(buildSceneEnvironment(bp, { yOffset: worldgenYOffset(bp, SEA_LEVEL) }));
      renderer.playIntro();
    } else if (isEngineWorld(genesis)) {
      // General fallback (covers every engine interior reached through buildSceneSession/
      // buildBlueprint — family homes, museums, hospital wards, Adaptive Living from the Gallery
      // card — not only the one session-start path that happens to know a literal
      // WorldSpec.walk): stand at the centre of the world's first room, facing its own entrance
      // opening when one can be found, otherwise just into the room. `buildGuidedRoute()` (used
      // by Walk's guided tour) already falls back the same way when no start is given, so this
      // keeps the one-off `enterWalk()` placement and the guided route consistent with each other.
      const fallback = start.interiorWalk ?? fallbackInteriorWalkStart(genesis);
      if (fallback) renderer.setInteriorWalkStart(fallback);
      // Hides the default Luminous Night sea/sky backdrop behind the room (confirmed visually: an
      // engine-built interior previously rendered its floor floating on the Crystal Kingdom ocean
      // under a dusk sky, because setWorldgenEnvironment() was the only thing that ever hid any
      // part of that backdrop, and it is skipped entirely for interiors).
      renderer.setInteriorMode(true);
    } else {
      renderer.setInteriorMode(false);
    }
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
        transitions!.cancel();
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
          stopWalk();
          shell.setMode('studio');
        } else if (shell.getActiveTool()) {
          shell.setActiveTool(null);
        } else {
          actions.select(null);
        }
      } else if (!mod && key === 'f') {
        const id = selection.get();
        if (id) actions.focus(id);
      } else if (!mod && key === 'home') {
        actions.resetCamera();
      } else if (!mod && key === 't') {
        shell.setToolsVisible(!shell.getToolsVisible());
      } else if (!mod && key === 'g') {
        toggleWalk();
      } else if (!mod && key === '/') {
        event.preventDefault();
        commandBar.focus();
      }
    };
    window.addEventListener('keydown', onKey);

    const statsTimer = window.setInterval(() => {
      if (!renderer) return;
      const s = renderer.getStats();
      shell.setStats(`${s.fps} fps · ${s.drawCalls} draws · ${(s.triangles / 1000).toFixed(0)}k tris · ${s.entities} entities`);
    }, 500);

    // NOVA's own small idle animation loop (independent of the renderer's internal render loop,
    // which never mutates presentation objects on its own). Stops cleanly on teardown.
    let novaRaf = 0;
    let novaLast = 0;
    if (nova || zones) {
      const tick = (t: number) => {
        const dt = novaLast ? Math.min(0.1, (t - novaLast) / 1000) : 0;
        novaLast = t;
        nova?.update(dt);
        zones?.update(dt);
        novaRaf = requestAnimationFrame(tick);
      };
      novaRaf = requestAnimationFrame(tick);
    }

    const startPendingHumanLens = (pending: { readonly prompt: string; readonly requirements: readonly string[] }) => {
      if (!renderer) return;
      if (currentHumanLensReview) {
        currentHumanLensReview.controller.abort();
        currentHumanLensReview.host.remove();
      }
      const controller = new AbortController();
      const reviewHost = h('div', { class: 'ww-humanlens-session' });
      const mine = { controller, host: reviewHost };
      currentHumanLensReview = mine;
      shell.root.append(reviewHost);
      const { progress, ui } = createHumanLensSystem(reviewHost);
      const interiorViews = interiorCaptureViews(genesis);
      void runLiveHumanLensSession({
        store,
        renderer,
        worldId: genesis.id,
        prompt: pending.prompt,
        requirements: pending.requirements,
        progress,
        signal: controller.signal,
        ...(interiorViews ? { captureOptions: { interiorViews } } : {}),
        approve: (proposal) => {
          const lines = proposal.repairs.map((r) => `• ${r.action}`).join('\n');
          const text = `HumanLens suggests ${proposal.repairs.length} improvement${proposal.repairs.length === 1 ? '' : 's'}:\n${lines}\n\nApply ${proposal.repairs.length === 1 ? 'it' : 'them'}?`;
          return confirmAsync(text, 'Apply improvements');
        },
      })
        .then((result) => {
          if (currentHumanLensReview !== mine) return;
          if (result.approval === 'declined') {
            shell.toast('You declined the suggested improvements; the world is unchanged.');
          } else if (result.degraded) {
            shell.toast(`HumanLens review was degraded${result.skippedReason ? `: ${result.skippedReason}` : '.'}`, 'warn');
          } else {
            const applied = result.cycles.flatMap((c) => c.repairs.filter((r) => r.status === 'applied'));
            shell.toast(applied.length > 0 ? `HumanLens review complete: ${applied.length} repair${applied.length === 1 ? '' : 's'} applied.` : 'HumanLens review complete: no issues found.');
          }
        })
        .catch(() => {
          if (currentHumanLensReview !== mine) return;
          shell.toast('HumanLens review could not run.', 'warn');
        })
        .finally(() => {
          if (currentHumanLensReview === mine) currentHumanLensReview = null;
          setTimeout(() => {
            void ui;
            reviewHost.remove();
          }, 6000);
        });
    };

    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        shell.ready();
        showNotice();
        if (start.autoGuidedWalk) toggleWalk();
        if (start.pendingHumanLens) startPendingHumanLens(start.pendingHumanLens);
      }),
    );

    return () => {
      if (currentHumanLensReview) {
        currentHumanLensReview.controller.abort();
        currentHumanLensReview.host.remove();
        currentHumanLensReview = null;
      }
      window.removeEventListener('keydown', onKey);
      window.clearInterval(statsTimer);
      if (novaRaf) cancelAnimationFrame(novaRaf);
      nova?.dispose();
      zones?.leaveAll();
      zonePanel?.remove();
      disposePersistence();
      lf?.dispose();
      aiWorldStudio.dispose();
      commandBar.dispose();
      gallery.dispose();
      livingCharacters.dispose();
      causalLedger.dispose();
      director.dispose();
      unsubscribeStore();
      unsubscribeSelection();
      const canvas = renderer?.domElement;
      renderer?.dispose();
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
    render();
    showNotice();
    return () => {
      disposePersistence();
      lf?.dispose();
      aiWorldStudio.dispose();
      commandBar.dispose();
      gallery.dispose();
      livingCharacters.dispose();
      causalLedger.dispose();
      director.dispose();
      host.replaceChildren();
    };
  }
}

/**
 * Guided Walk renderer fix (2026-11-29), general case: a safe interior walk start for any
 * engine-built world that did not supply a literal `WorldSpec.walk` (every engine scene except
 * the ones built directly from a known `WorldSpec` in this file). Stands at the first room's
 * centre, facing the nearest door/archway opening if one exists so the view is not straight into
 * a wall. Mirrors `buildGuidedRoute()`'s own fallback-to-first-room behaviour
 * (src/engine/guidedWalk.ts) so one-off placement and the guided tour agree on where "the start"
 * is for a world with no authored walk point.
 */
function fallbackInteriorWalkStart(world: World): { readonly x: number; readonly z: number; readonly lookX: number; readonly lookZ: number } | null {
  const rooms = roomsOf(world);
  const first = rooms[0];
  if (!first) return null;
  const openings = openingsOf(world).filter((o) => o.x >= first.x0 - 0.2 && o.x <= first.x1 + 0.2 && o.z >= first.z0 - 0.2 && o.z <= first.z1 + 0.2);
  const target = openings[0];
  if (target) return { x: first.cx, z: first.cz, lookX: target.x, lookZ: target.z };
  return { x: first.cx, z: first.cz, lookX: first.cx, lookZ: first.z1 };
}

function releaseWebGLContext(canvas: HTMLCanvasElement | undefined): void {
  if (!canvas) return;
  try {
    const gl = (canvas.getContext('webgl2') ?? canvas.getContext('webgl')) as WebGLRenderingContext | null;
    if (gl && !gl.isContextLost()) gl.getExtension('WEBGL_lose_context')?.loseContext();
  } catch {
    /* the context is released at garbage collection instead */
  }
}

const appElement = document.getElementById('app');
if (!appElement) throw new Error('#app element missing');
const host: HTMLElement = appElement;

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
  const blueprint = info.blueprint ?? undefined;
  if (blueprint) blueprints.save(blueprint);
  void rebooter.request(
    { world, restored: true, notice: loadNotice(info), baselineFingerprint: worldFingerprint(world), ...(blueprint ? { blueprint } : {}), history: info.history ?? null, futures: info.futures ?? null },
    { world: previous, restored: false, notice: FALLBACK_NOTICE, baselineFingerprint: worldFingerprint(previous) },
  );
}

function replaceSession(next: SessionStart, previous: World): void {
  void rebooter.request(next, { world: previous, restored: false, notice: FALLBACK_NOTICE, baselineFingerprint: worldFingerprint(previous) });
}

function studioSessionStart(): SessionStart {
  const initial = startupWorld(slots, buildCrystalKingdom);
  return { world: initial.world, restored: initial.from !== 'fresh', notice: initial.notice, ...(initial.baselineFingerprint ? { baselineFingerprint: initial.baselineFingerprint } : {}), ...(initial.history ? { history: initial.history } : {}), ...(initial.futures && initial.futures.length > 0 ? { futures: initial.futures } : {}) };
}

/**
 * HUMANOVA reception (default startup, 2026-11-29 scope, corrected from an earlier 2D-card
 * draft): an ACTUAL explorable 3D exhibit, not a landing page. Boots directly into the real,
 * walkable Adaptive Living `WorldSpec` through the SAME renderer and engine every other scene
 * uses (no second renderer, no duplicate engine). NOVA is added as a presentation-only object at
 * the entrance for a reception-only greeting and idle behaviour — no scripted tour. "Open the AI
 * World Studio" is a real, visible control (wired in `boot()`, next to Walk and Worlds) that
 * replaces the session with the ordinary Studio (Crystal Kingdom / last save), same as it always
 * worked. See docs/integration/HUMANOVA_SHARED_RUNTIME_CONTRACT.md for what could and could not
 * be integrated from Kilo's committed renderer modules, and why.
 */
function humanovaSessionStart(): SessionStart | null {
  const r = engineScene(adaptiveLiving, SEA_LEVEL);
  if (!r.ok) return null;
  // The engine centres every built world on the origin (src/engine/orchestrator.ts: entities are
  // shifted by -(bx0+bx1)/2, -(bz0+bz1)/2 from the architecture bounds). `WorldSpec.walk` is
  // written in the SAME plan-local coordinates as the room rectangles in adaptiveLiving.ts, so it
  // needs the identical shift before it means anything in world space. Verified against a real
  // browser: without this shift, Walk started at (0, 0.7) instead of the real entrance; with it,
  // at the correct (-5, 0.7) (the house spans x:[0,12], so bx0=0, bx1=12, shift=-6).
  const [ax0, az0, ax1, az1] = r.result.arch.bounds;
  const sx = (ax0 + ax1) / 2;
  const sz = (az0 + az1) / 2;
  const w = adaptiveLiving.walk;
  return {
    world: r.scene.world,
    restored: false,
    notice: 'HUMANOVA: Adaptive Living (shared engine, written specification, not AI). Walk, or open the AI World Studio from the top bar.',
    blueprint: r.scene.blueprint,
    interiorWalk: { x: w.x - sx, z: w.z - sz, lookX: w.lookX - sx, lookZ: w.lookZ - sz },
    humanova: true,
  };
}

if (import.meta.hot) import.meta.hot.dispose(() => rebooter.dispose());

const humanovaStart = humanovaSessionStart();
void rebooter.start(humanovaStart ?? studioSessionStart());
