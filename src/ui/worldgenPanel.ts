/**
 * World Generator panel (DOM). Prompt + optional seed -> two validated
 * candidates with scores and reasons -> "Build this world".
 *
 * Building replaces the session world, like Import does (v1 restore policy):
 * undo history, ledger and futures start fresh. When there is unsaved work the
 * panel asks first. Logic lives in worldgenModel.ts; browser coverage is in
 * tests/e2e/worldgen.spec.ts. Text is set via textContent only.
 */
import type { StrategyId, WorldBlueprint } from '../worldgen/types';
import { h, icon } from './dom';
import { GENERATOR_LABEL, PROMPT_MAX_LENGTH, runGeneration, type CandidateView, type GeneratorView } from './worldgenModel';

export interface WorldgenPanelOptions {
  /** Replace the session world with this validated blueprint. */
  build(blueprint: WorldBlueprint): void;
  /** Replace the session world with the Crystal Kingdom. */
  loadCrystalKingdom(): void;
  /** True when replacing the world would discard unsaved edits or open futures. */
  hasUnsavedWork(): boolean;
  /** Blueprint id of the current world if it was generated, else null. */
  currentBlueprintId: string | null;
  /** Problem with the current generated world's terrain (e.g. not stored on this device), if any. */
  currentWorldNotice?: string | null;
}

type Pending = { readonly kind: 'build'; readonly blueprint: WorldBlueprint } | { readonly kind: 'crystal' };

export class WorldgenPanel {
  readonly element: HTMLElement;
  private readonly prompt: HTMLTextAreaElement;
  private readonly seed: HTMLInputElement;
  private readonly generateBtn: HTMLButtonElement;
  private readonly results: HTMLElement;
  private readonly confirmBox: HTMLElement;
  private buildable: ReadonlyMap<StrategyId, WorldBlueprint> = new Map();
  private pending: Pending | null = null;

  constructor(private readonly options: WorldgenPanelOptions) {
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
            this.generate();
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
            this.generate();
          }
        },
      },
    });
    this.generateBtn = h('button', { class: 'ww-btn is-primary ww-worldgen-generate', attrs: { type: 'button' }, title: 'Plan two candidate worlds (Ctrl+Enter)', on: { click: () => this.generate() } }, [
      icon('spark'),
      h('span', { text: 'Plan worlds' }),
    ]);
    this.results = h('div', { class: 'ww-worldgen-results', attrs: { 'aria-live': 'polite' } });
    this.confirmBox = h('div', { class: 'ww-card ww-worldgen-confirm', attrs: { role: 'alertdialog', 'aria-label': 'Confirm replacing the world' } });
    this.confirmBox.hidden = true;

    const current = options.currentBlueprintId
      ? h('p', { class: 'ww-note', attrs: { 'data-testid': 'worldgen-current' }, text: `Current world was generated (${options.currentBlueprintId}).` })
      : null;
    const notice = options.currentWorldNotice ? h('p', { class: 'ww-note is-warn', attrs: { 'data-testid': 'worldgen-notice', role: 'status' }, text: options.currentWorldNotice }) : null;

    this.element = h('section', { class: 'ww-panel ww-glass ww-worldgen', attrs: { 'aria-label': 'World generator' } }, [
      h('div', { class: 'ww-panel-head' }, [h('h2', { text: 'World Generator' }), h('span', { class: 'ww-chip is-recorded ww-worldgen-label', text: GENERATOR_LABEL })]),
      h('p', {
        class: 'ww-note',
        text: 'Plans a world from your description with two strategies, validates both and recommends one. Interpretation uses an English and Arabic keyword lexicon; no AI model is called.',
      }),
      current,
      notice,
      h('label', { class: 'ww-sr-only', text: 'World description', attrs: { for: 'ww-worldgen-prompt' } }),
      this.prompt,
      h('div', { class: 'ww-field' }, [h('label', { class: 'ww-field-label', text: 'Seed', attrs: { for: 'ww-worldgen-seed' } }), this.seed]),
      h('div', { class: 'ww-btn-row' }, [this.generateBtn]),
      this.confirmBox,
      this.results,
      h('div', { class: 'ww-btn-row' }, [
        h('button', { class: 'ww-btn is-small', attrs: { type: 'button', 'data-action': 'crystal-kingdom' }, text: 'Load Crystal Kingdom', on: { click: () => this.ask({ kind: 'crystal' }) } }),
      ]),
    ]);
    this.updateControls();
  }

  dispose(): void {
    this.element.remove();
  }

  private updateControls(): void {
    this.generateBtn.disabled = this.prompt.value.trim().length === 0;
  }

  private generate(): void {
    if (this.prompt.value.trim().length === 0) return;
    this.hideConfirm();
    const run = runGeneration(this.prompt.value, this.seed.value);
    this.buildable = run.buildable;
    this.renderResults(run.view);
  }

  private renderResults(view: GeneratorView): void {
    this.results.replaceChildren();
    if (view.state === 'idle') return;
    if (view.state === 'error') {
      this.results.append(h('div', { class: 'ww-card is-error ww-worldgen-error', attrs: { role: 'alert' } }, [h('p', { class: 'ww-card-title', text: 'Cannot plan this world' }), h('p', { class: 'ww-note', text: view.message })]));
      return;
    }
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
      h('p', { class: 'ww-card-title', text: p.kind === 'build' ? 'Replace the current world?' : 'Load the Crystal Kingdom?' }),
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
    else this.options.loadCrystalKingdom();
  }
}
