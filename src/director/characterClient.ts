/**
 * Living Characters — typed integration boundary for the character conversation
 * endpoint (NOT implemented in this branch).
 *
 * The engine agent implements the proxy `character` task and wires this
 * boundary to `POST /api/director/character` (or equivalent). Until then the
 * UI renders the "unavailable" state and never fabricates a reply or proposal.
 *
 * A character turn returns two untrusted parts, both validated before display:
 * - `reply`   : text shown in the conversation history (textContent only)
 * - `proposal`: optional World Proposal, validated + translated like any
 *               Director proposal, offered for explicit user Accept / Reject.
 *               A character never applies changes itself.
 */
import type { EntityId } from '../core/types';

export interface CharacterTurnRequest {
  readonly characterId: EntityId;
  /** The user's message (1-600 chars, validated by the boundary impl). */
  readonly message: string;
  /** World seq the reply should be grounded in (memory context base). */
  readonly baseSeq: number;
}

export interface CharacterTurnReply {
  readonly requestId: string;
  /** Validated reply text to display. */
  readonly reply: string;
  /** Optional proposal for explicit user review. Never applied automatically. */
  readonly proposal?: unknown;
}

export type CharacterTurnResult =
  | {
      readonly ok: true;
      readonly value: CharacterTurnReply;
    }
  | {
      readonly ok: false;
      /** One of: UNAVAILABLE | NETWORK | CANCELLED | RATE_LIMITED | TIMEOUT |
          UPSTREAM | INVALID_TURN | REJECTED */
      readonly code: string;
      readonly message: string;
      readonly retryable: boolean;
      readonly retryAfterSec?: number;
    };

export interface CharacterClient {
  /** True when a character conversation endpoint is configured and reachable. */
  readonly available: boolean;
  /** Sends one turn and returns the admitted reply (+ optional proposal). */
  requestTurn(request: CharacterTurnRequest, signal: AbortSignal): Promise<CharacterTurnResult>;
}
