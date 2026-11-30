/**
 * WorldGen -> studio integration (no browser): the World a build produces is a
 * normal core World that the reducer, store (undo/redo), replay and the real
 * save-file format accept, and its terrain is found again after a reload.
 * Browser proof that it renders is in tests/e2e/worldgen.spec.ts.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { worldFingerprint } from '../core/fingerprint';
import { replay } from '../core/replay';
import { createEmptyWorld } from '../core/reducer';
import { WorldStore } from '../core/store';
import type { EntityId } from '../core/types';
import type { StorageLike } from '../persistence/localSave';
import { parseSaveFile, serializeWorld } from '../persistence/saveFile';
import { BLUEPRINT_INDEX_KEY, BLUEPRINT_KEY_PREFIX, BlueprintStore, MAX_STORED_BLUEPRINTS, isGeneratedWorldId } from './blueprintStore';
import { generateWorldDeterministic } from './generate';
import { buildSceneEnvironment } from './sceneEnvironment';
import { serializeBlueprint } from './serialize';
import { buildGeneratedWorld, resolveGeneratedSession, worldgenYOffset } from './session';
import { heightAt } from './terrain';
import type { WorldBlueprint } from './types';

const SEA = -17;

class MemoryStorage implements StorageLike {
  readonly map = new Map<string, string>();
  failWrites: Error | null = null;
  getItem(k: string) {
    return this.map.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    if (this.failWrites) throw this.failWrites;
    this.map.set(k, v);
  }
  removeItem(k: string) {
    this.map.delete(k);
  }
}

function blueprint(prompt: string, seed = 7): WorldBlueprint {
  const r = generateWorldDeterministic({ prompt, seed });
  if (!r.ok) throw new Error(r.message);
  const c = r.candidates.find((x) => x.strategy === r.comparison.preferred);
  if (!c || !c.report.valid) throw new Error('no valid preferred candidate');
  return c.blueprint;
}

let en: WorldBlueprint;
let ar: WorldBlueprint;
beforeAll(() => {
  en = blueprint('A misty coastal village with a lighthouse on the cliffs, a river with a waterfall and a stone bridge');
  ar = blueprint('قلعة قديمة على جبل مع غابة ونهر وقرية');
});

describe('buildGeneratedWorld', () => {
  it('creates a core World with the blueprint identity and semantic archetypes', () => {
    const r = buildGeneratedWorld(en, SEA);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.world.id).toBe(en.identity.id);
    expect(isGeneratedWorldId(r.world.id)).toBe(true);
    expect(r.world.order).toHaveLength(en.structures.length + en.bridges.length + en.vegetation.length + en.characters.length);
    for (const id of r.world.order) expect(r.world.entities[id]?.components.visual?.archetype).toMatch(/^wg\./);
  });

  it('lifts every object by the same offset as the terrain layer, onto the ground', () => {
    const r = buildGeneratedWorld(en, SEA);
    if (!r.ok) throw new Error(r.reason);
    const dy = worldgenYOffset(en, SEA);
    expect(dy).toBe(SEA - en.terrain.seaLevel);
    for (const s of en.structures) {
      const e = r.world.entities[s.id];
      const [x, y, z] = e!.components.transform.position;
      expect(y).toBeCloseTo(heightAt(en.terrain, x, z) + dy, 0);
    }
  });

  it('orients bridges in three.js convention and records their span', () => {
    const r = buildGeneratedWorld(en, SEA);
    if (!r.ok) throw new Error(r.reason);
    const b = en.bridges[0]!;
    const e = r.world.entities[b.id]!;
    expect(e.components.transform.rotation[1]).toBeCloseTo(-b.transform.rotation[1], 6);
    expect(e.tags).toContain(`wg-dims:${Math.round(b.length * 100) / 100},${Math.round(b.width * 100) / 100}`);
  });

  it('round-trips through the real save-file format with id and objects intact', () => {
    for (const bp of [en, ar]) {
      const r = buildGeneratedWorld(bp, SEA);
      if (!r.ok) throw new Error(r.reason);
      const saved = serializeWorld(r.world);
      expect(saved.ok, saved.ok ? '' : saved.message).toBe(true);
      if (!saved.ok) continue;
      const loaded = parseSaveFile(saved.text);
      expect(loaded.ok, loaded.ok ? '' : loaded.message).toBe(true);
      if (!loaded.ok) continue;
      expect(loaded.world.id).toBe(bp.identity.id);
      expect(worldFingerprint(loaded.world)).toBe(worldFingerprint(r.world));
    }
  });

  it('supports editing, undo and redo in the studio store, and replays exactly', () => {
    const r = buildGeneratedWorld(en, SEA);
    if (!r.ok) throw new Error(r.reason);
    const store = new WorldStore(r.world);
    const id = en.structures[0]!.id as EntityId;
    const before = worldFingerprint(store.getState());
    expect(store.dispatch({ type: 'entity/renamed', id, name: 'Keeper House', source: 'user' }).ok).toBe(true);
    expect(store.dispatch({ type: 'entity/visualChanged', id, patch: { color: '#123456' }, source: 'user' }).ok).toBe(true);
    const edited = worldFingerprint(store.getState());
    expect(store.undo()).toBe(true);
    expect(store.undo()).toBe(true);
    expect(worldFingerprint(store.getState())).toBe(before);
    expect(store.redo()).toBe(true);
    expect(store.redo()).toBe(true);
    expect(worldFingerprint(store.getState())).toBe(edited);
    const empty = createEmptyWorld({ id: r.world.id, name: r.world.name, biome: r.world.biome, seed: r.world.seed });
    expect(worldFingerprint(replay(empty, r.events).world)).toBe(worldFingerprint(r.world));
  });
});

describe('BlueprintStore', () => {
  it('saves and loads a blueprint by world id', () => {
    const s = new BlueprintStore(new MemoryStorage());
    expect(s.save(en).ok).toBe(true);
    const back = s.load(en.identity.id);
    expect(back.ok).toBe(true);
    if (back.ok) expect(serializeBlueprint(back.blueprint)).toEqual(serializeBlueprint(en));
    expect(s.list()).toEqual([en.identity.id]);
  });

  it(`keeps at most ${MAX_STORED_BLUEPRINTS} blueprints, evicting the oldest`, () => {
    const mem = new MemoryStorage();
    const s = new BlueprintStore(mem);
    const ids: string[] = [];
    for (let seed = 1; seed <= MAX_STORED_BLUEPRINTS + 2; seed++) {
      const bp = blueprint('a tower by a lake', seed);
      ids.push(bp.identity.id);
      expect(s.save(bp).ok).toBe(true);
    }
    const unique = [...new Set(ids)];
    expect(s.list()).toEqual(unique.reverse().slice(0, MAX_STORED_BLUEPRINTS));
    const stored = [...mem.map.keys()].filter((k) => k.startsWith(BLUEPRINT_KEY_PREFIX));
    expect(stored).toHaveLength(Math.min(MAX_STORED_BLUEPRINTS, ids.length));
  });

  it('reports missing, damaged, mismatched and unavailable storage without throwing', () => {
    const mem = new MemoryStorage();
    const s = new BlueprintStore(mem);
    expect(s.load(en.identity.id)).toMatchObject({ ok: false, reason: 'MISSING' });
    mem.setItem(BLUEPRINT_KEY_PREFIX + en.identity.id, '{"schema":');
    expect(s.load(en.identity.id)).toMatchObject({ ok: false, reason: 'INVALID' });
    const text = serializeBlueprint(ar);
    if (!text.ok) throw new Error(text.error);
    mem.setItem(BLUEPRINT_KEY_PREFIX + en.identity.id, text.text);
    expect(s.load(en.identity.id)).toMatchObject({ ok: false, reason: 'INVALID' });
    mem.setItem(BLUEPRINT_INDEX_KEY, 'not json');
    expect(s.list()).toEqual([]);
    expect(new BlueprintStore(null).load(en.identity.id)).toMatchObject({ ok: false, reason: 'UNAVAILABLE' });
    expect(new BlueprintStore(null).save(en).ok).toBe(false);
  });

  it('reports a full storage and leaves no half-written entry', () => {
    const mem = new MemoryStorage();
    const quota = new Error('Setting the value exceeded the quota.');
    quota.name = 'QuotaExceededError';
    mem.failWrites = quota;
    const r = new BlueprintStore(mem).save(en);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toMatch(/full/);
    expect(mem.map.size).toBe(0);
  });

  it('rejects ids that are not generated-world ids', () => {
    expect(isGeneratedWorldId('crystal-kingdom')).toBe(false);
    expect(isGeneratedWorldId('wg-constraint-first-0123abcd')).toBe(true);
    expect(isGeneratedWorldId('wg-x-0123abcd')).toBe(false);
  });
});

describe('resolveGeneratedSession', () => {
  it('uses a just-generated blueprint, finds a stored one after reload, and reports a missing one', () => {
    const r = buildGeneratedWorld(en, SEA);
    if (!r.ok) throw new Error(r.reason);
    const mem = new MemoryStorage();
    const store = new BlueprintStore(mem);
    expect(resolveGeneratedSession(r.world, en, store)).toEqual({ blueprint: en, notice: null });
    const missing = resolveGeneratedSession(r.world, null, store);
    expect(missing.blueprint).toBeNull();
    expect(missing.notice).toMatch(/not stored in this browser.*without terrain/);
    store.save(en);
    expect(resolveGeneratedSession(r.world, null, store).blueprint?.identity.id).toBe(en.identity.id);
  });

  it('leaves hand-built worlds alone', () => {
    const w = createEmptyWorld({ id: 'crystal-kingdom', name: 'CK', biome: 'arcane', seed: 1 });
    expect(resolveGeneratedSession(w, null, new BlueprintStore(new MemoryStorage()))).toEqual({ blueprint: null, notice: null });
  });

  it('ignores an explicit blueprint for a different world', () => {
    const r = buildGeneratedWorld(en, SEA);
    if (!r.ok) throw new Error(r.reason);
    expect(resolveGeneratedSession(r.world, ar, new BlueprintStore(new MemoryStorage())).blueprint).toBeNull();
  });
});

describe('buildSceneEnvironment', () => {
  it('carries terrain, water, paths and an offset opening shot', () => {
    const env = buildSceneEnvironment(en, { yOffset: SEA, resolution: 33 });
    expect(env.blueprintId).toBe(en.identity.id);
    expect(env.heights).toHaveLength(33 * 33);
    expect(env.lakes).toHaveLength(en.water.lakes.length);
    expect(env.rivers).toHaveLength(en.water.rivers.length);
    expect(env.paths).toHaveLength(en.paths.length);
    expect(env.waterfalls).toHaveLength(en.water.waterfalls.length);
    for (const f of env.waterfalls) expect(f.top[1]).toBeGreaterThan(f.bottom[1]);
    // Opening shot frames the hero landmark closely (or the establishing key when no hero).
    expect(Number.isFinite(env.home.position[0]) && Number.isFinite(env.home.position[1]) && Number.isFinite(env.home.position[2])).toBe(true);
    expect(Number.isFinite(env.home.target[0])).toBe(true);
    expect(() => buildSceneEnvironment(en, { yOffset: Number.NaN })).toThrow(RangeError);
  });
});
