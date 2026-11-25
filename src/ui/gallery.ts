/**
 * World gallery: one compact popover listing the worlds the studio can open.
 * Replaces the standalone URLs and the buried "Load Crystal Kingdom" buttons.
 *
 * - Crystal Kingdom: the hand-built showcase (editable entities).
 * - Alpine Village: the photoreal slice, shown in a full-screen viewer inside
 *   the studio. It is a self-contained renderer (not editable entities), so the
 *   studio's own renderer is suspended while it is open to spare memory.
 * - Verdant Village: the deterministic WorldGen showcase.
 * - Your worlds: Restore the last local save, or describe a new one.
 *
 * HUMANOVA exhibits are listed here as each one is built and reviewed.
 */
import { h, icon } from './dom';

export interface GalleryDeps {
  readonly loadCrystalKingdom: () => void;
  readonly loadVerdant: () => void;
  readonly loadAdaptiveLiving: () => void;
  readonly restoreSaved: () => void;
  readonly describeNew: () => void;
  /** Called with true when the Alpine viewer opens and false when it closes (pause/resume the studio renderer). */
  readonly onViewerChange: (open: boolean) => void;
  readonly confirmReplace: (proceed: () => void) => void;
  readonly host: HTMLElement;
}

interface Card {
  readonly id: string;
  readonly title: string;
  readonly kind: string;
  readonly text: string;
  readonly action: string;
  readonly run: () => void;
}

export const ALPINE_URL = '/photoreal.html';

export class Gallery {
  readonly button: HTMLButtonElement;
  readonly panel: HTMLElement;
  private viewer: HTMLElement | null = null;
  private openState = false;
  private readonly onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      if (this.viewer) this.closeViewer();
      else if (this.openState) this.toggle(false);
    }
  };

  constructor(private readonly deps: GalleryDeps) {
    this.button = h('button', { class: 'ww-btn is-ghost', title: 'Worlds', attrs: { type: 'button', 'aria-haspopup': 'dialog', 'aria-expanded': 'false', 'data-testid': 'gallery-btn' }, on: { click: () => this.toggle() } }, [icon('hierarchy'), h('span', { text: 'Worlds' })]);
    const cards: Card[] = [
      { id: 'new', title: 'Describe a new world', kind: 'Your words', text: 'Type a sentence in the box at the bottom. Realistic scenes are the default.', action: 'Write', run: () => { this.toggle(false); deps.describeNew(); } },
      { id: 'saved', title: 'My saved world', kind: 'Your world', text: 'Restore the world you last saved in this browser.', action: 'Restore', run: () => { this.toggle(false); deps.restoreSaved(); } },
      { id: 'adaptive-living', title: 'HUMANOVA: Adaptive Living', kind: 'HUMANOVA exhibit', text: 'An accessible home you can walk through: wide doorways, a roll-in shower, a lowered kitchen worktop. Built by the shared engine from a written specification (not AI).', action: 'Enter', run: () => { this.toggle(false); deps.confirmReplace(deps.loadAdaptiveLiving); } },
      { id: 'alpine', title: 'Alpine Village', kind: 'Photoreal showcase', text: 'A village on a river in the Alps with real-scale architecture. A viewer (not editable).', action: 'Open', run: () => { this.toggle(false); this.openViewer(); } },
      { id: 'crystal', title: 'Crystal Kingdom', kind: 'Hand-built showcase', text: 'The floating crystal citadel at dusk. Fully editable.', action: 'Load', run: () => { this.toggle(false); deps.confirmReplace(deps.loadCrystalKingdom); } },
      { id: 'verdant', title: 'Verdant Village', kind: 'Generated showcase', text: 'A deterministic landscape village at golden hour. Not AI.', action: 'Load', run: () => { this.toggle(false); deps.confirmReplace(deps.loadVerdant); } },
    ];
    this.panel = h('section', { class: 'ww-gallery ww-glass', attrs: { role: 'dialog', 'aria-label': 'Worlds', 'data-testid': 'gallery' } }, [
      h('div', { class: 'ww-gallery-head' }, [h('h2', { text: 'Worlds' }), h('button', { class: 'ww-icon-btn', attrs: { type: 'button', 'aria-label': 'Close worlds' }, on: { click: () => this.toggle(false) } }, [icon('compress')])]),
      h('div', { class: 'ww-gallery-grid' }, cards.map((c) =>
        h('article', { class: 'ww-gallery-card', attrs: { 'data-world': c.id } }, [
          h('p', { class: 'ww-chip', text: c.kind }),
          h('h3', { text: c.title }),
          h('p', { class: 'ww-note', text: c.text }),
          h('button', { class: 'ww-btn is-small', attrs: { type: 'button', 'data-action': c.id }, text: c.action, on: { click: c.run } }),
        ]),
      )),
    ]);
    this.panel.hidden = true;
    deps.host.append(this.panel);
    window.addEventListener('keydown', this.onKey);
  }

  toggle(force?: boolean): void {
    this.openState = force ?? !this.openState;
    this.panel.hidden = !this.openState;
    this.button.setAttribute('aria-expanded', String(this.openState));
  }

  private openViewer(): void {
    if (this.viewer) return;
    const frame = h('iframe', { class: 'ww-gallery-frame', attrs: { src: ALPINE_URL, title: 'Alpine Village', allow: 'fullscreen' } });
    const close = h('button', { class: 'ww-btn is-primary ww-gallery-close', attrs: { type: 'button', 'data-testid': 'viewer-close' }, on: { click: () => this.closeViewer() } }, [icon('compress'), h('span', { text: 'Back to studio' })]);
    this.viewer = h('div', { class: 'ww-gallery-viewer', attrs: { role: 'dialog', 'aria-label': 'Alpine Village viewer', 'data-testid': 'alpine-viewer' } }, [frame, close]);
    this.deps.host.append(this.viewer);
    this.deps.onViewerChange(true);
  }

  closeViewer(): void {
    if (!this.viewer) return;
    this.viewer.remove();
    this.viewer = null;
    this.deps.onViewerChange(false);
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onKey);
    this.closeViewer();
    this.panel.remove();
    this.button.remove();
  }
}
