import { h } from './dom';

/** Causal Ledger & Timeline: combined history view showing the world's
 *  causal ledger entries and the event timeline rail in one scrollable panel. */
export class CausalLedgerPanel {
  readonly element: HTMLElement;

  constructor(ledgerElement: HTMLElement, timelineElement: HTMLElement) {
    this.element = h('section', {
      class: 'ww-panel ww-glass ww-causal-ledger',
      attrs: { 'aria-label': 'Causal Ledger & Timeline' },
    }, [
      h('div', { class: 'ww-panel-head' }, [
        h('h2', { text: 'Causal Ledger & Timeline' }),
      ]),
      h('div', { class: 'ww-causal-ledger-body' }, [
        ledgerElement,
        timelineElement,
      ]),
    ]);

    ledgerElement.hidden = false;
    timelineElement.hidden = false;
  }

  dispose(): void {
    this.element.remove();
  }
}
