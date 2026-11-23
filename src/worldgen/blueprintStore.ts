/**
 * Keeps the blueprints of generated worlds in browser storage, keyed by the
 * world id (`blueprintToWorld` gives the World the blueprint's identity.id).
 *
 * The core save file stores entities only. A saved generated world therefore
 * restores its objects from the save, and its terrain, water and paths from
 * here. A world loaded on a device that never generated it has no entry; the
 * caller must say so instead of silently showing an empty landscape.
 *
 * Every read goes through `parseBlueprint` (untrusted input) and an id check.
 * The store keeps at most `MAX_STORED_BLUEPRINTS` entries, newest first.
 */
import type { StorageLike } from '../persistence/localSave';
import { parseBlueprint, serializeBlueprint } from './serialize';
import type { WorldBlueprint } from './types';

export const BLUEPRINT_KEY_PREFIX = 'worldweaver.worldgen.v1.blueprint.';
export const BLUEPRINT_INDEX_KEY = 'worldweaver.worldgen.v1.index';
export const MAX_STORED_BLUEPRINTS = 4;

export type StoreSaveResult = { readonly ok: true; readonly evicted: readonly string[] } | { readonly ok: false; readonly message: string };
export type StoreLoadResult =
  | { readonly ok: true; readonly blueprint: WorldBlueprint }
  | { readonly ok: false; readonly reason: 'UNAVAILABLE' | 'MISSING' | 'INVALID'; readonly message: string };

/** Worlds created by WorldGen carry the blueprint id, which always starts with "wg-". */
export function isGeneratedWorldId(id: string): boolean {
  return /^wg-(constraint-first|composition-first)-[0-9a-f]{8}$/.test(id);
}

export class BlueprintStore {
  constructor(private readonly storage: StorageLike | null) {}

  private index(): string[] {
    if (!this.storage) return [];
    try {
      const raw = this.storage.getItem(BLUEPRINT_INDEX_KEY);
      const parsed: unknown = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string' && isGeneratedWorldId(x)) : [];
    } catch {
      return [];
    }
  }

  save(bp: WorldBlueprint): StoreSaveResult {
    if (!this.storage) return { ok: false, message: 'Browser storage is unavailable, so this terrain will not survive a reload.' };
    const id = bp.identity.id;
    if (!isGeneratedWorldId(id)) return { ok: false, message: `Not a generated world id: ${id}` };
    const text = serializeBlueprint(bp);
    if (!text.ok) return { ok: false, message: text.error };
    const order = [id, ...this.index().filter((x) => x !== id)];
    const keep = order.slice(0, MAX_STORED_BLUEPRINTS);
    const evicted = order.slice(MAX_STORED_BLUEPRINTS);
    try {
      this.storage.setItem(BLUEPRINT_KEY_PREFIX + id, text.text);
      for (const old of evicted) this.storage.removeItem(BLUEPRINT_KEY_PREFIX + old);
      this.storage.setItem(BLUEPRINT_INDEX_KEY, JSON.stringify(keep));
    } catch (e) {
      // Do not leave a half-written entry behind.
      try {
        this.storage.removeItem(BLUEPRINT_KEY_PREFIX + id);
      } catch {
        /* ignore */
      }
      const quota = e instanceof Error && /quota/i.test(`${e.name} ${e.message}`);
      return { ok: false, message: quota ? 'Browser storage is full, so this terrain will not survive a reload.' : 'The terrain could not be stored in this browser.' };
    }
    return { ok: true, evicted };
  }

  load(worldId: string): StoreLoadResult {
    if (!this.storage) return { ok: false, reason: 'UNAVAILABLE', message: 'Browser storage is unavailable.' };
    if (!isGeneratedWorldId(worldId)) return { ok: false, reason: 'MISSING', message: 'Not a generated world.' };
    let text: string | null;
    try {
      text = this.storage.getItem(BLUEPRINT_KEY_PREFIX + worldId);
    } catch {
      return { ok: false, reason: 'UNAVAILABLE', message: 'Browser storage is unavailable.' };
    }
    if (text === null) return { ok: false, reason: 'MISSING', message: 'The terrain for this generated world is not stored in this browser.' };
    const parsed = parseBlueprint(text);
    if (!parsed.ok) return { ok: false, reason: 'INVALID', message: `The stored terrain is damaged: ${parsed.errors[0] ?? 'unknown problem'}` };
    if (parsed.blueprint.identity.id !== worldId) return { ok: false, reason: 'INVALID', message: 'The stored terrain belongs to a different world.' };
    return { ok: true, blueprint: parsed.blueprint };
  }

  /** Ids currently stored, newest first. */
  list(): string[] {
    return this.index();
  }
}
