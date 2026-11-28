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
import { createRebooter, FALLBACK_NOTICE } from './persistence/reboot';
import { SEA_LEVEL } from './render/environment';
import { BlueprintStore } from './worldgen/blueprintStore';
import { requestAiInterpretation } from './worldgen/aiClient';
import { requestAiScene } from './scenekit/aiClient';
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
import { isEngineWorld } from './engine/worldQuery';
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

const slots = new LocalSaveSlots(browserStorage());
const blueprints = new BlueprintStore(browserStorage());
let healthOnce: ReturnType<typeof fetchHealth> | null = null;

interface SessionStart {
  readonly world: World;
  readonly restored: boolean;
  readonly notice: string | null;
  readonly baselineFingerprint?: string;
  readonly blueprint?: WorldBlueprint;
}

async function boot(
  host: HTMLElement,
  start: SessionStart,
  requestReboot: (world: World, info: RestoreInfo, previous: World) => void,
  replaceSession: (next: SessionStart, previous: World) => void,
) {
  const genesis = start.world;
  const generated = resolveGeneratedSession(genesis, start.blueprint ?? null, blueprints);
  const store = new WorldStore(genesis);
  const selection = new SelectionModel();
  let renderer: SceneRenderer | null = null;
  // Tracks the in-flight automatic HumanLens review (if any), so creating a new live scene can
  // cancel a stale one instead of letting two overlap against the same renderer/world.
  let currentHumanLensReview: { readonly controller: AbortController } | null = null;
  let lf: ReturnType<typeof mountLedgerFutures> | null = null;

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
    importWorld: () => {
      importFileInput.click();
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
  const buildSceneSession = (scene: BuildableScene, originOverride?: string) => {
    const bp = scene.blueprint;
    const stored = blueprints.save(bp);
    const keep = stored.ok ? 'Save or Export to keep it.' : stored.message;
    const origin = originOverride ?? (bp.identity.generator.aiInference ? 'Gemini plan, deterministic layout' : 'keyword plan, not AI');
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
    togglePanel: () => shell.setActiveTool(null),
  });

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
    landscapeInterpret: (prompt, signal) => requestAiInterpretation(prompt, { signal }),
    buildScene: buildSceneSession,
    buildLandscape: (bp) => buildBlueprint(bp, bp.identity.generator.aiInference ? 'Gemini interpretation, deterministic layout' : 'deterministic planner, not AI'),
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
      // Automatic HumanLens visual review (2026-11-28): runs once per live-Gemini-generated
      // scene, after it is actually built. Never blocks the UI (fire-and-forget) and never
      // claims success when it was not verified: a degraded/failed review is reported through
      // the same toast used for every other honest status message, not hidden.
      //
      // Overlap safety: creating a SECOND live scene while a review of the first is still
      // running must not let the old review keep going against a world that no longer exists
      // (a stale world reference) or race its own cleanup against a newer review's panel. The
      // prior session's AbortController is cancelled before the new one starts; its own
      // .then/.catch/.finally chain is keyed to its own `mine` token, so a late-resolving
      // cancelled run cannot remove or report over a newer session's panel.
      if (!renderer) return;
      currentHumanLensReview?.controller.abort();
      const controller = new AbortController();
      const mine = { controller };
      currentHumanLensReview = mine;
      const host = h('div', { class: 'ww-humanlens-session' });
      shell.root.append(host);
      const { progress, ui } = createHumanLensSystem(host);
      void runLiveHumanLensSession({
        store,
        renderer,
        worldId: `scene-${Date.now()}`,
        prompt,
        requirements: [],
        progress,
        signal: controller.signal,
      })
        .then((result) => {
          if (currentHumanLensReview !== mine) return; // superseded by a newer scene's review
          if (result.degraded) {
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
          // Leaves the final progress panel visible for a moment, then removes it; the panel
          // itself (Kilo's vendored UI) has no dispose() to call beyond DOM removal. A
          // SUPERSEDED session's own panel is removed immediately (see below), not after the
          // delay, so a stale panel never lingers alongside a newer one.
          setTimeout(() => {
            ui;
            host.remove();
          }, 6000);
        });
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
    if (generated.blueprint) {
      const bp = generated.blueprint;
      renderer.setWorldgenEnvironment(buildSceneEnvironment(bp, { yOffset: worldgenYOffset(bp, SEA_LEVEL) }));
      renderer.playIntro();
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
    { world, restored: true, notice: loadNotice(info), baselineFingerprint: worldFingerprint(world), ...(blueprint ? { blueprint } : {}) },
    { world: previous, restored: false, notice: FALLBACK_NOTICE, baselineFingerprint: worldFingerprint(previous) },
  );
}

function replaceSession(next: SessionStart, previous: World): void {
  void rebooter.request(next, { world: previous, restored: false, notice: FALLBACK_NOTICE, baselineFingerprint: worldFingerprint(previous) });
}

const initial = startupWorld(slots, buildCrystalKingdom);
void rebooter.start({ world: initial.world, restored: initial.from !== 'fresh', notice: initial.notice, ...(initial.baselineFingerprint ? { baselineFingerprint: initial.baselineFingerprint } : {}) });
if (import.meta.hot) import.meta.hot.dispose(() => rebooter.dispose());
