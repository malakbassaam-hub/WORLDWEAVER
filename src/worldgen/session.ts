/**
 * Session glue between WorldGen and the studio (no DOM, no three.js).
 *
 * A generated world is an ordinary core World whose id is the blueprint id.
 * Its objects live in the World (and so in saves, undo and the ledger); its
 * terrain, water and paths live in the blueprint, kept by `BlueprintStore`.
 */
import type { World } from '../core/types';
import { blueprintToWorld, type AdaptResult } from './adapter';
import { isGeneratedWorldId, type BlueprintStore } from './blueprintStore';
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

/** Builds the core World for a blueprint with the studio's semantic archetypes. */
export function buildGeneratedWorld(bp: WorldBlueprint, studioSeaLevel: number): AdaptResult {
  return blueprintToWorld(bp, { archetypes: 'semantic', yOffset: worldgenYOffset(bp, studioSeaLevel) });
}
