/**
 * Portability of generated worlds: Save and Export carry the blueprint
 * (terrain, water, paths) in the same file, verified by its own checksum, so
 * the world is complete after Import on another device.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { worldFingerprint } from '../core/fingerprint';
import { WorldStore } from '../core/store';
import type { World } from '../core/types';
import { buildCrystalKingdom } from '../worlds/crystalKingdom';
import { serializeBlueprint } from '../worldgen/serialize';
import { buildGeneratedWorld } from '../worldgen/session';
import { buildShowcase } from '../worldgen/showcase';
import type { WorldBlueprint } from '../worldgen/types';
import { createPersistence, type RestoreInfo } from './controller';
import { LocalSaveSlots, type StorageLike } from './localSave';
import { SAVE_LIMITS, parseSaveFile, serializeWorld } from './saveFile';

class Memory implements StorageLike {
  readonly map = new Map<string, string>();
  getItem(k: string) {
    return this.map.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.map.set(k, v);
  }
  removeItem(k: string) {
    this.map.delete(k);
  }
}

let bp: WorldBlueprint;
let world: World;
beforeAll(() => {
  const s = buildShowcase();
  if (!s.ok) throw new Error(s.message);
  bp = s.blueprint;
  const w = buildGeneratedWorld(bp, -17);
  if (!w.ok) throw new Error(w.reason);
  world = w.world;
});

const textOf = (w: World, blueprint: WorldBlueprint | null) => {
  const r = serializeWorld(w, { savedAt: '2026-11-23T12:00:00.000Z', blueprint });
  if (!r.ok) throw new Error(r.message);
  return r.text;
};

describe('save file with terrain', () => {
  it('round-trips the world and its blueprint exactly, within the size limit', () => {
    const text = textOf(world, bp);
    expect(text.length).toBeLessThan(SAVE_LIMITS.maxBytes);
    const r = parseSaveFile(text);
    expect(r.ok, r.ok ? '' : r.message).toBe(true);
    if (!r.ok) return;
    expect(worldFingerprint(r.world)).toBe(worldFingerprint(world));
    expect(r.blueprint).not.toBeNull();
    const a = serializeBlueprint(r.blueprint!);
    const b = serializeBlueprint(bp);
    expect(a.ok && b.ok && a.text === b.text).toBe(true);
  });

  it('files without terrain still load, with blueprint null', () => {
    const r = parseSaveFile(textOf(buildCrystalKingdom(), null));
    expect(r.ok && r.blueprint).toBeNull();
  });

  it('refuses tampered terrain as damaged, not partially', () => {
    const data = JSON.parse(textOf(world, bp)) as { worldgen: { blueprint: { terrain: { seaLevel: number } } } };
    data.worldgen.blueprint.terrain.seaLevel += 1;
    expect(parseSaveFile(JSON.stringify(data))).toMatchObject({ ok: false, code: 'CHECKSUM' });
  });

  it('refuses malformed terrain sections', () => {
    const data = JSON.parse(textOf(world, bp)) as { worldgen: Record<string, unknown> };
    data.worldgen.extra = 1;
    expect(parseSaveFile(JSON.stringify(data))).toMatchObject({ ok: false, code: 'INVALID' });
    const noBp = JSON.parse(textOf(world, bp)) as { worldgen: Record<string, unknown> };
    noBp.worldgen.blueprint = { schema: 'nope' };
    expect(parseSaveFile(JSON.stringify(noBp))).toMatchObject({ ok: false, code: 'INVALID' });
  });

  it('never attaches terrain that belongs to another world', () => {
    expect(serializeWorld(buildCrystalKingdom(), { blueprint: bp })).toMatchObject({ ok: false, code: 'INVALID_WORLD' });
  });
});

describe('persistence controller with terrain', () => {
  const setup = () => {
    const store = new WorldStore(world);
    const slots = new LocalSaveSlots(new Memory());
    const replaced: { world: World; info: RestoreInfo }[] = [];
    const p = createPersistence({ store, slots, replaceWorld: (w, info) => replaced.push({ world: w, info }), blueprintFor: (w) => (w.id === bp.identity.id ? bp : null) });
    return { p, replaced };
  };

  it('Export then Import on another device restores the terrain', () => {
    const { p } = setup();
    const file = p.exportFile();
    expect(file.ok).toBe(true);
    if (!file.ok) return;
    // "Another device": a fresh store, empty storage, no blueprintFor.
    const replaced: { world: World; info: RestoreInfo }[] = [];
    const other = createPersistence({ store: new WorldStore(buildCrystalKingdom()), slots: new LocalSaveSlots(new Memory()), replaceWorld: (w, info) => replaced.push({ world: w, info }) });
    const check = other.checkImport(file.file.text);
    expect(check.ok && check.summary.terrain).toBe(true);
    expect(other.applyImport(check).ok).toBe(true);
    expect(replaced[0]!.world.id).toBe(bp.identity.id);
    expect(replaced[0]!.info.blueprint?.identity.id).toBe(bp.identity.id);
  });

  it('Save then Restore brings the terrain back from the same file', () => {
    const { p, replaced } = setup();
    expect(p.save().ok).toBe(true);
    expect(p.restoreLocal().ok).toBe(true);
    expect(replaced[0]!.info.blueprint?.identity.id).toBe(bp.identity.id);
  });
});
