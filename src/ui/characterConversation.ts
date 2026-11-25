import type { StudioActions } from './actions';
import { h } from './dom';
import type { EntityId, World } from '../core/types';
import { admitCharacterTurn } from '../director/characters';
import { applyTranslation } from '../director/apply';
import type { Translation } from '../director/translate';
import type { CharacterClient, CharacterTurnRequest, CharacterTurnResult } from '../director/characterClient';

type ChatMessage = { readonly role: 'user' | 'character'; readonly text: string };

const ERROR_TITLES: Readonly<Record<string, string>> = {
  UNAVAILABLE: 'Character conversation unavailable',
  NETWORK: 'Could not reach the character service.',
  CANCELLED: 'The request was cancelled.',
  RATE_LIMITED: 'Character service rate limit reached.',
  TIMEOUT: 'The character took too long to reply.',
  UPSTREAM: 'Character service error.',
  INVALID_TURN: 'The character turn was not accepted.',
  REJECTED: 'The character proposal was rejected.',
};

/** Conversation with a selected character: history, input, and explicit
 *  Accept / Reject of any proposal the character makes. Never applies a
 *  proposal automatically; the client boundary is wired by the engine agent. */
export class CharacterConversation {
  readonly element: HTMLElement;
  private readonly client: CharacterClient | null;
  private readonly actions: StudioActions;
  private readonly history: HTMLElement;
  private readonly input: HTMLTextAreaElement;
  private readonly sendBtn: HTMLButtonElement;
  private readonly status: HTMLElement;
  private readonly proposal: HTMLElement;
  private readonly acceptBtn: HTMLButtonElement;
  private readonly rejectBtn: HTMLButtonElement;
  private readonly unavailable: HTMLElement;
  private readonly inputRow: HTMLElement;
  private messages: ChatMessage[] = [];
  private abort: AbortController | null = null;
  private characterId: EntityId | null = null;
  private baseSeq = 0;
  private pending: { readonly requestId: string; readonly translation: Translation } | null = null;
  private disposed = false;

  constructor(actions: StudioActions, client: CharacterClient | null) {
    this.actions = actions;
    this.client = client;

    this.history = h('div', { class: 'ww-chat-history', attrs: { role: 'log', 'aria-label': 'Conversation history' } });
    this.input = h('textarea', {
      class: 'ww-director-input',
      attrs: {
        rows: '2',
        maxlength: '600',
        'aria-label': 'Message to the selected character',
        spellcheck: 'true',
        dir: 'auto',
        placeholder: 'Say something to the selected character…',
      },
      on: {
        input: () => this.updateSend(),
        keydown: (e) => {
          if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            this.send();
          }
        },
      },
    });
    this.sendBtn = h('button', {
      class: 'ww-btn is-primary is-small',
      text: 'Send',
      attrs: { type: 'button', disabled: '' },
      on: { click: () => this.send() },
    });
    this.inputRow = h('div', { class: 'ww-chat-input-row' }, [this.input, this.sendBtn]);

    this.status = h('div', { class: 'ww-chat-status', attrs: { 'aria-live': 'polite' } });
    this.status.hidden = true;

    this.acceptBtn = h('button', {
      class: 'ww-btn is-primary is-small',
      text: 'Accept',
      attrs: { type: 'button' },
      on: { click: () => this.handleAccept() },
    });
    this.rejectBtn = h('button', {
      class: 'ww-btn is-small',
      text: 'Reject',
      attrs: { type: 'button' },
      on: { click: () => this.handleReject() },
    });
    this.proposal = h('div', { class: 'ww-chat-proposal ww-director-card', attrs: { role: 'region', 'aria-label': 'Character proposal' } });
    this.proposal.hidden = true;

    this.unavailable = h('div', { class: 'ww-lf-state' }, [
      h('strong', { text: 'Character conversation unavailable' }),
      h('p', { class: 'ww-note', text: 'The character conversation endpoint is not wired in this build. The engine agent must connect the character task (POST /api/director/character) before a selected character can exchange messages.' }),
    ]);
    this.unavailable.hidden = true;

    this.element = h('section', {
      class: 'ww-panel ww-glass ww-character-conversation',
      attrs: { 'aria-label': 'Character conversation' },
    }, [
      h('div', { class: 'ww-panel-head' }, [h('h2', { text: 'Character conversation' })]),
      this.history,
      this.status,
      this.unavailable,
      this.proposal,
      this.inputRow,
    ]);
    this.element.hidden = true;
    this.refreshSend();
  }

  /** Call from the shell whenever selection or the world changes. */
  update(world: World, characterId: EntityId | null): void {
    if (this.disposed) return;
    this.baseSeq = world.seq;
    this.characterId = characterId;
    const show = characterId !== null;
    this.element.hidden = !show;
    if (!show) {
      this.proposal.hidden = true;
      this.status.hidden = true;
      this.unavailable.hidden = true;
      this.inputRow.hidden = true;
      this.pending = null;
      this.abort?.abort();
      this.abort = null;
      return;
    }
    this.inputRow.hidden = false;
    if (this.client === null) {
      this.unavailable.hidden = false;
      this.status.hidden = true;
      this.proposal.hidden = true;
      this.input.disabled = true;
      this.sendBtn.disabled = true;
      return;
    }
    this.unavailable.hidden = true;
    this.status.hidden = true;
    this.proposal.hidden = true;
    this.input.disabled = false;
    this.sendBtn.disabled = this.input.value.trim().length === 0 || this.abort !== null;
    this.refreshSend();
  }

  private updateSend(): void {
    if (this.characterId === null || this.client === null) return;
    this.sendBtn.disabled = this.input.value.trim().length === 0 || this.abort !== null;
  }

  private refreshSend(): void {
    this.updateSend();
  }

  private async send(): Promise<void> {
    if (this.characterId === null || this.client === null || this.abort !== null) return;
    const message = this.input.value.trim();
    if (message.length === 0) return;
    this.input.value = '';
    this.updateSend();
    this.messages.push({ role: 'user', text: message });
    this.renderHistory();
    this.scrollToBottom();

    this.abort = new AbortController();
    this.setStatus('loading', 'Character is thinking…');
    this.proposal.hidden = true;
    this.pending = null;
    this.input.disabled = true;
    this.sendBtn.disabled = true;

    const request: CharacterTurnRequest = { characterId: this.characterId, message, baseSeq: this.baseSeq };
    let result: CharacterTurnResult;
    try {
      result = await this.client.requestTurn(request, this.abort.signal);
    } catch {
      result = { ok: false, code: 'NETWORK', message: 'The request failed unexpectedly.', retryable: true };
    }
    if (this.disposed) return;
    const now = this.abort;
    this.abort = null;
    if (now?.signal.aborted) {
      this.setStatus('idle', '');
      this.input.disabled = false;
      this.updateSend();
      return;
    }

    if (!result.ok) {
      this.setStatus('error', ERROR_TITLES[result.code] ?? 'Something went wrong.', result);
      this.input.disabled = false;
      this.updateSend();
      return;
    }

    const { reply, proposal } = result.value;
    this.messages.push({ role: 'character', text: reply });
    this.renderHistory();
    this.scrollToBottom();

    if (proposal !== undefined) {
      const admitted = admitCharacterTurn(this.actions.store.getState(), { reply, proposal });
      if (!admitted.ok) {
        this.setStatus('error', 'The character made a proposal I could not validate.', {
          ok: false, code: 'INVALID_TURN', message: admitted.errors.map((e) => e.message).join(' · '), retryable: false,
        } as CharacterTurnResult);
        this.input.disabled = false;
        this.updateSend();
        return;
      }
      if (admitted.translation) {
        this.showProposal(result.value.requestId, admitted.translation);
      }
    }
    this.input.disabled = false;
    this.updateSend();
  }

  private showProposal(requestId: string, translation: Translation): void {
    this.pending = { requestId, translation };
    const sum = this.summaryOf(translation);
    const blocked = !translation.applicable;
    const lines = translation.outcomes.map((o) => h('li', { class: `ww-op is-${o.status}` }, [
      h('span', { class: 'ww-op-mark', text: o.status === 'accepted' ? '✓' : '✕', attrs: { 'aria-label': o.status } }),
      h('span', { class: 'ww-op-text', text: o.op + (o.reason ? ` — ${o.reason}` : '') }),
    ]));
    const parts: Array<HTMLElement | null> = [
      h('p', { class: 'ww-card-title', text: 'The character proposes a change' }),
      h('p', { class: 'ww-note', text: 'Review it. Accept applies it as one undoable step; Reject discards it.' }),
      h('p', { class: 'ww-proposal-summary', text: sum.summary, attrs: { dir: 'auto' } }),
      h('p', { class: 'ww-proposal-stats', text: sum.stats }),
      h('ol', { class: 'ww-op-list', attrs: { 'aria-label': 'Proposed operations' } }, lines),
      blocked ? h('p', { class: 'ww-warn', text: 'Some operations were rejected, so this proposal cannot be applied as-is.' }) : null,
      h('div', { class: 'ww-btn-row' }, [this.acceptBtn, this.rejectBtn]),
    ];
    this.proposal.replaceChildren(...parts.filter((p): p is HTMLElement => p !== null));
    this.proposal.hidden = false;
    this.acceptBtn.disabled = blocked;
    this.rejectBtn.disabled = false;
    this.acceptBtn.focus();
  }

  private summaryOf(translation: Translation): { summary: string; stats: string } {
    let added = 0, changed = 0, removed = 0;
    for (const e of translation.events) {
      if (e.type === 'entity/added') added += 1;
      else if (e.type === 'entity/removed') removed += 1;
      else changed += 1;
    }
    const stats = [translation.outcomes.length > 0 ? `${translation.outcomes.length} operation${translation.outcomes.length === 1 ? '' : 's'}` : null,
      added ? `${added} new` : null, changed ? `${changed} change${changed === 1 ? '' : 's'}` : null, removed ? `${removed} removed` : null].filter(Boolean).join(' · ');
    return { summary: translation.display.summary, stats };
  }

  private async handleAccept(): Promise<void> {
    if (!this.pending) return;
    const { translation } = this.pending;
    const world = this.actions.store.getState();
    if (world.seq !== translation.baseSeq) {
      this.setStatus('error', 'The world changed after this proposal was made. Re-send your message.', { ok: false, code: 'STALE', message: 'The world changed after this proposal was made.', retryable: true, retryAfterSec: 0 } as CharacterTurnResult);
      return;
    }
    const ctx = { mode: 'recorded' as const, requestId: this.pending.requestId };
    const outcome = applyTranslation(this.actions.store, translation, ctx);
    this.pending = null;
    this.proposal.hidden = true;
    if (!outcome.ok) {
      this.setStatus('error', `Could not apply the proposal: ${outcome.reason}`, { ok: false, code: 'REJECTED', message: outcome.reason, retryable: false } as CharacterTurnResult);
      return;
    }
    this.messages.push({ role: 'character', text: 'Change applied to the world.' });
    this.renderHistory();
    this.scrollToBottom();
    this.actions.notify(`Character proposal applied · undo with Ctrl+Z.`);
  }

  private handleReject(): void {
    this.pending = null;
    this.proposal.hidden = true;
    this.messages.push({ role: 'character', text: 'Proposal declined.' });
    this.renderHistory();
    this.scrollToBottom();
    this.actions.notify('Character proposal declined.');
  }

  private setStatus(kind: 'idle' | 'loading' | 'error', text: string, result?: CharacterTurnResult): void {
    this.status.hidden = false;
    this.status.replaceChildren();
    if (kind === 'loading') {
      this.status.append(h('div', { class: 'ww-director-card is-loading' }, [
        h('span', { class: 'ww-spinner', attrs: { 'aria-hidden': 'true' } }),
        h('span', { text: text }),
        h('button', { class: 'ww-btn is-small', text: 'Cancel', attrs: { type: 'button' }, on: { click: () => this.cancel() } }),
      ]));
      return;
    }
    if (kind === 'error') {
      this.status.className = 'ww-chat-status ww-director-card is-error';
      this.status.setAttribute('role', 'alert');
      const errorResult = result && !result.ok ? result : undefined;
      const message = errorResult?.message;
      const retry = errorResult?.retryable
        ? h('button', { class: 'ww-btn is-small', text: errorResult.retryAfterSec ? `Retry in ${errorResult.retryAfterSec} s` : 'Retry', attrs: { type: 'button' }, on: { click: () => this.retryLast() } })
        : null;
      const dismiss = h('button', { class: 'ww-btn is-small is-ghost', text: 'Dismiss', attrs: { type: 'button' }, on: { click: () => { this.status.hidden = true; } } });
      const parts: Array<HTMLElement | null> = [
        h('p', { class: 'ww-card-title', text: text }),
        message ? h('p', { text: message }) : null,
        h('div', { class: 'ww-btn-row' }, [retry, dismiss].filter((b): b is HTMLButtonElement => b !== null)),
      ];
      this.status.replaceChildren(...parts.filter((p): p is HTMLElement => p !== null));
      return;
    }
    this.status.hidden = true;
  }

  private cancel(): void {
    this.abort?.abort();
    this.abort = null;
    this.input.disabled = false;
    this.updateSend();
    this.setStatus('idle', '');
  }

  private retryLast(): void {
    const lastUser = [...this.messages].reverse().find((m) => m.role === 'user');
    if (!lastUser) return;
    this.input.value = lastUser.text;
    this.updateSend();
    this.status.hidden = true;
    this.send();
  }

  private renderHistory(): void {
    this.history.replaceChildren();
    for (const m of this.messages) {
      const bubble = h('div', { class: `ww-chat-message ${m.role === 'user' ? 'is-user' : 'is-character'}` }, [
        h('p', { text: m.text, attrs: { dir: 'auto' } }),
      ]);
      this.history.append(bubble);
    }
  }

  private scrollToBottom(): void {
    this.history.scrollTop = this.history.scrollHeight;
  }

  dispose(): void {
    this.disposed = true;
    this.abort?.abort();
    this.abort = null;
    this.element.remove();
  }
}
