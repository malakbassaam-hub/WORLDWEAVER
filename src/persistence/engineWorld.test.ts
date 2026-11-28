/**
 * Save/Restore round-trip coverage for ENGINE-GENERATED worlds (homes, clinics, museums, labs
 * from the shared generation pipeline) — a real coverage gap closed this sprint. Every existing
 * persistence test in this directory uses the Crystal Kingdom showcase world; `serializeWorld`/
 * `parseSaveFile` operate on the generic `World` type (plain entities, components, string tags),
 * so this is expected to already work, but "expected to work" and "verified to work" are
 * different claims — this file makes the second one for the specific shape an engine world
 * actually has: room slabs (`arch.slab`, `wg-dims:` tags), walls (`arch.pwall`, `o:kind:at:...`
 * opening tags), furniture, and a HumanLens-style repair (a `glow`/`visualChanged` edit) applied
 * on top, round-tripped through the exact same `serializeWorld`/`parseSaveFile` functions the
 * Crystal Kingdom tests already use.
 */
import { describe, expect, it } from 'vitest';
import { ACCEPTANCE_PLANS } from '../engine/acceptance.test';
import { isArchitecture, isMarker, isSlab, isWall, roomsOf } from '../engine/worldQuery';
import { WorldStore } from '../core/store';
import { parseSaveFile, sameWorld, serializeWorld, worldChecksum } from './saveFile';
import { specFromPlan } from '../engine/fromPlan';
import { engineScene } from '../engine/session';

function realEngineWorld(planKey: keyof typeof ACCEPTANCE_PLANS) {
  const { spec } = specFromPlan(ACCEPTANCE_PLANS[planKey], 42);
  const r = engineScene(spec, 0);
  if (!r.ok) throw new Error(r.reason);
  return r.scene.world;
}

describe('engine world round trip through serializeWorld/parseSaveFile', () => {
  it('a generated family home: every room, wall and piece of furniture survives a save/load round trip unchanged', () => {
    const world = realEngineWorld('familyHome');
    const saved = serializeWorld(world, { savedAt: '2026-11-29T00:00:00.000Z' });
    expect(saved.ok).toBe(true);
    if (!saved.ok) return;
    const loaded = parseSaveFile(saved.text);
    expect(loaded.ok).toBe(true);
    if (!loaded.ok) return;
    expect(sameWorld(loaded.world, world)).toBe(true);
    // Specifically the engine-architecture entities, not just "the world looks the same":
    const beforeRooms = roomsOf(world);
    const afterRooms = roomsOf(loaded.world);
    expect(afterRooms.length).toBe(beforeRooms.length);
    expect(afterRooms.length).toBeGreaterThan(0);
    const beforeSlabs = world.order.filter((id) => isSlab(world.entities[id]!)).length;
    const afterSlabs = loaded.world.order.filter((id) => isSlab(loaded.world.entities[id]!)).length;
    expect(afterSlabs).toBe(beforeSlabs);
    const beforeWalls = world.order.filter((id) => isWall(world.entities[id]!)).length;
    const afterWalls = loaded.world.order.filter((id) => isWall(loaded.world.entities[id]!)).length;
    expect(afterWalls).toBe(beforeWalls);
    const beforeMarkers = world.order.filter((id) => isMarker(world.entities[id]!)).length;
    const afterMarkers = loaded.world.order.filter((id) => isMarker(loaded.world.entities[id]!)).length;
    expect(afterMarkers).toBe(beforeMarkers);
    const beforeFurniture = world.order.filter((id) => !isArchitecture(world.entities[id]!) && !isMarker(world.entities[id]!)).length;
    const afterFurniture = loaded.world.order.filter((id) => !isArchitecture(loaded.world.entities[id]!) && !isMarker(loaded.world.entities[id]!)).length;
    expect(afterFurniture).toBe(beforeFurniture);
  });

  it('a generated museum and a generated research lab (this sprint\'s own new typology) also round-trip exactly', () => {
    for (const key of ['museum', 'researchLab'] as const) {
      const world = realEngineWorld(key);
      const saved = serializeWorld(world, { savedAt: '2026-11-29T00:00:00.000Z' });
      expect(saved.ok, key).toBe(true);
      if (!saved.ok) continue;
      const loaded = parseSaveFile(saved.text);
      expect(loaded.ok, key).toBe(true);
      if (!loaded.ok) continue;
      expect(sameWorld(loaded.world, world), key).toBe(true);
    }
  });

  it('a HumanLens-style repair (a visual edit via the real reducer, source "director") survives the round trip, including on a pinned entity left untouched', () => {
    const world = realEngineWorld('familyHome');
    const store = new WorldStore(world);
    const firstFurniture = world.order.find((id) => !isArchitecture(world.entities[id]!) && !isMarker(world.entities[id]!))!;
    store.dispatch({ type: 'entity/pinnedChanged', id: firstFurniture, pinned: true, source: 'user' });
    const secondFurniture = world.order.filter((id) => !isArchitecture(world.entities[id]!) && !isMarker(world.entities[id]!))[1]!;
    store.dispatch({ type: 'entity/visualChanged', id: secondFurniture, patch: { emissiveIntensity: 0.4 }, source: 'director' });
    const edited = store.getState();

    const saved = serializeWorld(edited, { savedAt: '2026-11-29T00:00:00.000Z' });
    expect(saved.ok).toBe(true);
    if (!saved.ok) return;
    const loaded = parseSaveFile(saved.text);
    expect(loaded.ok).toBe(true);
    if (!loaded.ok) return;

    expect(loaded.world.entities[firstFurniture]!.pinned).toBe(true);
    expect(loaded.world.entities[secondFurniture]!.components.visual?.emissiveIntensity).toBe(0.4);
    expect(sameWorld(loaded.world, edited)).toBe(true);
  });

  it('the checksum genuinely detects tampering on an engine world (not just a showcase one)', () => {
    const world = realEngineWorld('familyHome');
    const saved = serializeWorld(world, { savedAt: '2026-11-29T00:00:00.000Z' });
    expect(saved.ok).toBe(true);
    if (!saved.ok) return;
    const env = JSON.parse(saved.text) as { checksum: string; world: unknown };
    const correct = env.checksum;
    env.checksum = worldChecksum({ ...world, name: `${world.name} (tampered)` });
    expect(env.checksum).not.toBe(correct);
    const result = parseSaveFile(JSON.stringify(env));
    expect(result.ok).toBe(false);
  });
});
