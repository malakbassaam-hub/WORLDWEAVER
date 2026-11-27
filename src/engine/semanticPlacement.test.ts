/**
 * Semantic placement sanity checks (Priority 6, 2026-11-26): the coordinator and validator both
 * report success (zero rejections, zero errors) for every acceptance scenario, but neither checks
 * whether a placement that technically fits also makes sense — two floor-level items stacked on the
 * same spot, a chair placed far from the table it was anchored "beside", or two unrelated items
 * separated by an implausibly small gap the request never asked for. This file is a diagnostic over
 * the real output of every acceptance scenario, reusing the EXACT fixtures from acceptance.test.ts
 * (not a second hand-copied set): it exists to answer the question "does zero-rejections conceal
 * bad semantic placement?" with actual evidence, not to assume the generalized solver's success is
 * also good placement.
 *
 * Investigation note (2026-11-26): an earlier version of this file hand-duplicated a trimmed-down
 * copy of the family-home plan (fewer rooms) to keep the file self-contained. That duplicate
 * surfaced what looked like a real bug — only 3 of 4 dining chairs placed, the 4th rejected with
 * "overlaps dining chair" — which disappeared when run against the REAL, full family-home fixture
 * (more rooms: 3 bedrooms, 2 bathrooms) at the same seed. The deterministic RNG sequence is seeded
 * from the whole spec, so a smaller duplicate plan is not an equivalent test input even with the
 * same seed number. Lesson applied here: import the real fixtures directly instead of a copy, so
 * this file's findings are evidence about the shipped scenarios, not about an approximation of them.
 */
import { describe, expect, it } from 'vitest';
import { ACCEPTANCE_PLANS, buildAcceptancePlan } from './acceptance.test';
import type { PlacedRecord } from './spec';

const centerOf = (p: PlacedRecord): [number, number] => [(p.box[0] + p.box[2]) / 2, (p.box[1] + p.box[3]) / 2];
const dist = (a: [number, number], b: [number, number]) => Math.hypot(a[0] - b[0], a[1] - b[1]);
/**
 * Floor-level only: excludes ceiling fixtures (lamps) and near-zero-height floor items (rugs,
 * mats). A 2D (x, z) centre-distance check alone gives a false positive for a ceiling lamp centred
 * in a room that also happens to hold a floor item near the room's centre — they are 2+ m apart in
 * Y, which an XZ-only distance cannot see. "Stacked" should only ever compare items at comparable
 * elevations.
 */
const isFloorLevel = (p: PlacedRecord) => p.asset.placement !== 'ceiling' && p.asset.height >= 0.05;

// Built once per plan (not once per `it`): the museum scenario alone takes over a second to build,
// and rebuilding all 9 scenarios for every assertion was measurably heavier than the rest of the
// suite combined, worsening exactly the full-suite worker-contention issue this sprint already
// fixed once (see vite.config.ts's maxWorkers cap). A deterministic pure function over a fixed
// input is safe to memoize across assertions.
const RESULTS = Object.fromEntries(Object.entries(ACCEPTANCE_PLANS).map(([name, plan]) => [name, buildAcceptancePlan(plan).result])) as Record<keyof typeof ACCEPTANCE_PLANS, ReturnType<typeof buildAcceptancePlan>['result']>;

describe('semantic placement sanity (diagnostic evidence over the real acceptance fixtures, not a new validator rule)', () => {
  for (const [name, result] of Object.entries(RESULTS)) {
    it(`${name}: no two floor-level items share the same centre (a "stacked" placement bug)`, () => {
      const floorItems = result.coord.placed.filter(isFloorLevel);
      const centers = floorItems.map(centerOf);
      for (let i = 0; i < centers.length; i++) {
        for (let j = i + 1; j < centers.length; j++) {
          const d = dist(centers[i]!, centers[j]!);
          expect(d, `${floorItems[i]!.item.name} and ${floorItems[j]!.item.name} are ${d.toFixed(3)} m apart (centre to centre)`).toBeGreaterThan(0.01);
        }
      }
    });

    it(`${name}: every item's footprint stays within the overall architecture bounds`, () => {
      const [bx0, bz0, bx1, bz1] = result.arch.bounds;
      for (const p of result.coord.placed) {
        expect(p.box[0]).toBeGreaterThanOrEqual(bx0 - 0.5);
        expect(p.box[1]).toBeGreaterThanOrEqual(bz0 - 0.5);
        expect(p.box[2]).toBeLessThanOrEqual(bx1 + 0.5);
        expect(p.box[3]).toBeLessThanOrEqual(bz1 + 0.5);
      }
    });
  }

  it('family home: every requested dining chair is placed and genuinely near the dining table, not just "somewhere in the room"', () => {
    const result = RESULTS.familyHome;
    const table = result.coord.placed.find((p) => p.asset.id === 'dining-table');
    const chairs = result.coord.placed.filter((p) => p.asset.id === 'dining-chair');
    expect(table).toBeDefined();
    expect(chairs.length).toBe(4);
    for (const chair of chairs) {
      const d = dist(centerOf(chair), centerOf(table!));
      // table footprint radius + chair footprint radius + the coordinator's own gap/gapBoost ladder
      // (0.03 to 0.03+0.9): a chair genuinely "beside" the table should be within about 2 m of its
      // centre for a normal dining table; anything further is a placement that technically avoided
      // a rejection by falling back to "somewhere in the room" rather than truly being beside it.
      expect(d, `${chair.item.name} is ${d.toFixed(2)} m from the dining table`).toBeLessThan(2.2);
    }
  });

  it('museum: sculptures and pedestals do not sit flush against the gallery bench (a visually awkward collision-adjacent placement)', () => {
    const result = RESULTS.museum;
    const benches = result.coord.placed.filter((p) => p.asset.id === 'museum-bench');
    const standalone = result.coord.placed.filter((p) => ['sculpture', 'pedestal', 'display-case'].includes(p.asset.id));
    for (const bench of benches) {
      for (const item of standalone) {
        if (bench.room !== item.room) continue;
        const d = dist(centerOf(bench), centerOf(item));
        // Not a hard rule (benches and exhibits in a real gallery can be close); flagged as a
        // concrete finding if it ever regresses to near-zero, which would mean two unrelated items
        // occupy almost the same spot even though the collision check calls that "not overlapping".
        expect(d, `${bench.item.name} and ${item.item.name} are ${d.toFixed(3)} m apart`).toBeGreaterThan(0.05);
      }
    }
  });

  it('research lab: the reference-corner zone items (bookshelf, chalkboard) are distinct positions from the lab benches, not interleaved on top of them', () => {
    const result = RESULTS.researchLab;
    const benches = result.coord.placed.filter((p) => p.asset.id === 'office-desk');
    const zoneItems = result.coord.placed.filter((p) => ['bookshelf', 'chalkboard'].includes(p.asset.id));
    expect(benches.length).toBeGreaterThan(0);
    expect(zoneItems.length).toBe(2);
    // Every pairwise distance should be positive (no stacking); this is intentionally a weak check
    // because the zone system allows a zone to widen into the whole room when its own quadrant has
    // no space (coordinator.ts), so a tight open-plan lab can legitimately interleave furniture.
    for (const z of zoneItems) for (const b of benches) expect(dist(centerOf(z), centerOf(b))).toBeGreaterThan(0.01);
  });
});
