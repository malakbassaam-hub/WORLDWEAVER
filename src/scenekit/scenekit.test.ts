import { describe, expect, it } from 'vitest';
import { applyEvents } from '../core/reducer';
import { deterministicGenerator } from '../worldgen/provider';
import { parseBlueprint, serializeBlueprint } from '../worldgen/serialize';
import { ASSET_BY_ID, SCENE_ASSETS } from './catalog';
import { buildScene, buildSceneWorld } from './build';
import { layoutNeighborhood } from './layoutNeighborhood';
import { layoutInterior } from './layoutInterior';
import { parseScenePlan, planFromKeywords, SCENE_RESPONSE_SCHEMA } from './plan';

const PROMPT_A = 'Create a realistic modern residential neighborhood with varied buildings, streets, trees, and public gardens.';
const PROMPT_B = 'Create a realistic contemporary home for a wheelchair user, with spacious corridors, accessible furniture, an open kitchen, and natural interior lighting.';
const PROMPT_C = 'Create a welcoming pediatric hospital environment with reception, examination rooms, and a children\'s play area.';
// 2026-11-29 (Master Engine Development Mission): regression for a real bug found by audit --
// looksLikeInterior() previously had no museum/gallery/exhibit words, so this prompt was
// misclassified as an exterior "neighborhood" plan and never reached planFromKeywords' interior
// branches at all.
const PROMPT_D = 'A generic art museum with sculpture displays and a lobby.';

const opts = (prompt: string) => ({ prompt, generator: deterministicGenerator(), studioSeaLevel: 0 });

describe('scene catalog', () => {
  it('has unique ids and archetypes, and every glb names a model', () => {
    expect(new Set(SCENE_ASSETS.map((a) => a.id)).size).toBe(SCENE_ASSETS.length);
    expect(new Set(SCENE_ASSETS.map((a) => a.archetype)).size).toBe(SCENE_ASSETS.length);
    for (const a of SCENE_ASSETS) {
      if (a.kind === 'glb') expect(a.models.length).toBeGreaterThan(0);
      expect(a.footprint[0]).toBeGreaterThan(0);
      expect(a.footprint[1]).toBeGreaterThan(0);
      expect(a.height).toBeGreaterThan(0);
    }
  });
});

describe('plan parsing (untrusted model output)', () => {
  it('drops unknown ids, wrong-environment ids and clamps counts, with warnings', () => {
    const r = parseScenePlan({
      title: 'x',
      summary: 's',
      kind: 'neighborhood',
      timeOfDay: 'day',
      weather: 'clear',
      accessible: false,
      buildings: [{ assetId: 'house-modern', count: 500 }, { assetId: 'spaceship', count: 2 }, { assetId: 'sofa', count: 1 }],
      streetItems: [{ assetId: 'tree-broadleaf', count: 3 }],
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.plan.buildings).toEqual([{ assetId: 'house-modern', count: 16 }]);
    expect(r.warnings.join(' ')).toMatch(/spaceship/);
    expect(r.warnings.join(' ')).toMatch(/does not belong/);
  });
  it('rejects non-objects and unknown kinds', () => {
    expect(parseScenePlan(null).ok).toBe(false);
    expect(parseScenePlan({ kind: 'moon' }).ok).toBe(false);
    expect(parseScenePlan({ kind: 'interior', title: 't', rooms: [] }).ok).toBe(false);
  });

  it('regression: an interior plan with "rooms" OMITTED ENTIRELY is rejected with the same clear reason as an empty "rooms" array (reported live, 2026-11-27: a feature/mood-heavy prompt — "elegant modern family home ... cohesive, welcoming, and visually refined" — with no explicit room-by-room request produced a Gemini response with no "rooms" key at all, which the response schema at the time permitted; surfaced to the user only as a generic "failed validation" error)', () => {
    const noRoomsKey = parseScenePlan({
      title: 'Modern family home',
      summary: 'An elegant modern family home.',
      kind: 'interior',
      timeOfDay: 'day',
      weather: 'clear',
      accessible: false,
      style: { building: 'home', glazing: 'large', lighting: 'warm', wallColor: 'cream', floor: 'oak' },
      // "rooms" is not present at all, not just empty.
    });
    expect(noRoomsKey.ok).toBe(false);
    if (noRoomsKey.ok) return;
    expect(noRoomsKey.errors.join(' ')).toMatch(/at least one valid room/);
  });

  it('SCENE_RESPONSE_SCHEMA requires "rooms" to be present for Gemini\'s own structured output, closing the gap that allowed the regression above: the schema alone previously permitted an interior plan response with no "rooms" key, which the system instruction asked for but nothing structurally enforced', () => {
    expect(SCENE_RESPONSE_SCHEMA.required).toContain('rooms');
  });
});

describe('neighborhood layout', () => {
  const plan = planFromKeywords(PROMPT_A);
  it('is deterministic and respects requested counts', () => {
    const a = layoutNeighborhood(plan, 7);
    const b = layoutNeighborhood(plan, 7);
    expect(a.items).toEqual(b.items);
    const houses = a.items.filter((p) => ASSET_BY_ID.get(p.assetId)?.placement === 'lot');
    expect(houses.length).toBe(plan.buildings.reduce((n, b2) => n + b2.count, 0));
    expect(new Set(houses.map((h) => h.assetId)).size).toBeGreaterThanOrEqual(4);
  });
  it('places no two buildings on top of each other and keeps them on lawn blocks', () => {
    const a = layoutNeighborhood(plan, 11);
    const bs = a.items.filter((p) => ASSET_BY_ID.get(p.assetId)?.placement === 'lot').map((p) => ({ p, f: ASSET_BY_ID.get(p.assetId)!.footprint }));
    for (let i = 0; i < bs.length; i++) for (let j = i + 1; j < bs.length; j++) {
      const A = bs[i]!;
      const B = bs[j]!;
      const overlapX = Math.abs(A.p.x - B.p.x) < (A.f[0] + B.f[0]) / 2;
      const overlapZ = Math.abs(A.p.z - B.p.z) < (A.f[1] + B.f[1]) / 2;
      expect(overlapX && overlapZ).toBe(false);
    }
  });
  it('fills the area: no empty block and trees stand on the ground layers', () => {
    const a = layoutNeighborhood(plan, 3);
    expect(a.items.filter((p) => p.assetId === 'tree-broadleaf').length).toBeGreaterThanOrEqual(30);
    expect(a.items.filter((p) => p.assetId === 'lawn').length).toBeGreaterThan(4);
    expect(a.items.length).toBeLessThan(420);
  });
});

describe('interior layout', () => {
  it('home: wide corridor, doors, windows, furniture inside rooms, nothing in door landings', () => {
    const plan = planFromKeywords(PROMPT_B);
    expect(plan.kind).toBe('interior');
    expect(plan.accessible).toBe(true);
    const lay = layoutInterior(plan, 5);
    const rooms = lay.items.filter((p) => p.assetId === 'room');
    expect(rooms.length).toBe(plan.rooms.length + 1);
    // a room that shares a wall-less seam with its neighbour (open plan) is reached through that neighbour
    for (const r of rooms.filter((q) => q.tags.some((t) => /^walls:[nsew]{4}$/.test(t)))) {
      expect(r.tags.some((t) => t.startsWith('open:') && t.includes(':door:'))).toBe(true);
    }
    expect(rooms.filter((q) => q.tags.some((t) => t.includes(':door:'))).length).toBeGreaterThanOrEqual(rooms.length - 1);
    const corridor = rooms.find((r) => r.name === 'Corridor')!;
    expect(corridor.dims![1]).toBeGreaterThanOrEqual(1.5);
    expect(lay.items.some((p) => p.assetId === 'wheelchair')).toBe(true);
    // every furniture piece lies inside the footprint of some room
    for (const p of lay.items.filter((q) => ASSET_BY_ID.get(q.assetId)?.category === 'furniture' || ASSET_BY_ID.get(q.assetId)?.category === 'appliance')) {
      const inside = rooms.some((r) => Math.abs(p.x - r.x) <= r.dims![0] / 2 + 0.01 && Math.abs(p.z - r.z) <= r.dims![1] / 2 + 0.01);
      expect(inside, `${p.name} at ${p.x},${p.z}`).toBe(true);
    }
  });
  it('clinic: reception, exam rooms and play area are present with furniture', () => {
    const plan = planFromKeywords(PROMPT_C);
    const lay = layoutInterior(plan, 9);
    const names = lay.items.filter((p) => p.assetId === 'room').map((r) => r.name);
    expect(names).toEqual(expect.arrayContaining(['Reception', "Children's play area", 'Examination room 1']));
    expect(lay.items.filter((p) => p.assetId === 'child-chair').length).toBeGreaterThan(0);
    expect(lay.items.filter((p) => p.assetId === 'exam-bed').length).toBe(2);
  });
  it('museum (regression, 2026-11-29): an explicit museum/gallery prompt is recognized as an interior plan, not a neighborhood', () => {
    const plan = planFromKeywords(PROMPT_D);
    expect(plan.kind).toBe('interior');
    const names = plan.rooms.map((r) => r.label);
    expect(names).toEqual(expect.arrayContaining(['Entrance lobby', 'Main gallery']));
    const galleryItems = plan.rooms.find((r) => r.label === 'Main gallery')?.items.map((i) => i.assetId) ?? [];
    expect(galleryItems).toEqual(expect.arrayContaining(['pedestal', 'display-case', 'sculpture', 'artwork']));
  });
});

describe('build: world, blueprint and persistence', () => {
  for (const [label, prompt] of [['A', PROMPT_A], ['B', PROMPT_B], ['C', PROMPT_C], ['D', PROMPT_D]] as const) {
    it(`prompt ${label}: builds a valid world through the reducer, deterministically`, () => {
      const r1 = buildSceneWorld(planFromKeywords(prompt), opts(prompt));
      const r2 = buildSceneWorld(planFromKeywords(prompt), opts(prompt));
      expect(r1.ok).toBe(true);
      if (!r1.ok || !r2.ok) return;
      expect(r1.world).toEqual(r2.world);
      expect(r1.world.order.length).toBeGreaterThan(20);
      expect(r1.world.order.length).toBeLessThanOrEqual(400);
      for (const id of r1.world.order) {
        const e = r1.world.entities[id]!;
        expect(e.tags.length).toBeLessThanOrEqual(16);
        expect(e.components.visual?.archetype).toMatch(/^(asset|arch)\./);
      }
    // Museum (prompt D) is the heaviest acceptance scenario (most rooms, most placed items).
    // It consistently completes well under 1s in isolation, but under full-suite 89-worker
    // parallel contention it has intermittently exceeded vitest's default 5000ms test timeout
    // (observed, not a logic failure -- passes 3/3 in isolation each time). Same pattern as the
    // acceptance.test.ts art-museum case; raised explicitly rather than suppressed.
    }, label === 'D' ? 20_000 : 5_000);
    it(`prompt ${label}: the blueprint survives serialize/parse and carries no structures`, () => {
      const plan = planFromKeywords(prompt);
      const built = buildScene(plan, opts(prompt));
      const text = serializeBlueprint(built.blueprint);
      expect(text.ok).toBe(true);
      if (!text.ok) return;
      const back = parseBlueprint(text.text);
      expect(back.ok, back.ok ? '' : back.errors.join('; ')).toBe(true);
      expect(built.blueprint.structures).toHaveLength(0);
      expect(built.blueprint.identity.id).toMatch(/^wg-composition-first-[0-9a-f]{8}$/);
    }, label === 'D' ? 20_000 : 5_000);
  }
  it('events replay to the same world', () => {
    const plan = planFromKeywords(PROMPT_A);
    const built = buildScene(plan, opts(PROMPT_A));
    const a = applyEvents({ schemaVersion: 1, id: 'x', name: 'x', biome: 'temperate', seed: 1, seq: 0, entities: {}, order: [] }, built.events);
    expect(a.ok).toBe(true);
  });
});
