/** Shared pieces of the scene layout engines (pure, deterministic). */
import { ASSET_BY_ID } from './catalog';
import type { Rng } from '../core/random';

export interface Placed {
  readonly assetId: string;
  readonly x: number;
  readonly z: number;
  /** Height of the object's base above the scene floor, metres. */
  readonly y: number;
  /** Rotation about +y, radians. Local +z is the object's front. */
  readonly yaw: number;
  /** Uniform scale relative to the catalog height (1 = catalog size). */
  readonly scale: number;
  readonly name: string;
  /** Layout group: "street", "garden:<name>", "room:<label>", "margin" ... */
  readonly group: string;
  /** Surface or room size [width, depth] in metres. */
  readonly dims?: readonly [number, number];
  /** Extra tags the renderer reads (openings, colours). */
  readonly tags: readonly string[];
  /** Facade or material tint, `#rrggbb`. */
  readonly color?: string;
}

export interface SceneLayout {
  readonly items: readonly Placed[];
  /** Half-size of the built area in metres (square, centred on the origin). */
  readonly extent: number;
  readonly warnings: readonly string[];
  /** Where the opening camera should look (x, z). */
  readonly focus: readonly [number, number];
  /** Eye-level start for walking: stand at (x, z) and face (lookX, lookZ). */
  readonly walk: { readonly x: number; readonly z: number; readonly lookX: number; readonly lookZ: number };
  /** Counts of items by plan asset id, for honest reporting. */
  readonly stats: { readonly requested: Readonly<Record<string, number>>; readonly placed: Readonly<Record<string, number>> };
}

const r2 = (n: number) => Math.round(n * 100) / 100;
export const round2 = r2;

/** Yaw so that the object's front (+z) points along (fx, fz). */
export const yawFacing = (fx: number, fz: number): number => r2(Math.atan2(fx, fz));

/**
 * Occupancy test: circles and axis-aligned rectangles. `free()` asks whether a
 * disc of radius r centred at (x, z) overlaps anything registered.
 */
export class Occupancy {
  private readonly circles: { x: number; z: number; r: number }[] = [];
  private readonly rects: { x0: number; x1: number; z0: number; z1: number }[] = [];
  addCircle(x: number, z: number, r: number): void {
    this.circles.push({ x, z, r });
  }
  addRect(x0: number, x1: number, z0: number, z1: number): void {
    this.rects.push({ x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: Math.min(z0, z1), z1: Math.max(z0, z1) });
  }
  free(x: number, z: number, r: number): boolean {
    for (const c of this.circles) if ((c.x - x) ** 2 + (c.z - z) ** 2 < (c.r + r) ** 2) return false;
    for (const q of this.rects) {
      const dx = Math.max(q.x0 - x, 0, x - q.x1);
      const dz = Math.max(q.z0 - z, 0, z - q.z1);
      if (dx * dx + dz * dz < r * r) return false;
    }
    return true;
  }
}

export const FACADE_COLORS = ['#f2ede4', '#e8dcc6', '#d9d4c7', '#ece3d3', '#c9d3d6', '#e3c9b0', '#b9c7b2', '#dcd0bf', '#efe6da', '#cfc1ad'] as const;
export const BRICK_COLORS = ['#ffffff', '#f1d9cf', '#e6c3b3'] as const;

export function assetOf(id: string) {
  const a = ASSET_BY_ID.get(id);
  if (!a) throw new Error(`Unknown asset id: ${id}`);
  return a;
}

/** Variant scale around 1, never changes the footprint by more than `spread`. */
export const jitter = (rng: Rng, spread: number): number => r2(1 + (rng.next() * 2 - 1) * spread);

/** Fisher-Yates with the supplied rng. */
export function shuffled<T>(items: readonly T[], rng: Rng): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1));
    [a[i], a[j]] = [a[j] as T, a[i] as T];
  }
  return a;
}

/** Evenly spaced picks (stride sampling) so a subset stays spread over all candidates. */
export function spread<T>(candidates: readonly T[], count: number): T[] {
  if (count >= candidates.length) return [...candidates];
  if (count <= 0) return [];
  const out: T[] = [];
  for (let i = 0; i < count; i++) out.push(candidates[Math.floor(((i + 0.5) * candidates.length) / count)] as T);
  return out;
}
