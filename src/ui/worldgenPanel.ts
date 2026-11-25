/**
 * World Generator panel (DOM). Prompt + optional seed -> two validated
 * candidates with scores and reasons -> "Build this world".
 *
 * Two sources:
 * - Gemini AI: the prompt is interpreted by Gemini through the WORLDWEAVER
 *   server (key stays on the server); both planners then lay the world out
 *   deterministically and every blueprint is validated.
 * - Deterministic: keyword interpretation and the same planners. Not AI.
 * The status card says exactly which one produced the candidates on screen,
 * including fallback after an API error or a failed validation.
 *
 * Building replaces the session world, like Import does (v1 restore policy).
 * Logic lives in worldgenModel.ts; browser coverage is in
 * tests/e2e/worldgen*.spec.ts. Text is set via textContent only.
 */
import type { StrategyId, WorldBlueprint } from '../worldgen/types';
import { runSceneAi, runSceneDeterministic, type BuildableScene, type SceneInterpreter, type SceneResultView, type SceneRun } from './sceneModel';
import { h, icon } from './dom';
import {
  AI_LABEL,
  GENERATOR_LABEL,
  PROMPT_MAX_LENGTH,
  runAiGeneration,
  runGeneration,
  type AiInterpreter,
  type AiStatus,
  type CandidateView,
  type GeneratorView,
} from './worldgenModel';

export type WorldgenSource = 'ai' | 'deterministic';
export type WorldgenMode = 'landscape' | 'scene';

/** Compact optional prompt examples. Each is a concrete world description the
 *  user can one-click into the prompt. Never presented as AI output. */
const EXAMPLE_PROMPTS: ReadonlyArray<{ readonly key: string; readonly label: string; readonly prompt: string }> = [
  { key: 'accessible-living', label: 'Accessible living', prompt: 'A step-free community garden with wide paved paths, raised planters at several heights, shaded seating and tactile signage.' },
  { key: 'pediatric-healthcare', label: 'Pediatric healthcare familiarization', prompt: 'A bright, welcoming clinic waiting area with a play nook, soft colours, a fish tank and clear wayfinding to examination rooms.' },
  { key: 'sensory-friendly', label: 'Sensory-friendly environments', prompt: 'A calm sensory room with dimmable warm lighting, soft floor mats, a quiet corner, muted colours and minimal background noise.' },
  { key: 'immersive-education', label: 'Immersive education', prompt: 'An outdoor amphitheatre with tiered seating, a demonstration garden, interpretive signage and a covered teaching pavilion.' },
  { key: 'community-reconstruction', label: 'Conceptual community reconstruction', prompt: 'A neighbourhood square being rebuilt with a market hall, shared workshops, co-working spaces and a central fountain.' },
  { key: 'senior-friendly', label: 'Senior-friendly environments', prompt: 'A senior-friendly plaza with abundant seating, level walkways, good lighting, a community kitchen and easy access to health services.' },
];

export interface WorldgenAiOptions {
  /** True when the server reports live Gemini is configured (health.liveReady). */
  readonly available: boolean;
  /** Model name from the server health report (display only). */
  readonly model: string;
  readonly interpret: AiInterpreter;
}

export interface WorldgenPanelOptions {
  /** Replace the session world with this validated blueprint. */
  build(blueprint: WorldBlueprint): void;
  /** Replace the session world with the Crystal Kingdom. */
  loadCrystalKingdom(): void;
  /** Replace the session world with the Verdant Village showcase (deterministic, not AI). */
  loadShowcase?(): void;
  /** True when replacing the world would discard unsaved edits or open futures. */
  hasUnsavedWork(): boolean;
  /** Blueprint id of the current world if it was generated, else null. */
  currentBlueprintId: string | null;
  /** Problem with the current generated world's terrain (e.g. not stored on this device), if any. */
  currentWorldNotice?: string | null;
  /** Gemini interpretation through the server. Omit to offer the deterministic planner only. */
  ai?: WorldgenAiOptions;
  /** Realistic scenes (catalog assets laid out deterministically). Omit to hide the mode. */
  scene?: {
    /** Studio sea level, so scene entities stand on the same ground as the environment layer. */
    readonly studioSeaLevel: number;
    /** Gemini scene plan through the server proxy. */
    readonly interpret?: SceneInterpreter;
    /** Replace the session world with this built scene. */
    build(scene: BuildableScene): void;
  };
}

type Pending = { readonly kind: 'build'; readonly blueprint: WorldBlueprint } | { readonly kind: 'scene'; readonly scene: BuildableScene } | { readonly kind: 'crystal' } | { readonly kind: 'showcase' };

const STATUS_TITLES: Readonly<Record<AiStatus['state'] | 'ai-generating' | 'deterministic', string>> = {
  'ai-generating': 'Gemini is interpreting your description…',
  'ai-success': 'AI interpretation succeeded',
  fallback: 'Gemini unavailable: deterministic fallback',
  'validation-failure': 'Validation failed',
  'api-error': 'Gemini request failed: deterministic fallback',
  cancelled: 'Cancelled',
  deterministic: 'Deterministic planner (not AI)',
};

export class WorldgenPanel {
  readonly element: HTMLElement;
  private readonly prompt: HTMLTextAreaElement;
  private readonly seed: HTMLInputElement;
  private readonly generateBtn: HTMLButtonElement;
  private readonly cancelBtn: HTMLButtonElement;
  private readonly sourceBtns: Record<WorldgenSource, HTMLButtonElement>;
  private readonly label: HTMLElement;
  private readonly status: HTMLElement;
  private readonly results: HTMLElement;
  private readonly confirmBox: HTMLElement;
  private buildable: ReadonlyMap<StrategyId, WorldBlueprint> = new Map();
  private pending: Pending | null = null;
  private source: WorldgenSource;
  private mode: WorldgenMode = 'landscape';
  private readonly modeBtns: Record<WorldgenMode, HTMLButtonElement>;
  private inflight: AbortController | null = null;
  private disposed = false;

  constructor(private readonly options: WorldgenPanelOptions) {
    this.source = options.ai?.available ? 'ai' : 'deterministic';
    this.prompt = h('textarea', {
      class: 'ww-director-input',
      attrs: {
        id: 'ww-worldgen-prompt',
        rows: '3',
        maxlength: String(PROMPT_MAX_LENGTH),
        dir: 'auto',
        spellcheck: 'true',
        'aria-label': 'Describe the world to generate, in English or Arabic',
        placeholder: 'A misty coastal village with a lighthouse, a river, a waterfall and a bridge',
      },
      on: {
        input: () => this.updateControls(),
        keydown: (e) => {
          if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            void this.generate();
          }
        },
      },
    });
    this.seed = h('input', {
      class: 'ww-director-input ww-worldgen-seed',
      attrs: { id: 'ww-worldgen-seed', type: 'text', inputmode: 'numeric', autocomplete: 'off', placeholder: 'auto', 'aria-label': 'Seed (optional)', maxlength: '10' },
      on: {
        keydown: (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            void this.generate();
          }
        },
      },
    });
    this.generateBtn = h('button', { class: 'ww-btn is-primary ww-worldgen-generate', attrs: { type: 'button' }, title: 'Plan two candidate worlds (Ctrl+Enter)', on: { click: () => void this.generate() } }, [
      icon('spark'),
      h('span', { text: 'Plan worlds' }),
    ]);
    this.cancelBtn = h('button', { class: 'ww-btn is-small', attrs: { type: 'button', 'data-action': 'cancel-ai' }, text: 'Cancel', on: { click: () => this.cancel() } });
    this.cancelBtn.hidden = true;

    const sourceBtn = (source: WorldgenSource, text: string, title: string) =>
      h('button', { class: 'ww-btn is-small ww-worldgen-source', attrs: { type: 'button', 'data-source': source, 'aria-pressed': 'false' }, text, title, on: { click: () => this.setSource(source) } });
    const ai = options.ai;
    this.sourceBtns = {
      ai: sourceBtn(
        'ai',
        ai?.available ? `Gemini AI (${ai.model})` : 'Gemini AI (not configured)',
        ai?.available ? 'Gemini interprets the description on the server; the layout is planned deterministically and validated.' : 'Live Gemini is not configured on the server; this will fall back to the deterministic planner.',
      ),
      deterministic: sourceBtn('deterministic', 'Deterministic', 'Keyword interpretation and deterministic planners. No AI model is called.'),
    };
    if (!ai) this.sourceBtns.ai.disabled = true;

    const modeBtn = (mode: WorldgenMode, text: string, title: string) =>
      h('button', { class: 'ww-btn is-small ww-worldgen-mode', attrs: { type: 'button', 'data-mode': mode, 'aria-pressed': String(mode === 'landscape') }, text, title, on: { click: () => this.setMode(mode) } });
    this.modeBtns = {
      landscape: modeBtn('landscape', 'Landscape', 'Terrain, rivers, lakes and landmarks (procedural look).'),
      scene: modeBtn('scene', 'Realistic scene', 'Neighborhoods, homes and clinics built from photoreal catalog assets (PBR materials, real-scale models).'),
    };
    if (!options.scene) this.modeBtns.scene.hidden = true;
    this.label = h('span', { class: 'ww-chip is-recorded ww-worldgen-label' });
    this.status = h('div', { class: 'ww-card ww-worldgen-status', attrs: { role: 'status', 'aria-live': 'polite' } });
    this.status.hidden = true;
    this.results = h('div', { class: 'ww-worldgen-results', attrs: { 'aria-live': 'polite' } });
    this.confirmBox = h('div', { class: 'ww-card ww-worldgen-confirm', attrs: { role: 'alertdialog', 'aria-label': 'Confirm replacing the world' } });
    this.confirmBox.hidden = true;

    const current = options.currentBlueprintId
      ? h('p', { class: 'ww-note', attrs: { 'data-testid': 'worldgen-current' }, text: `Current world was generated (${options.currentBlueprintId}).` })
      : null;
    const notice = options.currentWorldNotice ? h('p', { class: 'ww-note is-warn', attrs: { 'data-testid': 'worldgen-notice', role: 'status' }, text: options.currentWorldNotice }) : null;

    this.element = h('section', { class: 'ww-panel ww-glass ww-worldgen', attrs: { 'aria-label': 'World generator' } }, [
      h('div', { class: 'ww-panel-head' }, [h('h2', { text: 'World Generator' }), this.label]),
      h('p', {
        class: 'ww-note',
        text: 'Plans a world from your description with two strategies, validates both and recommends one. With Gemini AI, Gemini interprets the description on the server; the layout itself is always planned deterministically.',
      }),
      current,
      notice,
      options.scene ? h('div', { class: 'ww-btn-row', attrs: { role: 'group', 'aria-label': 'World type' } }, [this.modeBtns.landscape, this.modeBtns.scene]) : null,
      h('div', { class: 'ww-btn-row', attrs: { role: 'group', 'aria-label': 'Interpretation source' } }, [this.sourceBtns.ai, this.sourceBtns.deterministic]),
      h('label', { class: 'ww-sr-only', text: 'World description', attrs: { for: 'ww-worldgen-prompt' } }),
      this.prompt,
      h('div', { class: 'ww-worldgen-examples', attrs: { role: 'group', 'aria-label': 'Example prompts' } }, [
        h('span', { class: 'ww-note', text: 'Try:' }),
        ...EXAMPLE_PROMPTS.map((ex) =>
          h('button', {
            class: 'ww-btn is-small ww-worldgen-example',
            attrs: { type: 'button', 'aria-label': `Example: ${ex.label}` },
            text: ex.label,
            on: { click: () => { this.prompt.value = ex.prompt; this.updateControls(); } },
          }),
        ),
      ]),
      h('div', { class: 'ww-field' }, [h('label', { class: 'ww-field-label', text: 'Seed', attrs: { for: 'ww-worldgen-seed' } }), this.seed]),
      h('div', { class: 'ww-btn-row' }, [this.generateBtn, this.cancelBtn]),
      this.status,
      this.confirmBox,
      this.results,
      h('div', { class: 'ww-btn-row' }, [
        options.loadShowcase
          ? h('button', {
              class: 'ww-btn is-small',
              attrs: { type: 'button', 'data-action': 'showcase-verdant' },
              text: 'Load Verdant Village (showcase)',
              title: 'A fixed showcase world at golden hour, planned deterministically from a fixed prompt and seed. Not AI.',
              on: { click: () => this.ask({ kind: 'showcase' }) },
            })
          : null,
        h('button', { class: 'ww-btn is-small', attrs: { type: 'button', 'data-action': 'crystal-kingdom' }, text: 'Load Crystal Kingdom', on: { click: () => this.ask({ kind: 'crystal' }) } }),
      ]),
    ]);
    this.setSource(this.source);
    this.updateControls();
  }

  dispose(): void {
    this.disposed = true;
    this.inflight?.abort();
    this.inflight = null;
    this.element.remove();
  }

  private setSource(source: WorldgenSource): void {
    if (this.inflight) return;
    this.source = source;
    for (const [s, btn] of Object.entries(this.sourceBtns)) {
      btn.setAttribute('aria-pressed', String(s === source));
      btn.classList.toggle('is-primary', s === source);
    }
    this.label.textContent = source === 'ai' ? AI_LABEL : GENERATOR_LABEL;
  }

  private updateControls(): void {
    const busy = this.inflight !== null;
    this.generateBtn.disabled = busy || this.prompt.value.trim().length === 0;
    this.prompt.readOnly = busy;
    this.seed.readOnly = busy;
    this.cancelBtn.hidden = !busy;
  }

  private async generate(): Promise<void> {
    if (this.inflight || this.prompt.value.trim().length === 0) return;
    this.hideConfirm();
    if (this.mode === 'scene' && this.options.scene) return this.generateScene();
    const ai = this.options.ai;
    if (this.source === 'deterministic' || !ai) {
      const run = runGeneration(this.prompt.value, this.seed.value);
      this.buildable = run.buildable;
      this.showStatus('deterministic', 'Keyword interpretation and deterministic planners. No AI model was called.');
      this.renderResults(run.view);
      return;
    }
    const mine = new AbortController();
    this.inflight = mine;
    this.buildable = new Map();
    this.results.replaceChildren();
    this.showStatus('ai-generating', 'The request goes to the WORLDWEAVER server, which calls Gemini. Your API key never reaches the browser.');
    this.updateControls();
    try {
      const run = await runAiGeneration(this.prompt.value, this.seed.value, ai.interpret, mine.signal);
      if (this.disposed || this.inflight !== mine) return;
      this.buildable = run.buildable;
      this.showStatus(run.status.state, run.status.message, run.status.state === 'validation-failure' ? run.status.issues : []);
      this.renderResults(run.view);
    } finally {
      if (this.inflight === mine) this.inflight = null;
      if (!this.disposed) this.updateControls();
    }
  }

  private setMode(mode: WorldgenMode): void {
    if (this.inflight || (mode === 'scene' && !this.options.scene)) return;
    this.mode = mode;
    for (const [m, btn] of Object.entries(this.modeBtns)) {
      btn.setAttribute('aria-pressed', String(m === mode));
      btn.classList.toggle('is-primary', m === mode);
    }
    this.buildable = new Map();
    this.results.replaceChildren();
    this.status.hidden = true;
    this.generateBtn.querySelector('span')!.textContent = mode === 'scene' ? 'Plan scene' : 'Plan worlds';
    this.prompt.placeholder = mode === 'scene' ? 'A realistic modern residential neighborhood with varied buildings, streets, trees and public gardens' : 'A misty coastal village with a lighthouse, a river, a waterfall and a bridge';
    this.element.dataset.mode = mode;
  }

  private async generateScene(): Promise<void> {
    const scene = this.options.scene;
    if (!scene) return;
    const ai = this.options.ai;
    if (this.source === 'deterministic' || !ai || !scene.interpret) {
      const run = runSceneDeterministic(this.prompt.value, this.seed.value, scene.studioSeaLevel);
      this.applyScene(run);
      return;
    }
    const mine = new AbortController();
    this.inflight = mine;
    this.results.replaceChildren();
    this.showStatus('ai-generating', 'The request goes to the WORLDWEAVER server, which calls Gemini to plan the scene from the asset catalog. Your API key never reaches the browser.');
    this.updateControls();
    try {
      const run = await runSceneAi(this.prompt.value, this.seed.value, scene.interpret, mine.signal, scene.studioSeaLevel);
      if (this.disposed || this.inflight !== mine) return;
      this.applyScene(run);
    } finally {
      if (this.inflight === mine) this.inflight = null;
      if (!this.disposed) this.updateControls();
    }
  }

  private applyScene(run: SceneRun): void {
    if (run.status.state === 'deterministic') this.showStatus('deterministic', 'Keyword plan and deterministic layout. No AI model was called.');
    else this.showStatus(run.status.state, run.status.message, run.status.state === 'validation-failure' ? run.status.issues : []);
    this.renderScene(run.view, run.buildable);
  }

  private renderScene(view: SceneResultView, buildable: BuildableScene | null): void {
    this.results.replaceChildren();
    if (view.state === 'idle') return;
    if (view.state === 'error') {
      this.results.append(h('div', { class: 'ww-card is-error ww-worldgen-error', attrs: { role: 'alert' } }, [h('p', { class: 'ww-card-title', text: 'Cannot plan this scene' }), h('p', { class: 'ww-note', text: view.message })]));
      return;
    }
    this.label.textContent = view.label;
    this.results.dataset.aiInference = String(view.aiInference);
    const build = h('button', {
      class: 'ww-btn is-small is-primary',
      attrs: { type: 'button', 'data-action': 'build-scene' },
      text: 'Build this scene',
      title: `Create ${view.objectCount} editable objects`,
      on: { click: () => buildable && this.ask({ kind: 'scene', scene: buildable }) },
    });
    build.disabled = !buildable;
    this.results.append(
      h('p', { class: 'ww-note ww-worldgen-seed-line', text: `Seed ${view.seed}. ${view.note}` }),
      h('div', { class: 'ww-card ww-worldgen-candidate is-preferred', attrs: { 'data-kind': view.kind, 'data-testid': 'scene-card' } }, [
        h('div', { class: 'ww-card-head' }, [h('p', { class: 'ww-card-title', text: view.title }), h('span', { class: view.aiInference ? 'ww-chip is-live' : 'ww-chip', text: view.aiInference ? 'AI plan' : 'not AI' })]),
        view.summary ? h('p', { class: 'ww-note', text: view.summary }) : null,
        h('p', { class: 'ww-note', text: `${view.kind === 'interior' ? 'Interior' : 'Exterior'} · ${view.objectCount} editable objects` }),
        h('ul', { class: 'ww-issue-list ww-scene-contents' }, view.contents.map((t) => h('li', { text: t }))),
        h('div', { class: 'ww-btn-row' }, [build]),
      ]),
    );
    if (view.warnings.length) {
      this.results.append(h('div', { class: 'ww-card ww-worldgen-reasons', attrs: { 'data-testid': 'scene-warnings' } }, [h('p', { class: 'ww-card-title', text: 'Not shown or adjusted' }), h('ul', { class: 'ww-issue-list ww-worldgen-warnings' }, view.warnings.slice(0, 12).map((w) => h('li', { text: w })))]));
    }
  }

  private cancel(): void {
    const running = this.inflight;
    if (!running) return;
    this.inflight = null;
    running.abort();
    this.showStatus('cancelled', 'Generation was cancelled. Nothing changed.');
    this.updateControls();
  }

  private showStatus(state: keyof typeof STATUS_TITLES, message: string, issues: readonly string[] = []): void {
    this.status.hidden = false;
    this.status.dataset.state = state;
    this.status.className = `ww-card ww-worldgen-status${state === 'api-error' || state === 'validation-failure' ? ' is-error' : ''}`;
    this.status.replaceChildren(h('p', { class: 'ww-card-title', text: STATUS_TITLES[state] }), h('p', { class: 'ww-note', text: message }));
    if (issues.length) this.status.append(h('ul', { class: 'ww-issue-list' }, issues.map((t) => h('li', { text: t }))));
  }

  private renderResults(view: GeneratorView): void {
    this.results.replaceChildren();
    if (view.state === 'idle') return;
    if (view.state === 'error') {
      this.results.append(h('div', { class: 'ww-card is-error ww-worldgen-error', attrs: { role: 'alert' } }, [h('p', { class: 'ww-card-title', text: 'Cannot plan this world' }), h('p', { class: 'ww-note', text: view.message })]));
      return;
    }
    // The chip always names who produced the candidates on screen.
    this.label.textContent = view.label;
    this.results.dataset.aiInference = String(view.aiInference);
    this.results.append(h('p', { class: 'ww-note ww-worldgen-seed-line', text: `Seed ${view.seed}. ${view.note}` }));
    for (const c of view.candidates) this.results.append(this.candidateCard(c));
    if (view.reasons.length) {
      this.results.append(
        h('div', { class: 'ww-card ww-worldgen-reasons' }, [
          h('p', { class: 'ww-card-title', text: 'Why this recommendation' }),
          h('ul', { class: 'ww-issue-list' }, view.reasons.map((r) => h('li', { text: r }))),
        ]),
      );
    }
    if (view.warnings.length) {
      this.results.append(h('ul', { class: 'ww-issue-list ww-worldgen-warnings' }, view.warnings.slice(0, 4).map((w) => h('li', { text: w }))));
    }
  }

  private candidateCard(c: CandidateView): HTMLElement {
    const blueprint = this.buildable.get(c.strategy);
    const build = h('button', {
      class: `ww-btn is-small${c.preferred ? ' is-primary' : ''}`,
      attrs: { type: 'button', 'data-action': 'build', 'data-strategy': c.strategy },
      text: 'Build this world',
      title: blueprint ? `Create ${c.entityCount} editable objects plus terrain, water and paths` : 'Only candidates without validation errors can be built',
      on: { click: () => blueprint && this.ask({ kind: 'build', blueprint }) },
    });
    build.disabled = !blueprint;
    return h('div', { class: `ww-card ww-worldgen-candidate${c.preferred ? ' is-preferred' : ''}`, attrs: { 'data-strategy': c.strategy, 'data-valid': String(c.valid) } }, [
      h('div', { class: 'ww-card-head' }, [
        h('p', { class: 'ww-card-title', text: `${c.title}${c.preferred ? ' · recommended' : ''}` }),
        h('span', { class: `ww-chip${c.valid ? ' is-live' : ''}`, text: c.valid ? `valid · ${c.total}` : `invalid · ${c.total}` }),
      ]),
      h('p', { class: 'ww-note', text: c.contents }),
      h('p', { class: 'ww-note', text: `${c.errors} errors · ${c.warnings} warnings · ${c.entityCount} editable objects` }),
      c.issues.length ? h('ul', { class: 'ww-issue-list' }, c.issues.map((t) => h('li', { text: t }))) : null,
      h('div', { class: 'ww-btn-row' }, [build]),
    ]);
  }

  private ask(p: Pending): void {
    if (!this.options.hasUnsavedWork()) {
      this.run(p);
      return;
    }
    this.pending = p;
    this.confirmBox.replaceChildren(
      h('p', { class: 'ww-card-title', text: p.kind === 'build' || p.kind === 'scene' ? 'Replace the current world?' : p.kind === 'showcase' ? 'Load the Verdant Village?' : 'Load the Crystal Kingdom?' }),
      h('p', { class: 'ww-note', text: 'The current world has unsaved changes or open futures. They will be lost. Undo history, the ledger and futures start fresh.' }),
      h('div', { class: 'ww-btn-row' }, [
        h('button', { class: 'ww-btn is-small is-primary', attrs: { type: 'button', 'data-action': 'confirm-replace' }, text: 'Replace', on: { click: () => this.confirm() } }),
        h('button', { class: 'ww-btn is-small', attrs: { type: 'button', 'data-action': 'cancel-replace' }, text: 'Cancel', on: { click: () => this.hideConfirm() } }),
      ]),
    );
    this.confirmBox.hidden = false;
  }

  private confirm(): void {
    const p = this.pending;
    this.hideConfirm();
    if (p) this.run(p);
  }

  private hideConfirm(): void {
    this.pending = null;
    this.confirmBox.hidden = true;
    this.confirmBox.replaceChildren();
  }

  private run(p: Pending): void {
    if (p.kind === 'build') this.options.build(p.blueprint);
    else if (p.kind === 'scene') this.options.scene?.build(p.scene);
    else if (p.kind === 'showcase') this.options.loadShowcase?.();
    else this.options.loadCrystalKingdom();
  }
}
