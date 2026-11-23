/**
 * Director "add" placements on terrain (generated worlds): with a ground
 * function, ring placements stand on dry ground and "sky" floats above it.
 * Without one (Crystal Kingdom) the output is unchanged.
 */
import { describe, expect, it } from 'vitest';
import { createEmptyWorld } from '../core/reducer';
import { buildCrystalKingdom } from '../worlds/crystalKingdom';
import type { WorldProposal } from './schema';
import { translateProposal } from './translate';

const proposal = (placement: 'center' | 'inner-ring' | 'outer-ring' | 'sky', count = 3): WorldProposal => ({
  summary: 'test',
  operations: [{ op: 'add', archetype: 'lightOrb', name: 'Lantern', placement, count }],
});

const world = () => createEmptyWorld({ id: 'wg-composition-first-0000abcd', name: 'W', biome: 'temperate', seed: 7 });
const positions = (t: ReturnType<typeof translateProposal>) => t.events.flatMap((e) => (e.type === 'entity/added' ? [e.entity.components.transform.position] : []));

describe('translateProposal with ground', () => {
  it('puts ring placements on the ground', () => {
    const ground = (x: number, z: number) => -10 + x * 0.1 + z * 0.05;
    for (const placement of ['center', 'inner-ring', 'outer-ring'] as const) {
      const t = translateProposal(world(), proposal(placement), { ground });
      expect(t.applicable).toBe(true);
      for (const [x, y, z] of positions(t)) expect(y).toBeCloseTo(ground(x, z), 2);
    }
  });

  it('floats "sky" 14 to 26 above the ground', () => {
    const ground = () => -12;
    for (const [, y] of positions(translateProposal(world(), proposal('sky'), { ground }))) {
      expect(y).toBeGreaterThanOrEqual(-12 + 14);
      expect(y).toBeLessThanOrEqual(-12 + 26);
    }
  });

  it('moves around the ring to avoid water', () => {
    // Water everywhere with x > 0.
    const ground = (x: number) => (x > 0 ? null : -5);
    for (const [x, y] of positions(translateProposal(world(), proposal('outer-ring', 6), { ground }))) {
      expect(x).toBeLessThanOrEqual(0.001);
      expect(y).toBe(-5);
    }
  });

  it('is deterministic, and leaves the Crystal Kingdom unchanged without a ground function', () => {
    const ground = () => 3;
    expect(translateProposal(world(), proposal('inner-ring'), { ground }).events).toEqual(translateProposal(world(), proposal('inner-ring'), { ground }).events);
    const ck = buildCrystalKingdom();
    expect(translateProposal(ck, proposal('inner-ring')).events).toEqual(translateProposal(ck, proposal('inner-ring'), {}).events);
  });
});
