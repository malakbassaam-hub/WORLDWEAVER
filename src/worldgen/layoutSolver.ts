/**
 * Deterministic Layout Solver (V1, Phase 3). Reuses the existing heightfield,
 * footprints and composition format; adds only the missing orchestration:
 * ground each asset on the terrain, avoid collisions/water/steep slopes/bounds,
 * and produce natural seeded spacing (Mitchell best-candidate sampling).
 *
 * Gemini/AI never computes final placement or terrain height — this does.
 */
import { sampleHeightfield, type Heightfield } from './adapter';
import type { SceneComposition, CompositionItem } from './sceneComposition';
import type { Vec3, WorldBlueprint } from './types';

export interface SolverAsset {
  readonly id: string;
  /** [width, depth] footprint in metres. */
  readonly footprint: readonly [number, number];
}

export interface Placement {
  readonly asset: string;
  readonly position: Vec3;
  readonly rotation: number;
  readonly scale: number;
}

export interface SolveOptions {
  readonly seed: number;
  readonly count: number;
  /** Keep-out margin around each footprint (m). Default 1. */
  readonly margin?: number;
  readonly avoidWater?: boolean;
  /** Max ground slope (rise/run) to accept. Default 0.5. */
  readonly maxSlope?: number;
  readonly scale?: number;
}

function mulberry(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Bilinear height sample from a heightfield. */
export function sampleHeight(hf: Heightfield, x: number, z: number): number {
  const n = hf.resolution;
  const fx = ((x + hf.extent) / (2 * hf.extent)) * (n - 1);
  const fz = ((z + hf.extent) / (2 * hf.extent)) * (n - 1);
  const x0 = Math.max(0, Math.min(n - 1, Math.floor(fx)));
  const z0 = Math.max(0, Math.min(n - 1, Math.floor(fz)));
  const x1 = Math.min(n - 1, x0 + 1);
  const z1 = Math.min(n - 1, z0 + 1);
  const tx = fx - x0;
      const tz = fz - z0;
  const h = (xi: number, zi: number) => hf.heights[zi * n + xi]!;
  const a = h(x0, z0) * (1 - tx) + h(x1, z0) * tx;
  const b = h(x0, z1) * (1 - tx) + h(x1, z1) * tx;
  return a * (1 - tz) + b * tz;
}

function slope(hf: Heightfield, x: number, z: number, d = 1): number {
  const hx = sampleHeight(hf, x + d, z) - sampleHeight(hf, x - d, z);
  const hz = sampleHeight(hf, x, z + d) - sampleHeight(hf, x, z - d);
  return Math.hypot(hx, hz) / (2 * d);
}

/** Deterministic best-candidate layout; returns grounded, non-overlapping placements. */
export function solveLayout(bp: WorldBlueprint, assets: readonly SolverAsset[], options: SolveOptions): Placement[] {
  const hf = sampleHeightfield(bp, 129);
  const rng = mulberry(options.seed);
  const margin = options.margin ?? 1;
  const maxSlope = options.maxSlope ?? 0.5;
  const scale = options.scale ?? 1;
  const E = hf.extent * 0.9;
  const out: Placement[] = [];
  const want = Math.min(options.count, 64);
  const tries = 24;
  for (let i = 0; i < want; i++) {
    const asset = assets[i % assets.length]!;
    let best: Placement | null = null;
    let bestScore = -Infinity;
    for (let t = 0; t < tries; t++) {
      const x = (rng() * 2 - 1) * E;
      const z = (rng() * 2 - 1) * E;
      const y = sampleHeight(hf, x, z);
      if (options.avoidWater !== false && y < hf.seaLevel) continue;
      if (slope(hf, x, z) > maxSlope) continue;
      const p: Placement = { asset: asset.id, position: [x, y, z], rotation: rng() * Math.PI * 2, scale };
      const rp = 0.5 * Math.hypot(asset.footprint[0], asset.footprint[1]) * scale;
      let minDist = Infinity;
      for (const q of out) {
        const qa = assets.find((a) => a.id === q.asset);
        const rq = qa ? 0.5 * Math.hypot(qa.footprint[0], qa.footprint[1]) * q.scale : 1;
        minDist = Math.min(minDist, Math.hypot(p.position[0] - q.position[0], p.position[2] - q.position[2]) - (rp + rq));
      }
      if (minDist < margin) continue;
      const score = minDist;
      if (score > bestScore) {
        bestScore = score;
        best = p;
      }
    }
    if (best) out.push(best);
  }
  return out;
}

/** Catalog assets selected for a prompt's environment (asset-first, no AI placement). */
export function environmentAssetsForPrompt(prompt: string): SolverAsset[] {
  // Professional CC0 Poly Haven assets (measured footprints).
  const a: SolverAsset[] = [
    { id: 'boulder_01', footprint: [1.5, 1.5] },
    { id: 'coast_rocks_01', footprint: [2.2, 2.2] },
  ];
  if (/forest|tree|wood|grove|pine/i.test(prompt)) {
    a.push({ id: 'fir_tree_01', footprint: [4.5, 4.5] }, { id: 'pine_tree_01', footprint: [4, 4] }, { id: 'shrub_02', footprint: [1.8, 1.8] });
  }
  if (/coast|cove|bay|harbor|harbour|village|shore|street|path/i.test(prompt)) {
    a.push({ id: 'cove', footprint: [9, 9] }, { id: 'painted_wooden_bench', footprint: [1.6, 0.6] }, { id: 'street_lamp_01', footprint: [0.4, 0.4] }, { id: 'planter_box_01', footprint: [1.2, 0.6] });
  }
  return a;
}

/** Solves an asset-first environment composition for a prompt (grounded, separated). */
export function solveEnvironment(bp: WorldBlueprint, prompt: string, seed = 1, yOffset = 0): SceneComposition {
  const comp = placementsToComposition('Environment', solveLayout(bp, environmentAssetsForPrompt(prompt), { seed, count: 10 }));
  return yOffset ? { ...comp, items: comp.items.map((it) => ({ ...it, position: [it.position[0], it.position[1] + yOffset, it.position[2]] })) } : comp;
}

/** Turns solved placements into a validated SceneComposition (asset ids + transforms). */
export function placementsToComposition(name: string, placements: readonly Placement[]): SceneComposition {
  const items: CompositionItem[] = placements.map((p) => ({
    asset: p.asset,
    position: [Math.round(p.position[0] * 1000) / 1000, Math.round(p.position[1] * 1000) / 1000, Math.round(p.position[2] * 1000) / 1000],
    rotation: [0, Math.round(p.rotation * 1000) / 1000, 0],
    scale: [p.scale, p.scale, p.scale],
  }));
  return { name, items };
}