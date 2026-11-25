import type { StudioActions } from './actions';
import { h } from './dom';
import { HierarchyPanel } from './hierarchy';
import { InspectorPanel } from './inspector';
import { CharacterConversation } from './characterConversation';
import type { World } from '../core/types';
import { CHARACTER_KIND } from '../director/characters';
import type { CharacterClient } from '../director/characterClient';

/** Living Characters: scene entity hierarchy + inspector for the selected
 *  character/entity, plus a conversation view when a character is selected.
 *  One panel, three views (Characters / Details / Conversation). */
export interface LivingCharactersOptions {
  readonly actions: StudioActions;
  /** Character conversation client. Omit (or pass null) to show the
   *  unavailable state until the engine agent wires the character endpoint. */
  readonly characterClient: CharacterClient | null;
}

export class LivingCharacters {
  readonly element: HTMLElement;
  private readonly actions: StudioActions;
  private readonly hierarchy: HierarchyPanel;
  private readonly inspector: InspectorPanel;
  private readonly conversation: CharacterConversation;
  private readonly charactersBtn: HTMLButtonElement;
  private readonly detailsBtn: HTMLButtonElement;
  private mode: 'characters' | 'details' = 'characters';

  constructor(options: LivingCharactersOptions) {
    this.actions = options.actions;
    const { characterClient } = options;
    this.hierarchy = new HierarchyPanel(this.actions);
    this.inspector = new InspectorPanel(this.actions);
    this.conversation = new CharacterConversation(this.actions, characterClient);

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
        this.conversation.element,
      ]),
    ]);

    this.hierarchy.element.hidden = false;
    this.inspector.element.hidden = true;
    this.conversation.element.hidden = true;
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
    const id = this.actions.selection.get();
    const isCharacter = id !== null && world.entities[id]?.kind === CHARACTER_KIND;
    this.conversation.update(world, isCharacter ? id : null);
  }

  dispose(): void {
    this.hierarchy.element.remove();
    this.inspector.element.remove();
    this.conversation.dispose();
    this.element.remove();
  }
}
