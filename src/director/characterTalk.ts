/**
 * Living Characters: who a character is, what it has witnessed, and one
 * conversational turn (sprint 2026-11-24 §6).
 *
 * What is real here, and what is not:
 * - Memory is DETERMINISTIC OBSERVATION, not model output: a character
 *   remembers applied changes still in effect (Causal Ledger) that touched
 *   itself or anything within OBSERVE_RADIUS of it. Undone changes are
 *   forgotten. Memory is derived, so it is never invented and replays exactly.
 * - Speech needs live Gemini (`/api/director/character`). In recorded mode the
 *   proxy answers NOT_LIVE; no scripted line is shown as a character speaking.
 * - A character may propose a change. It is validated and translated here and
 *   returned for user review; this module never applies anything.
 * - Characters do not act on their own (no autonomy, no schedules).
 */
import type { CausalLedgerView } from '../core/ledger';
import { worldPose } from '../core/pose';
import type { EntityId, World } from '../core/types';
import { admitCharacterTurn, CHARACTER_KIND, CHARACTER_LIMITS, memoryId, type AdmittedTurn, type CharacterMemory } from './characters';
import type { CharacterRequestBody, ClientResult } from './client';
import { buildWorldContext } from './context';

/** Distance (world units) within which a character notices changes. */
export const OBSERVE_RADIUS = 40;

export interface CharacterProfile {
  readonly id: EntityId;
  readonly ref: string;
  readonly name: string;
  readonly role: string;
  readonly traits: readonly string[];
}

/** Characters in the world: entities of kind "character" (WorldGen) or tagged "character". */
export function listCharacters(world: World): CharacterProfile[] {
  const ctx = buildWorldContext(world);
  const out: CharacterProfile[] = [];
  for (const e of ctx.entities) {
    const id = ctx.refs.get(e.ref)!;
    const entity = world.entities[id]!;
    if (entity.kind !== CHARACTER_KIND && !entity.tags.includes(CHARACTER_KIND)) continue;
    const role = entity.tags.find((t) => !['character', 'worldgen', 'wg.character', 'lightOrb'].includes(t) && !t.includes(':') && /^[a-z-]{2,30}$/.test(t)) ?? '';
    out.push({ id, ref: e.ref, name: entity.name, role, traits: role ? [role] : [] });
  }
  return out;
}

/**
 * What the character witnessed: applied changes still in effect that changed
 * the character itself or an entity within OBSERVE_RADIUS (measured in the
 * state after the change, or before it for removals). Oldest first, at most
 * CHARACTER_LIMITS.maxMemoriesInContext (the most recent ones).
 */
export function observedMemories(world: World, ledger: Pick<CausalLedgerView, 'entries' | 'inEffect'>, characterId: EntityId, history: { readonly before: (index: number) => World | null } | null = null): CharacterMemory[] {
  const self = worldPose(world, characterId);
  if (!self) return [];
  const live = new Set(ledger.inEffect);
  const near = (w: World | null, id: EntityId) => {
    if (id === characterId) return true;
    const pose = w ? worldPose(w, id) : null;
    if (!pose) return false;
    const dx = pose.position[0] - self.position[0];
    const dz = pose.position[2] - self.position[2];
    return Math.hypot(dx, dz) <= OBSERVE_RADIUS;
  };
  const memories: CharacterMemory[] = [];
  for (const entry of ledger.entries) {
    if (!entry.accepted || !live.has(entry.index) || (entry.kind !== 'event' && entry.kind !== 'batch')) continue;
    const before = history?.before(entry.index) ?? null;
    const seen = entry.changes.filter((c) => near(c.change === 'removed' ? before : world, c.id));
    if (seen.length === 0) continue;
    // The ledger summary is engine or user text; model-written summaries are marked as reported.
    const prefix = entry.summaryOrigin === 'model' ? 'Reported: ' : '';
    const text = clip(`${prefix}${entry.summary}`, CHARACTER_LIMITS.maxMemoryChars);
    memories.push({ id: memoryId(characterId, entry.seqAfter, text), characterId, text, causedBySeq: entry.seqAfter });
  }
  return memories.slice(-CHARACTER_LIMITS.maxMemoriesInContext);
}

export type CharacterTalkOutcome =
  | { readonly ok: true; readonly reply: string; readonly translation: Extract<AdmittedTurn, { ok: true }>['translation']; readonly memories: readonly CharacterMemory[]; readonly model?: string }
  | { readonly ok: false; readonly code: string; readonly message: string; readonly retryAfterSec?: number };

export type CharacterRequest = (body: CharacterRequestBody, signal: AbortSignal) => Promise<ClientResult>;

/** One turn: builds the request from the world and its ledger, then validates the reply (never applies). */
export async function talkToCharacter(
  world: World,
  ledger: Pick<CausalLedgerView, 'entries' | 'inEffect'>,
  characterId: EntityId,
  message: string,
  request: CharacterRequest,
  signal: AbortSignal,
): Promise<CharacterTalkOutcome> {
  const profile = listCharacters(world).find((c) => c.id === characterId);
  if (!profile) return { ok: false, code: 'NOT_A_CHARACTER', message: 'That entity is not a character.' };
  const text = typeof message === 'string' ? message.normalize('NFC').trim() : '';
  if (text.length === 0 || text.length > CHARACTER_LIMITS.maxReplyChars) return { ok: false, code: 'INVALID_PROMPT', message: `Say something in 1 to ${CHARACTER_LIMITS.maxReplyChars} characters.` };
  const memories = observedMemories(world, ledger, characterId);
  const ctx = buildWorldContext(world);
  const body: CharacterRequestBody = {
    character: { ref: profile.ref, name: profile.name.slice(0, 60), role: profile.role, traits: profile.traits },
    message: text,
    memories: memories.map((m) => m.text),
    world: { worldName: ctx.worldName, biome: ctx.biome, entityCount: ctx.entityCount, entities: ctx.entities },
  };
  const result = await request(body, signal);
  if (signal.aborted) return { ok: false, code: 'CANCELLED', message: 'The conversation was cancelled.' };
  if (!result.ok) return { ok: false, code: result.code, message: result.message, ...(result.retryAfterSec !== undefined ? { retryAfterSec: result.retryAfterSec } : {}) };
  if (result.mode !== 'live') return { ok: false, code: 'NOT_LIVE', message: 'Character replies require live Gemini.' };
  let raw: unknown;
  try {
    raw = JSON.parse(result.text);
  } catch {
    return { ok: false, code: 'INVALID_REPLY', message: 'The character reply was not valid JSON.' };
  }
  const turn = raw && typeof raw === 'object' ? (raw as { reply?: unknown; proposal?: unknown }) : {};
  const admitted = admitCharacterTurn(world, { reply: turn.reply, ...(turn.proposal !== undefined ? { proposal: turn.proposal } : {}) });
  if (!admitted.ok) return { ok: false, code: 'INVALID_REPLY', message: 'The character reply did not pass validation, so nothing is shown.' };
  return { ok: true, reply: admitted.reply, translation: admitted.translation, memories, ...(result.model ? { model: result.model } : {}) };
}

function clip(text: string, max: number): string {
  if (text.length <= max) return text;
  let out = '';
  for (const ch of text) {
    if (out.length + ch.length > max - 1) break;
    out += ch;
  }
  return `${out}…`;
}
