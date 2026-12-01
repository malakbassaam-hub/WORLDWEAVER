/**
 * The one creation and editing control: a sentence box and one button.
 *
 * - The sentence is routed by `routeIntent` (create a realistic scene, create a
 *   landscape, or edit the current world). The decision is shown, not asked.
 * - Creation builds immediately (it asks first only when that would discard
 *   unsaved work). Edits are applied immediately and can be undone (Ctrl+Z or
 *   the Undo button in the result line).
 * - Honesty: the result line names who produced the plan. If Gemini was tried
 *   and failed, nothing is built until the user picks "Retry" or "Use offline
 *   plan (not AI)". If Gemini is not configured on the server, the offline plan
 *   is built and labelled "not AI".
 * - Technical detail (pipeline, model, warnings, generator note) lives in the
 *   collapsed "Details" section, not in the normal flow.
 *
 * Text is set with textContent only.
 */
import type { WorldStore } from '../core/store';
import type { DirectorController } from '../director/controller';
import type { EntityId } from '../core/types';
import type { WorldBlueprint } from '../worldgen/types';
import { h } from './dom';
import { actionLabel, INTENT_LABEL, routeIntent, type Intent, type IntentContext, type IntentDecision } from './intent';
import { runSceneAi, runSceneDeterministic, runSceneFromImage, type BuildableScene, type ImageSceneInterpreter, type SceneInterpreter, type SceneRun } from './sceneModel';
import { encodeImageForUpload } from './imageUpload';
import { runAiGeneration, runGeneration, runWorldFromImage, type AiInterpreter, type GenerationRun, type ImageWorldInterpreter } from './worldgenModel';
import { checkSemantics } from '../worldgen/semanticGate';
import { interpretPrompt } from '../worldgen/interpret';

/** Client-side guard before any upload is attempted; the server enforces its own limit independently. */
export const IMAGE_UPLOAD_MAX_BYTES = 6 * 1024 * 1024;
const ACCEPTED_IMAGE_TYPES = ['image/png', 'image/jpeg'] as const;

export const COMMAND_MAX_LENGTH = 1000;

export interface CommandBarDeps {
  readonly store: WorldStore;
  readonly director: DirectorController;
  /** True when the server reports live Gemini is configured. */
  readonly aiAvailable: boolean;
  readonly model: string;
  readonly studioSeaLevel: number;
  readonly sceneInterpret: SceneInterpreter;
  readonly imageSceneInterpret?: ImageSceneInterpreter;
  /** Image→WorldGen interpreter. When present, images build a real WorldGen world (castle/island/forest) instead of a SceneKit template. */
  readonly imageWorldInterpret?: ImageWorldInterpreter;
  readonly landscapeInterpret: AiInterpreter;
  readonly buildScene: (scene: BuildableScene) => void;
  readonly buildLandscape: (blueprint: WorldBlueprint) => void;
  /** Records the prompt so the build path can emit universal (dynamic) geometry. */
  readonly setCreatePrompt?: (prompt: string) => void;
  /** Runs `proceed` now, or after the user confirms when the current world has unsaved work. */
  readonly confirmReplace: (proceed: () => void) => void;
  /** The blueprint of the world on screen (null for hand-built worlds). */
  readonly currentBlueprint: WorldBlueprint | null;
  readonly onApplied: (ids: readonly EntityId[], label: string) => void;
  readonly undo: () => void;
  readonly notify: (message: string, tone?: 'info' | 'warn') => void;
  /**
   * Fired after a scene plan that came from LIVE Gemini (not the offline keyword plan) was
   * actually built into the live world. `prompt` is the request that produced it. This is the
   * automatic HumanLens visual-review trigger point (src/director/humanlensSession.ts): review
   * only runs for a real AI-generated scene, never for the deterministic fallback, and only after
   * the scene is actually on screen for capture to screenshot. Optional so existing callers and
   * tests that do not need HumanLens are unaffected.
   */
  readonly onLiveSceneBuilt?: (prompt: string) => void;
}

type Phase = 'idle' | 'working' | 'result' | 'failed';

export class CommandBar {
  readonly element: HTMLElement;
  private readonly input: HTMLTextAreaElement;
  private readonly button: HTMLButtonElement;
  private readonly cancelBtn: HTMLButtonElement;
  private readonly imageInput: HTMLInputElement;
  private readonly imageBtn: HTMLButtonElement;
  private readonly hint: HTMLElement;
  private readonly statusRow: HTMLElement;
  private readonly statusText: HTMLElement;
  private readonly statusChip: HTMLElement;
  private readonly actions: HTMLElement;
  private readonly detailsBody: HTMLElement;
  private phase: Phase = 'idle';
  private abort: AbortController | null = null;
  private timer: number | undefined;
  private startedAt = 0;
  private lastPrompt = '';
  private disposed = false;

  constructor(private readonly deps: CommandBarDeps) {
    this.input = h('textarea', {
      class: 'ww-cmd-input',
      attrs: {
        id: 'ww-cmd-input',
        rows: '1',
        maxlength: String(COMMAND_MAX_LENGTH),
        dir: 'auto',
        spellcheck: 'true',
        'aria-label': 'Describe a world to create, or a change to make',
        placeholder: this.placeholder(),
      },
      on: {
        input: () => this.refresh(),
        keydown: (e) => {
          e.stopPropagation(); // typing must not trigger studio shortcuts
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            void this.submit();
          }
        },
      },
    });
    this.button = h('button', { class: 'ww-btn is-primary ww-cmd-go', attrs: { type: 'submit', 'data-testid': 'cmd-go' }, text: 'Create' });
    this.cancelBtn = h('button', { class: 'ww-btn is-ghost ww-cmd-cancel', attrs: { type: 'button', 'data-testid': 'cmd-cancel' }, text: 'Cancel', on: { click: () => this.cancel() } });
    this.cancelBtn.hidden = true;
    this.imageInput = h('input', { attrs: { type: 'file', accept: ACCEPTED_IMAGE_TYPES.join(','), 'aria-label': 'Generate a world from an image (photo, sketch or drawing)', hidden: '' } });
    this.imageInput.addEventListener('change', () => {
      const file = this.imageInput.files?.[0];
      this.imageInput.value = '';
      if (file) void this.submitImage(file);
    });
    this.imageBtn = h('button', {
      class: 'ww-btn is-ghost ww-cmd-image',
      title: 'Generate a world from an image: a photo, sketch, architectural concept, or a child\'s drawing',
      attrs: { type: 'button', 'aria-label': 'Generate a world from an image', 'data-testid': 'cmd-image-btn' },
      text: 'From image',
      on: { click: () => this.imageInput.click() },
    });
    if (!this.deps.imageSceneInterpret && !this.deps.imageWorldInterpret) this.imageBtn.hidden = true;
    this.hint = h('span', { class: 'ww-cmd-hint', attrs: { 'aria-live': 'polite' } });
    this.statusText = h('span', { class: 'ww-cmd-status-text' });
    this.statusChip = h('span', { class: 'ww-chip ww-cmd-chip' });
    this.actions = h('span', { class: 'ww-cmd-actions' });
    this.statusRow = h('div', { class: 'ww-cmd-status', attrs: { role: 'status', 'aria-live': 'polite', 'data-testid': 'cmd-status' } }, [this.statusChip, this.statusText, this.actions]);
    this.statusRow.hidden = true;
    this.detailsBody = h('div', { class: 'ww-cmd-details-body' });
    const details = h('details', { class: 'ww-cmd-details', attrs: { 'data-testid': 'cmd-details' } }, [h('summary', { text: 'Details' }), this.detailsBody]);
    const form = h('form', { class: 'ww-cmd-form', attrs: { 'aria-label': 'Create or edit with a sentence' }, on: { submit: (e) => { e.preventDefault(); void this.submit(); } } }, [
      this.input,
      this.imageBtn,
      this.imageInput,
      this.cancelBtn,
      this.button,
    ]);
    this.element = h('section', { class: 'ww-cmd ww-glass', attrs: { 'aria-label': 'Create or edit', 'data-testid': 'cmd-bar' } }, [this.statusRow, form, h('div', { class: 'ww-cmd-foot' }, [this.hint, details])]);
    // Pointer events here must never reach the camera controls underneath.
    for (const t of ['pointerdown', 'wheel', 'mousedown', 'touchstart'] as const) this.element.addEventListener(t, (e) => e.stopPropagation(), { passive: true });
    this.showProvenance();
    this.restoreDetails();
    this.refresh();
  }

  dispose(): void {
    this.disposed = true;
    this.abort?.abort();
    window.clearInterval(this.timer);
    this.element.remove();
  }

  /** Focuses the sentence box (used by the gallery and the keyboard shortcut). */
  focus(): void {
    this.input.focus();
  }

  // ------------------------------------------------------------------ state
  private context(): IntentContext {
    const world = this.deps.store.getState();
    return { hasEditableWorld: world.order.length > 0, isSceneWorld: this.deps.currentBlueprint !== null };
  }

  private placeholder(): string {
    return this.deps.store.getState().order.length > 0 && this.deps.currentBlueprint
      ? 'Change this world ("add two benches near the first house") or describe a new one'
      : 'Describe a world: "a realistic modern neighborhood with houses, streets, trees and a park"';
  }

  private decision(): IntentDecision {
    return routeIntent(this.input.value, this.context());
  }

  private refresh(): void {
    const text = this.input.value.trim();
    const working = this.phase === 'working';
    const d = this.decision();
    this.button.textContent = working ? 'Working…' : actionLabel(d.intent);
    this.button.disabled = working || text.length === 0;
    this.input.readOnly = working;
    this.cancelBtn.hidden = !working;
    this.hint.textContent = text ? `${INTENT_LABEL[d.intent]}${d.intent === 'edit' ? '' : this.deps.aiAvailable ? ` · Gemini ${this.deps.model}` : ' · offline plan (Gemini not configured)'}` : this.deps.aiAvailable ? 'Gemini is connected' : 'Gemini is not configured: creation uses an offline plan, editing is unavailable';
    this.input.style.height = 'auto';
    // scrollHeight excludes the border; the box is border-box, so add it back or the last line is clipped
    const border = this.input.offsetHeight - this.input.clientHeight;
    this.input.style.height = `${Math.min(Math.max(44, this.input.scrollHeight + border), 120)}px`;
    this.detailsBody.replaceChildren(h('p', { class: 'ww-note', text: text ? `Routing: ${d.reason}` : 'Type a sentence to see how it will be handled.' }));
  }

  private showProvenance(): void {
    const bp = this.deps.currentBlueprint;
    if (!bp) return;
    const g = bp.identity.generator;
    if (g.providerId === 'developer-authored') {
      this.setStatus({ chip: 'HUMANOVA exhibit', ai: false, text: `${bp.identity.title}: written by the developers and built by the shared engine. No AI model was used.`, actions: [] });
      return;
    }
    this.setStatus({ chip: g.aiInference ? 'Gemini plan · shared engine' : 'Offline plan · not AI', ai: g.aiInference, text: `${bp.identity.title}: ${g.aiInference ? 'planned by Gemini, built by the shared engine.' : 'built from an offline keyword plan, not by an AI model (the shared engine did the layout).'}`, actions: [] });
  }

  private setStatus(s: { chip?: string; ai?: boolean; text: string; tone?: 'info' | 'warn' | 'error'; actions: { label: string; run: () => void; primary?: boolean; testid?: string }[] }): void {
    this.statusRow.hidden = false;
    this.statusRow.dataset.tone = s.tone ?? 'info';
    this.statusChip.hidden = !s.chip;
    this.statusChip.textContent = s.chip ?? '';
    this.statusChip.className = `ww-chip ww-cmd-chip${s.ai === true ? ' is-live' : ''}`;
    this.statusText.textContent = s.text;
    this.actions.replaceChildren(
      ...s.actions.map((a) =>
        h('button', { class: `ww-btn is-small${a.primary ? ' is-primary' : ''}`, attrs: { type: 'button', ...(a.testid ? { 'data-testid': a.testid } : {}) }, text: a.label, on: { click: a.run } }),
      ),
    );
  }

  private setPhase(phase: Phase): void {
    this.phase = phase;
    this.element.dataset.phase = phase;
    this.refresh();
  }

  private tick(label: string): void {
    this.startedAt = Date.now();
    window.clearInterval(this.timer);
    const paint = () => this.setStatus({ text: `${label} ${Math.max(0, Math.round((Date.now() - this.startedAt) / 1000))} s`, actions: [] });
    paint();
    this.timer = window.setInterval(paint, 1000);
  }

  private stopTick(): void {
    window.clearInterval(this.timer);
    this.timer = undefined;
  }

  private cancel(): void {
    if (this.phase !== 'working') return;
    this.abort?.abort();
    if (this.deps.director.isBusy()) this.deps.director.cancel();
    this.stopTick();
    this.setPhase('idle');
    this.setStatus({ text: 'Cancelled. Nothing changed.', actions: [] });
  }

  // ----------------------------------------------------------------- submit
  async submit(prompt?: string, forced?: Intent): Promise<void> {
    if (this.phase === 'working') return;
    const text = (prompt ?? this.input.value).trim();
    if (!text) return;
    this.lastPrompt = text;
    const intent = forced ?? routeIntent(text, this.context()).intent;
    this.setPhase('working');
    this.abort = new AbortController();
    try {
      if (intent === 'edit') await this.edit(text);
      else if (intent === 'create-scene') await this.createScene(text, false);
      else await this.createLandscape(text, false);
    } finally {
      this.stopTick();
      if (!this.disposed && (this.phase as Phase) === 'working') this.setPhase('idle');
    }
  }

  private fail(text: string, retry: () => void, offline?: () => void): void {
    this.setPhase('failed');
    this.setStatus({
      chip: 'Gemini failed',
      text,
      tone: 'error',
      actions: [
        { label: 'Retry', run: retry, primary: true, testid: 'cmd-retry' },
        ...(offline ? [{ label: 'Use offline plan (not AI)', run: offline, testid: 'cmd-offline' }] : []),
      ],
    });
  }

  // --------------------------------------------------- create from an image
  /**
   * Image-guided generation (Master Engine Development Mission, P0, 2026-11-29). Validates file
   * type and size BEFORE reading or encoding anything (secure handling: an oversized or wrong-type
   * file is refused at the earliest possible point, never partially read). Downscales large
   * images via canvas before encoding, so a typical phone photo does not exceed the server's
   * request-size limit; this is ordinary image resizing, not any kind of 3D reconstruction.
   */
  private async submitImage(file: File): Promise<void> {
    if (this.phase === 'working') return;
    if (!this.deps.imageSceneInterpret && !this.deps.imageWorldInterpret) return;
    if (!ACCEPTED_IMAGE_TYPES.includes(file.type as (typeof ACCEPTED_IMAGE_TYPES)[number])) {
      this.setPhase('failed');
      this.setStatus({ chip: 'Cannot use image', text: 'Choose a PNG or JPEG image.', tone: 'error', actions: [] });
      return;
    }
    if (file.size === 0) {
      this.setPhase('failed');
      this.setStatus({ chip: 'Cannot use image', text: 'The image file is empty.', tone: 'error', actions: [] });
      return;
    }
    if (file.size > IMAGE_UPLOAD_MAX_BYTES) {
      this.setPhase('failed');
      this.setStatus({ chip: 'Cannot use image', text: `The image is larger than ${Math.round(IMAGE_UPLOAD_MAX_BYTES / (1024 * 1024))} MB. Choose a smaller image.`, tone: 'error', actions: [] });
      return;
    }
    this.setPhase('working');
    this.abort = new AbortController();
    const signal = this.abort.signal;
    this.tick('Looking at your image…');
    try {
      const encoded = await encodeImageForUpload(file);
      if (signal.aborted || this.disposed) return;
      if (!encoded.ok) {
        this.stopTick();
        this.setPhase('failed');
        this.setStatus({ chip: 'Cannot use image', text: encoded.message, tone: 'error', actions: [] });
        return;
      }
      const prompt = this.input.value.trim();
      // Prefer the WorldGen path: an uploaded image becomes a real world
      // (castle/island/forest), not a forced residential SceneKit template.
      if (this.deps.imageWorldInterpret) {
        const run = await runWorldFromImage(encoded, prompt, this.deps.imageWorldInterpret, signal);
        this.stopTick();
        if (signal.aborted || this.disposed) return;
        this.showDetails(run.view.state === 'ready' ? run.view.warnings : [], run.view.state === 'ready' ? run.view.note : '');
        if (run.view.state === 'error' || run.buildable.size === 0) {
          this.setPhase('failed');
          this.setStatus({ chip: 'Cannot create from image', text: run.view.state === 'error' ? run.view.message : 'No world could be planned from this image.', tone: 'error', actions: run.status.state === 'api-error' ? [{ label: 'Retry', run: () => void this.submitImage(file), primary: true, testid: 'cmd-retry' }] : [] });
          return;
        }
        const preferred = run.view.state === 'ready' ? (run.view.candidates.find((c) => c.preferred) ?? run.view.candidates[0]) : undefined;
        const bp = preferred ? run.buildable.get(preferred.strategy) : undefined;
        if (!bp) {
          this.setPhase('failed');
          this.setStatus({ chip: 'Cannot create from image', text: 'No valid world could be planned from this image.', tone: 'error', actions: [] });
          return;
        }
        if (run.view.state === 'ready') this.rememberDetails(bp.identity.id, run.view.warnings, run.view.note);
        this.deps.setCreatePrompt?.(prompt);
        this.deps.confirmReplace(() => {
          this.deps.buildLandscape(bp);
          if (run.view.state === 'ready') this.deps.notify(`${run.view.label}: ${run.view.candidates.find((c) => c.preferred)?.title ?? 'World'} (from an uploaded image).`);
        });
        return;
      }
      const run = await runSceneFromImage(encoded, prompt, this.deps.imageSceneInterpret!, signal, this.deps.studioSeaLevel);
      this.stopTick();
      if (signal.aborted || this.disposed) return;
      this.showDetails(run.view.state === 'ready' ? run.view.warnings : [], run.view.state === 'ready' ? run.view.note : '');
      if (run.view.state === 'error') {
        this.setPhase('failed');
        this.setStatus({ chip: 'Cannot create from image', text: run.view.message, tone: 'error', actions: run.status.state === 'api-error' || run.status.state === 'validation-failure' ? [{ label: 'Retry', run: () => void this.submitImage(file), primary: true, testid: 'cmd-retry' }] : [] });
        return;
      }
      if (!run.buildable) {
        this.setPhase('failed');
        this.setStatus({ chip: 'Cannot create from image', text: 'The image could not be interpreted into a world.', tone: 'error', actions: [] });
        return;
      }
      const buildable = run.buildable;
      const view = run.view;
      if (view.state === 'ready') this.rememberDetails(buildable.blueprint.identity.id, view.warnings, view.note);
      const wasLiveAi = run.status.state === 'ai-success';
      this.deps.confirmReplace(() => {
        this.deps.buildScene(buildable);
        if (view.state === 'ready') this.deps.notify(`${view.label}: ${view.title}, ${view.objectCount} objects (from an uploaded image).`);
        if (wasLiveAi) this.deps.onLiveSceneBuilt?.(prompt || '(image-guided world)');
      });
    } finally {
      this.stopTick();
      if (!this.disposed && (this.phase as Phase) === 'working') this.setPhase('idle');
    }
  }

  // ------------------------------------------------------------ create scene
  private async createScene(prompt: string, offlineOnly: boolean): Promise<void> {
    const signal = (this.abort as AbortController).signal;
    let run: SceneRun;
    if (offlineOnly || !this.deps.aiAvailable) {
      run = runSceneDeterministic(prompt, '', this.deps.studioSeaLevel);
    } else {
      this.tick('Planning your scene with Gemini…');
      run = await runSceneAi(prompt, '', this.deps.sceneInterpret, signal, this.deps.studioSeaLevel);
    }
    this.stopTick();
    if (signal.aborted || this.disposed) return;
    this.showDetails(run.view.state === 'ready' ? run.view.warnings : [], run.view.state === 'ready' ? run.view.note : '');
    if (run.view.state === 'error') {
      this.setPhase('failed');
      this.setStatus({ chip: 'Cannot create', text: run.view.message, tone: 'error', actions: [] });
      return;
    }
    const aiTried = this.deps.aiAvailable && !offlineOnly;
    if (aiTried && (run.status.state === 'api-error' || run.status.state === 'validation-failure')) {
      // Gemini was tried and failed: do not silently build something else.
      const why = run.status.state === 'api-error' ? run.status.message.replace(/ Showing the deterministic.*$/s, '') : run.status.message.replace(/ Showing the deterministic.*$/s, '');
      this.fail(why, () => void this.submit(prompt, 'create-scene'), run.buildable ? () => void this.createScene(prompt, true) : undefined);
      return;
    }
    if (!run.buildable) {
      this.setPhase('failed');
      this.setStatus({ chip: 'Cannot create', text: 'The scene could not be built.', tone: 'error', actions: [] });
      return;
    }
    const buildable = run.buildable;
    const view = run.view;
    if (view.state === 'ready') this.rememberDetails(buildable.blueprint.identity.id, view.warnings, view.note);
    const wasLiveAi = run.status.state === 'ai-success';
    this.deps.confirmReplace(() => {
      this.deps.buildScene(buildable);
      if (view.state === 'ready') this.deps.notify(`${view.label}: ${view.title}, ${view.objectCount} objects.`);
      // Automatic HumanLens visual review: only for a real live-Gemini scene, only after it is
      // actually built (so capture has something real to screenshot), never for the offline
      // deterministic fallback.
      if (wasLiveAi) this.deps.onLiveSceneBuilt?.(prompt);
    });
  }

  // -------------------------------------------------------- create landscape
  private async createLandscape(prompt: string, offlineOnly: boolean): Promise<void> {
    const signal = (this.abort as AbortController).signal;
    let run: GenerationRun;
    let aiState: string | null = null;
    let message = '';
    if (offlineOnly || !this.deps.aiAvailable) {
      run = runGeneration(prompt, '');
    } else {
      this.tick('Interpreting your description with Gemini…');
      const r = await runAiGeneration(prompt, '', this.deps.landscapeInterpret, signal);
      run = r;
      aiState = r.status.state;
      message = r.status.message;
    }
    this.stopTick();
    if (signal.aborted || this.disposed) return;
    if (aiState === 'api-error' || aiState === 'validation-failure') {
      this.fail(message.replace(/ Showing deterministic.*$/s, ''), () => void this.submit(prompt, 'create-landscape'), run.buildable.size > 0 ? () => void this.createLandscape(prompt, true) : undefined);
      return;
    }
    const view = run.view;
    const preferred = view.state === 'ready' ? (view.candidates.find((c) => c.preferred) ?? view.candidates[0]) : undefined;
    const bp = preferred ? run.buildable.get(preferred.strategy) : undefined;
    if (!bp) {
      this.setPhase('failed');
      this.setStatus({ chip: 'Cannot create', text: view.state === 'error' ? view.message : 'No valid world could be planned from this description.', tone: 'error', actions: [] });
      return;
    }
    // Semantic acceptance gate: reject a world that does not actually contain what
    // was asked (e.g., a castle request that produced houses) before building it.
    const gate = checkSemantics(bp, interpretPrompt(prompt));
    if (!gate.ok) {
      this.setPhase('failed');
      this.setStatus({ chip: 'Not the requested world', text: `${gate.issues[0]} Try rephrasing the request.`, tone: 'error', actions: [] });
      return;
    }
    this.showDetails(view.state === 'ready' ? view.warnings : [], view.state === 'ready' ? view.note : '');
    if (view.state === 'ready') this.rememberDetails(bp.identity.id, view.warnings, view.note);
    this.deps.setCreatePrompt?.(prompt);
    this.deps.confirmReplace(() => this.deps.buildLandscape(bp));
  }

  // -------------------------------------------------------------------- edit
  private async edit(prompt: string): Promise<void> {
    const d = this.deps.director;
    this.tick('Asking Gemini to change the world…');
    await d.generate(prompt, 'edit');
    this.stopTick();
    if (this.disposed) return;
    const state = d.getState();
    if (state.status === 'error' && state.error) {
      const e = state.error;
      this.setPhase('failed');
      this.setStatus({
        chip: e.code === 'NOT_LIVE' || e.code === 'NO_KEY' ? 'Needs Gemini' : 'Edit failed',
        text: e.code === 'NOT_LIVE' || e.code === 'NO_KEY' ? 'Editing in words needs live Gemini, which is not configured on this server.' : e.message,
        tone: 'error',
        actions: e.retryable ? [{ label: 'Retry', run: () => void d.retry().then(() => this.afterEdit()), primary: true, testid: 'cmd-retry' }] : [],
      });
      return;
    }
    await this.afterEdit();
  }

  private async afterEdit(): Promise<void> {
    const d = this.deps.director;
    const state = d.getState();
    const p = state.preview;
    if (state.status !== 'preview' || !p) return;
    const t = p.translation;
    this.showDetails(t.outcomes.filter((o) => o.status === 'rejected').map((o) => `${o.op}: ${o.reason ?? 'rejected'}`), p.proposal.summary);
    if (!t.applicable) {
      const why = t.outcomes.find((o) => o.status === 'rejected')?.reason ?? 'The change could not be applied.';
      d.discard();
      this.setPhase('failed');
      this.setStatus({ chip: 'Not applied', text: `${p.proposal.summary} — but ${why} Nothing changed.`, tone: 'warn', actions: [] });
      return;
    }
    if (!d.apply()) {
      this.setPhase('failed');
      this.setStatus({ chip: 'Not applied', text: 'The world changed while the edit was being prepared. Try again.', tone: 'warn', actions: [{ label: 'Retry', run: () => void this.submit(this.lastPrompt, 'edit'), primary: true }] });
      return;
    }
    const applied = d.getState().lastApplied;
    this.setPhase('result');
    this.input.value = '';
    this.refresh();
    this.setStatus({
      chip: 'Gemini edit',
      ai: true,
      text: `${applied?.label ?? p.proposal.summary}`,
      actions: [{ label: 'Undo', run: () => { this.deps.undo(); this.setStatus({ text: 'Undone.', actions: [] }); }, testid: 'cmd-undo' }],
    });
    if (applied) this.deps.onApplied(applied.entityIds, applied.label);
  }

  /** The studio restarts after a build, so the plan's warnings are kept for the next boot of the same world. */
  private restoreDetails(): void {
    const id = this.deps.currentBlueprint?.identity.id;
    if (!id) return;
    try {
      const raw = sessionStorage.getItem('ww.cmd.details');
      const saved = raw ? (JSON.parse(raw) as { id?: string; warnings?: unknown; note?: unknown }) : null;
      if (saved?.id === id && Array.isArray(saved.warnings)) this.showDetails(saved.warnings.filter((w): w is string => typeof w === 'string'), typeof saved.note === 'string' ? saved.note : '');
    } catch {
      /* details are optional */
    }
  }

  private rememberDetails(id: string, warnings: readonly string[], note: string): void {
    try {
      sessionStorage.setItem('ww.cmd.details', JSON.stringify({ id, warnings: warnings.slice(0, 12), note: note.slice(0, 300) }));
    } catch {
      /* optional */
    }
  }

  private showDetails(warnings: readonly string[], note: string): void {
    const d = this.decision();
    const parts: HTMLElement[] = [h('p', { class: 'ww-note', text: `Routing: ${d.reason}` })];
    if (note) parts.push(h('p', { class: 'ww-note', text: note }));
    if (warnings.length) {
      parts.push(h('p', { class: 'ww-card-title', text: 'Not shown or adjusted' }));
      parts.push(h('ul', { class: 'ww-issue-list', attrs: { 'data-testid': 'cmd-warnings' } }, warnings.slice(0, 12).map((w) => h('li', { text: w }))));
    }
    this.detailsBody.replaceChildren(...parts);
  }
}
