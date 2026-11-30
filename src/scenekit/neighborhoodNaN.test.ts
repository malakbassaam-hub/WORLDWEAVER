import { describe, expect, it } from 'vitest';
import { layoutNeighborhood } from './layoutNeighborhood';
import { planFromKeywords } from './plan';

describe('neighborhood NaN guard (priority 7)', () => {
  it('never drops essential requested buildings to a non-finite position', () => {
    const plan = planFromKeywords('a realistic modern residential neighborhood with two-story houses, paved roads, gardens, trees and a community park');
    const layout = layoutNeighborhood(plan, 0x1234abcd);
    // The guard must not fire for a normal plan (no essential object removed).
    expect(layout.warnings.some((w) => w.includes('non-finite'))).toBe(false);
    // Every requested building asset was actually placed.
    for (const b of plan.buildings) {
      expect(layout.stats.placed[b.assetId] ?? 0).toBeGreaterThan(0);
    }
    // All placed positions are finite.
    for (const it of layout.items) {
      expect(Number.isFinite(it.x) && Number.isFinite(it.z) && Number.isFinite(it.y)).toBe(true);
    }
  });
});