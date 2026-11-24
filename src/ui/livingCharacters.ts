import type { StudioActions } from './actions';
import { h } from './dom';
import { HierarchyPanel } from './hierarchy';
import { InspectorPanel } from './inspector';
import type { World } from '../core/types';

/** Living Characters: scene entity hierarchy + inspector for the selected
 *  character/entity. One panel, two views (Characters / Details). */
export class LivingCharacters {
  readonly element: HTMLElement;
  private readonly hierarchy: HierarchyPanel;
  private readonly inspector: InspectorPanel;
  private readonly charactersBtn: HTMLButtonElement;
  private readonly detailsBtn: HTMLButtonElement;
  private mode: 'characters' | 'details' = 'characters';

  constructor(actions: StudioActions) {
    this.hierarchy = new HierarchyPanel(actions);
    this.inspector = new InspectorPanel(actions);

    this.charactersBtn = h('button', {
      class: 'ww-seg-btn is-active',
      text: 'Characters',
      attrs: { type: 'button', role: 'radio', 'aria-checked': 'true', 'data-mode': 'characters' },
      on: { click: () => this.setMode('characters') },
    });
    this.detailsBtn = h('button', {
      class: 'ww-seg-btn',
      text: 'Details',
      attrs: { type: 'button', role: 'radio', 'aria-checked': 'false', 'data-mode': 'details' },
      on: { click: () => this.setMode('details') },
    });

    this.element = h('section', {
      class: 'ww-panel ww-glass ww-living-characters',
      attrs: { 'aria-label': 'Living Characters' },
    }, [
      h('div', { class: 'ww-panel-head' }, [
        h('h2', { text: 'Living Characters' }),
        h('div', { class: 'ww-seg', attrs: { role: 'radiogroup', 'aria-label': 'View' } }, [this.charactersBtn, this.detailsBtn]),
      ]),
      h('div', { class: 'ww-living-characters-body' }, [
        this.hierarchy.element,
        this.inspector.element,
      ]),
    ]);

    this.hierarchy.element.hidden = false;
    this.inspector.element.hidden = true;
  }

  private setMode(mode: 'characters' | 'details'): void {
    if (this.mode === mode) return;
    this.mode = mode;
    this.charactersBtn.setAttribute('aria-checked', String(mode === 'characters'));
    this.detailsBtn.setAttribute('aria-checked', String(mode === 'details'));
    this.charactersBtn.classList.toggle('is-active', mode === 'characters');
    this.detailsBtn.classList.toggle('is-active', mode === 'details');
    this.hierarchy.element.hidden = mode !== 'characters';
    this.inspector.element.hidden = mode !== 'details';
  }

  update(world: World): void {
    this.hierarchy.update(world);
    this.inspector.update(world);
  }

  dispose(): void {
    this.hierarchy.element.remove();
    this.inspector.element.remove();
    this.element.remove();
  }
}
