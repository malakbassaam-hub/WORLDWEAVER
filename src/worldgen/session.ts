/**
 * Session glue between WorldGen and the studio (no DOM, no three.js).
 *
 * A generated world is an ordinary core World whose id is the blueprint id.
 * Its objects live in the World (and so in saves, undo and the ledger); its
 * terrain, water and paths live in the blueprint, kept by `BlueprintStore`.
 */
import type { World } from '../core/types';
import { blueprintToWorld, type AdaptResult } from './adapter';
import { universalWorld } from './universal';
import { isGeneratedWorldId, type BlueprintStore } from './blueprintStore';
import { distToPolyline } from './geometry';
import { heightAt, isWaterAt, riverXZ } from './terrain';
import type { WorldBlueprint } from './types';

export interface GeneratedSession {
  /** The blueprint whose environment should be shown, or null. */
  readonly blueprint: WorldBlueprint | null;
  /** Plain-English problem to show the user, or null. */
  readonly notice: string | null;
}

/**
 * Which blueprint belongs to the world a session starts with.
 * - an explicit blueprint (just generated) wins if its id matches the world;
 * - otherwise a generated world id is looked up in the store;
 * - a generated world without a stored blueprint is reported, never hidden.
 */
export function resolveGeneratedSession(world: World, explicit: WorldBlueprint | null, store: Pick<BlueprintStore, 'load'>): GeneratedSession {
  if (explicit && explicit.identity.id === world.id) return { blueprint: explicit, notice: null };
  if (!isGeneratedWorldId(world.id)) return { blueprint: null, notice: null };
  const loaded = store.load(world.id);
  if (loaded.ok) return { blueprint: loaded.blueprint, notice: null };
  return {
    blueprint: null,
    notice: `${loaded.message} Its objects are shown without terrain, water or paths.`,
  };
}

/**
 * Vertical lift that puts the blueprint's sea level on the studio's sea plane.
 * Entities and the environment layer must use the same value.
 */
export function worldgenYOffset(bp: WorldBlueprint, studioSeaLevel: number): number {
  return studioSeaLevel - bp.terrain.seaLevel;
}

/**
 * World-space ground height of a generated world for Director placements, or
 * null on open water (sea, lakes, rivers). Same lift as the terrain layer.
 */
export function groundFor(bp: WorldBlueprint, studioSeaLevel: number): (x: number, z: number) => number | null {
  const dy = worldgenYOffset(bp, studioSeaLevel);
  const E = bp.space.extent * 0.92;
  return (x, z) => {
    if (Math.abs(x) > E || Math.abs(z) > E) return null;
    if (isWaterAt(bp.terrain, bp.water.lakes, x, z, 2)) return null;
    if (bp.water.rivers.some((r) => distToPolyline([x, z], riverXZ(r)) < r.width / 2 + 2)) return null;
    return Math.round((heightAt(bp.terrain, x, z) + dy) * 1000) / 1000;
  };
}

/** Builds the core World for a blueprint with the studio's semantic archetypes. */
export function buildGeneratedWorld(bp: WorldBlueprint, studioSeaLevel: number, prompt?: string): AdaptResult {
  const opts = { archetypes: 'semantic' as const, yOffset: worldgenYOffset(bp, studioSeaLevel) };
  if (prompt) return universalWorld(bp, prompt, opts);
  return blueprintToWorld(bp, opts);
}
