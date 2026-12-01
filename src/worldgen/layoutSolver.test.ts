import { describe, expect, it } from 'vitest';
import { generateWorldDeterministic, preferredCandidate } from './generate';
import { placementsToComposition, solveLayout, type SolverAsset } from './layoutSolver';
import { compositionEvents, validateComposition } from './sceneComposition';
import { GLB_ASSETS } from '../render/glbAsset';

const ASSETS: readonly SolverAsset[] = [
  { id: 'boulder_01', footprint: [1.5, 1.5] },
  { id: 'tree_small_02', footprint: [5, 5] },
  { id: 'cove', footprint: [9, 9] },
];

function solve(prompt: string, seed: number) {
  const r = generateWorldDeterministic({ prompt });
  if (!r.ok) throw new Error(r.message);
  return solveLayout(preferredCandidate(r).blueprint, ASSETS, { seed, count: 8, margin: 1.5 });
}

const radius = (a: SolverAsset, s: number) => 0.5 * Math.hypot(a.footprint[0], a.footprint[1]) * s;

describe('deterministic layout solver (V1)', () => {
  it('grounds placements on the terrain and keeps them apart', () => {
    const p = solve('a rocky coast with boulders and trees', 1);
    expect(p.length).toBeGreaterThan(0);
    for (const it of p) expect(Number.isFinite(it.position[1])).toBe(true);
    for (let i = 0; i < p.length; i++) {
      for (let j = i + 1; j < p.length; j++) {
        const a = ASSETS.find((x) => x.id === p[i]!.asset)!;
        const b = ASSETS.find((x) => x.id === p[j]!.asset)!;
        const d = Math.hypot(p[i]!.position[0] - p[j]!.position[0], p[i]!.position[2] - p[j]!.position[2]);
        expect(d).toBeGreaterThanOrEqual(radius(a, p[i]!.scale) + radius(b, p[j]!.scale) - 1e-6);
      }
    }
  });

  it('produces meaningfully different layouts for different seeds', () => {
    expect(solve('a forest clearing', 1)).not.toEqual(solve('a forest clearing', 2));
  });

  it('converts to a validated composition of glb.asset entities', () => {
    const comp = placementsToComposition('Solved', solve('a coastal village edge', 3));
    expect(validateComposition(comp, Object.keys(GLB_ASSETS))).toEqual([]);
    expect(compositionEvents(comp)).toHaveLength(comp.items.length);
  });
});