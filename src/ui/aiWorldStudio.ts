import type { AiInterpretationResult } from '../worldgen/aiClient';
import type { EntityId } from '../core/types';
import type { WorldStore } from '../core/store';
import type { WorldBlueprint } from '../worldgen/types';
import type { DirectorController } from '../director/controller';
import type { StudioActions } from './actions';
import { h } from './dom';
import { WorldgenPanel, type WorldgenPanelOptions } from './worldgenPanel';
import { DirectorPanel } from './director';

export interface AIWorldStudioOptions {
  readonly store: WorldStore;
  readonly controller: DirectorController;
  readonly actions: StudioActions;
  readonly build: (blueprint: WorldBlueprint) => void;
  readonly loadCrystalKingdom: () => void;
  readonly loadShowcase?: () => void;
  readonly scene?: WorldgenPanelOptions['scene'];
  readonly hasUnsavedWork: () => boolean;
  readonly currentBlueprintId: string | null;
  readonly currentWorldNotice?: string | null;
  readonly ai?: {
    readonly available: boolean;
    readonly model: string;
    readonly interpret: (prompt: string, signal: AbortSignal) => Promise<AiInterpretationResult>;
  };
  readonly onApplied: (entityIds: readonly EntityId[], label: string) => void;
  readonly focusEntity: (id: EntityId) => void;
  readonly notify: (message: string, tone?: 'info' | 'warn') => void;
}

/** AI World Studio: unifies World Generator + AI World Director + World Morph
 *  into Create World / Edit World modes. One panel, two modes. */
export class AIWorldStudio {
  readonly element: HTMLElement;
  private readonly worldgen: WorldgenPanel;
  private readonly director: DirectorPanel;
  private readonly createBtn: HTMLButtonElement;
  private readonly editBtn: HTMLButtonElement;
  private mode: 'create' | 'edit' = 'create';

  constructor(options: AIWorldStudioOptions) {
    this.worldgen = new WorldgenPanel({
      build: options.build,
      loadCrystalKingdom: options.loadCrystalKingdom,
      loadShowcase: options.loadShowcase,
      hasUnsavedWork: options.hasUnsavedWork,
      currentBlueprintId: options.currentBlueprintId,
      currentWorldNotice: options.currentWorldNotice,
      ai: options.ai,
      ...(options.scene ? { scene: options.scene } : {}),
    });
    this.director = new DirectorPanel(options.controller, options.store, {
      onApplied: options.onApplied,
      focusEntity: options.focusEntity,
    });

    this.createBtn = h('button', {
      class: 'ww-seg-btn is-active',
      text: 'Create World',
      attrs: { type: 'button', role: 'radio', 'aria-checked': 'true', 'data-mode': 'create' },
      on: { click: () => this.setMode('create') },
    });
    this.editBtn = h('button', {
      class: 'ww-seg-btn',
      text: 'Edit World',
      attrs: { type: 'button', role: 'radio', 'aria-checked': 'false', 'data-mode': 'edit' },
      on: { click: () => this.setMode('edit') },
    });

    this.element = h('section', {
      class: 'ww-panel ww-glass ww-ai-world-studio',
      attrs: { 'aria-label': 'AI World Studio' },
    }, [
      h('div', { class: 'ww-panel-head' }, [
        h('h2', { text: 'AI World Studio' }),
        h('div', { class: 'ww-seg', attrs: { role: 'radiogroup', 'aria-label': 'Studio mode' } }, [this.createBtn, this.editBtn]),
      ]),
      h('div', { class: 'ww-ai-studio-body' }, [
        this.worldgen.element,
        this.director.element,
      ]),
    ]);

    this.worldgen.element.hidden = false;
    this.director.element.hidden = true;
  }

  private setMode(mode: 'create' | 'edit'): void {
    if (this.mode === mode) return;
    this.mode = mode;
    this.createBtn.setAttribute('aria-checked', String(mode === 'create'));
    this.editBtn.setAttribute('aria-checked', String(mode === 'edit'));
    this.createBtn.classList.toggle('is-active', mode === 'create');
    this.editBtn.classList.toggle('is-active', mode === 'edit');
    this.worldgen.element.hidden = mode !== 'create';
    this.director.element.hidden = mode !== 'edit';
  }

  dispose(): void {
    this.worldgen.dispose();
    this.director.dispose();
    this.element.remove();
  }
}
