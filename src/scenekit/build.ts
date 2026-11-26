/**
 * ScenePlan -> world. Deterministic (no model, no network):
 *   plan + seed -> layout -> core WorldEvents (+ a ground/atmosphere blueprint)
 *
 * Every object becomes an ordinary core entity (archetype `asset.*` or
 * `arch.*`), so the studio's inspector, undo, ledger, futures, Director edits
 * and the save file treat it like any other entity. The blueprint carries only
 * what has no entity type: terrain height, sky, sun and fog.
 */
import { applyEvents, createEmptyWorld, NAME_MAX_LENGTH } from '../core/reducer';
import type { EntityDraft, EventSource, Vec3, World, WorldEvent } from '../core/types';
import { asEntityId } from '../core/types';
import { hashString } from '../core/random';
import { DEFAULT_EXTENT, planCandidate, defaultSeed } from '../worldgen/generate';
import { heightAt } from '../worldgen/terrain';
import { worldgenYOffset } from '../worldgen/session';
import type { Interpretation } from '../worldgen/interpret';
import type { GeneratorInfo, WorldBlueprint } from '../worldgen/types';
import { assetOf } from './layoutCommon';
import { layoutInterior } from './layoutInterior';
import { planLayout } from '../engine/planLayout';
import { layoutNeighborhood } from './layoutNeighborhood';
import type { Placed, SceneLayout } from './layoutCommon';
import type { ScenePlan } from './plan';

/** Tag prefixes the renderer reads. */
export const SCENE_TAG = 'scenekit';
export const DIMS_TAG = 'wg-dims:';

export interface BuiltScene {
  readonly plan: ScenePlan;
  readonly layout: SceneLayout;
  readonly blueprint: WorldBlueprint;
  readonly events: readonly WorldEvent[];
  readonly warnings: readonly string[];
  /** Entity counts by catalog asset id, for honest reporting. */
  readonly counts: Readonly<Record<string, number>>;
}

export interface BuildOptions {
  readonly prompt: string;
  readonly seed?: number;
  readonly generator: GeneratorInfo;
  readonly studioSeaLevel: number;
  readonly source?: EventSource;
  /** A layout produced elsewhere (the shared engine, src/engine); the plan then only supplies title, mood and time. */
  readonly layout?: SceneLayout;
}

const MAX_TAGS = 16;
/** One warm point light per room, under the ceiling (candela-scale units of three.js physical lights). */
export const ROOM_LIGHT_INTENSITY = 26;
export const ROOM_LIGHT_RANGE = 9;

export function sceneLayout(plan: ScenePlan, seed: number): SceneLayout {
  if (plan.kind === 'neighborhood') return layoutNeighborhood(plan, seed);
  // Interiors go through the shared engine (src/engine). The older room-box layout stays only as a last resort if the engine throws.
  try {
    return planLayout(plan, seed).layout;
  } catch (e) {
    const layout = layoutInterior(plan, seed);
    return { ...layout, warnings: [`The shared engine could not lay this plan out (${e instanceof Error ? e.message : 'unknown error'}); the older simple layout was used.`, ...layout.warnings] };
  }
}

/** A flat-ground blueprint carrying sky, sun and fog for the plan's time of day and weather. */
export function sceneBlueprint(plan: ScenePlan, layout: SceneLayout, prompt: string, seed: number, generator: GeneratorInfo): WorldBlueprint {
  const interp: Interpretation = {
    language: 'en',
    requirements: [],
    biome: 'temperate',
    theme: 'serene',
    timeOfDay: plan.timeOfDay,
    weather: plan.weather,
    warnings: [],
    defaulted: [],
  };
  const base = planCandidate(prompt, interp, 'composition-first', seed, generator);
  const groundY = 3;
  const extent = Math.max(DEFAULT_EXTENT, Math.ceil(layout.extent * 1.7));
  const E = layout.extent;
  const eyeHeight = plan.kind === 'neighborhood' ? Math.max(40, E * 0.5) : Math.max(14, E * 0.3);
  const position: Vec3 = plan.kind === 'neighborhood' ? [E * 0.62, groundY + eyeHeight, E * 0.78] : [E * 0.1, groundY + Math.max(20, E * 0.62), E * 0.5];
  const lookAt: Vec3 = [0, groundY, 0];
  const id = `wg-composition-first-${hashString(`scenekit:${prompt}:${seed}:${plan.title}`).toString(16).padStart(8, '0')}`;
  return {
    ...base,
    identity: { ...base.identity, id, title: plan.title.slice(0, NAME_MAX_LENGTH), description: plan.summary || plan.title, prompt, seed },
    space: { extent },
    terrain: { seaLevel: 0, baseHeight: groundY, islandRadius: null, tilt: null, regions: [] },
    water: { rivers: [], waterfalls: [], lakes: [] },
    structures: [],
    settlements: [],
    vegetation: [],
    paths: [],
    bridges: [],
    characters: [],
    interactables: [],
    relations: [],
    requirements: [],
    motion: [],
    composition: {
      focalPoints: [],
      cameraPaths: [
        { id: 'scene-establishing', kind: 'establishing', durationSec: 8, keyframes: [{ t: 0, position, lookAt, fovDeg: 50 }] },
        // Eye-level walk start (the renderer's Walk mode begins here): 1.65 m above the ground.
        {
          id: 'scene-walk',
          kind: 'dolly',
          durationSec: 1,
          keyframes: [{ t: 0, position: [layout.walk.x, groundY + 1.65, layout.walk.z] as Vec3, lookAt: [layout.walk.lookX, groundY + 1.5, layout.walk.lookZ] as Vec3, fovDeg: 60 }],
        },
      ],
      sightlines: [],
      basis: 'derived-after-layout',
    },
    atmosphere: { ...base.atmosphere, lighting: { ...base.atmosphere.lighting, accentLights: [] } },
    planning: {
      stages: [{ name: 'scene-plan', summary: `${plan.kind} scene planned from ${generator.aiInference ? 'a Gemini plan' : 'a deterministic keyword plan'} and laid out deterministically.` }],
      constraints: [],
    },
  };
}

/** Ceiling light colour and intensity multiplier per lighting mood (`lm:<mood>` tag from the engine). */
const LIGHT_MOOD: Readonly<Record<string, { readonly color: `#${string}`; readonly scale: number; readonly range: number }>> = {
  bright: { color: '#fff6e6', scale: 1.25, range: 10 },
  warm: { color: '#ffe3bd', scale: 1, range: 9 },
  soft: { color: '#ffe9cf', scale: 0.65, range: 8 },
  dramatic: { color: '#ffd9a8', scale: 1.6, range: 11 },
};

function entityFor(p: Placed, index: number, groundY: number, idPrefix: string): EntityDraft {
  const asset = assetOf(p.assetId);
  const tags = [SCENE_TAG, ...(p.dims ? [`${DIMS_TAG}${p.dims[0]},${p.dims[1]}`] : []), ...p.tags].slice(0, MAX_TAGS).map((t) => t.slice(0, 40));
  const name = p.name.trim().slice(0, NAME_MAX_LENGTH) || asset.label;
  const slug = p.assetId.replace(/[^a-z0-9]/gi, '');
  // Forward rendering pays for every point light in every material, so an engine room gets one only when the layout asks (tag lt:1).
  const hasRoomLight = p.assetId === 'room' || (p.assetId === 'slab' && p.tags.includes('lt:1'));
  const moodKey = p.tags.find((t) => t.startsWith('lm:'))?.slice(3);
  const mood = (moodKey && LIGHT_MOOD[moodKey]) || LIGHT_MOOD.warm!;
  return {
    id: asEntityId(`${idPrefix}${String(index).padStart(3, '0')}-${slug}`),
    name,
    kind: asset.category === 'surface' ? (p.assetId === 'room' || p.assetId === 'slab' || p.assetId === 'pwall' ? 'room' : p.assetId === 'opening-marker' ? 'opening' : 'surface') : asset.category,
    parentId: null,
    tags,
    pinned: false,
    components: {
      transform: { position: [p.x, Math.round((groundY + p.y) * 1000) / 1000, p.z], rotation: [0, p.yaw, 0], scale: [p.scale, p.scale, p.scale] },
      // A room carries one ceiling light tinted and scaled by the plan's lighting mood; the renderer
      // scales it by glow/4, so glow 4 = full strength.
      visual: { archetype: asset.archetype, color: (p.color as `#${string}` | undefined) ?? (p.assetId === 'lawn' ? '#7dbb55' : '#ffffff'), emissive: hasRoomLight ? mood.color : '#000000', emissiveIntensity: hasRoomLight ? 4 : 0, visible: true },
      ...(hasRoomLight ? { light: { color: mood.color, intensity: round1(ROOM_LIGHT_INTENSITY * mood.scale), range: mood.range } } : {}),
    },
  };
}
const round1 = (n: number) => Math.round(n * 10) / 10;

export function buildScene(plan: ScenePlan, options: BuildOptions): BuiltScene {
  const seed = options.seed ?? defaultSeed(options.prompt);
  const layout = options.layout ?? sceneLayout(plan, seed);
  const blueprint = sceneBlueprint(plan, layout, options.prompt, seed, options.generator);
  const dy = worldgenYOffset(blueprint, options.studioSeaLevel);
  const groundY = heightAt(blueprint.terrain, 0, 0) + dy;
  const source = options.source ?? 'system';
  const prefix = `sk-${hashString(blueprint.identity.id).toString(36)}-`;
  const counts: Record<string, number> = {};
  const events: WorldEvent[] = layout.items.map((p, i) => {
    counts[p.assetId] = (counts[p.assetId] ?? 0) + 1;
    return { type: 'entity/added', entity: entityFor(p, i, groundY, prefix), source, note: `scene ${plan.kind} ${p.group}`.slice(0, 120) };
  });
  const warnings = [...layout.warnings, ...plan.unsupported];
  return { plan, layout, blueprint, events, warnings, counts };
}

export type SceneWorldResult = { readonly ok: true; readonly world: World; readonly built: BuiltScene } | { readonly ok: false; readonly reason: string };

/** Builds the core World for a scene through the real reducer (all or nothing). */
export function buildSceneWorld(plan: ScenePlan, options: BuildOptions): SceneWorldResult {
  const built = buildScene(plan, options);
  const bp = built.blueprint;
  const empty = createEmptyWorld({ id: bp.identity.id, name: bp.identity.title.slice(0, NAME_MAX_LENGTH), biome: bp.theme.biome, seed: bp.identity.seed });
  const applied = applyEvents(empty, built.events);
  if (!applied.ok) return { ok: false, reason: `Event ${applied.index}: ${applied.reason}` };
  return { ok: true, world: applied.world, built };
}
