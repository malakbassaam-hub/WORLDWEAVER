/**
 * Renderer-facing description of a blueprint's static environment: the ground,
 * water and paths that have no entity type in the core World model.
 *
 * This is plain data (no three.js). `src/render/worldgen-layer.ts` turns it into
 * meshes. Editable objects (structures, bridges, vegetation, characters) are
 * NOT here: they are core entities created by `blueprintToEvents`.
 *
 * Coordinates are blueprint coordinates. The renderer lifts the whole layer by
 * `yOffset`; entities created with the same `yOffset` line up with it.
 */
import { sampleHeightfield } from './adapter';
import type { BiomeId, ColorHex, Vec3, WorldBlueprint } from './types';

export interface SceneEnvironmentOptions {
  /** World-space lift applied to the layer and the home camera. */
  readonly yOffset: number;
  /** Heightfield samples per side (default 97). */
  readonly resolution?: number;
}

export interface GroundColors {
  readonly low: ColorHex;
  readonly high: ColorHex;
  readonly rock: ColorHex;
  readonly shore: ColorHex;
  readonly peak: ColorHex;
}

export interface WorldgenSceneEnvironment {
  readonly blueprintId: string;
  readonly yOffset: number;
  readonly extent: number;
  readonly seaLevel: number;
  /** Row-major heights, z outer, x inner; samples span [-extent, extent]. */
  readonly resolution: number;
  readonly heights: Float32Array;
  readonly ground: GroundColors;
  readonly water: ColorHex;
  readonly path: ColorHex;
  readonly lakes: readonly { readonly x: number; readonly z: number; readonly radius: number; readonly surfaceY: number }[];
  readonly rivers: readonly { readonly points: readonly Vec3[]; readonly width: number }[];
  readonly waterfalls: readonly { readonly top: Vec3; readonly bottom: Vec3; readonly width: number }[];
  readonly paths: readonly { readonly points: readonly Vec3[]; readonly width: number }[];
  /** Opening camera pose in world space (yOffset applied). */
  readonly home: { readonly position: Vec3; readonly target: Vec3 };
}

const GROUND: Readonly<Record<BiomeId, GroundColors>> = {
  temperate: { low: '#3d6b3a', high: '#6f8a4a', rock: '#6b6458', shore: '#b9a77a', peak: '#d9dde2' },
  desert: { low: '#d2ad6a', high: '#c08a4c', rock: '#9a6a44', shore: '#e4cf98', peak: '#e8d6a8' },
  arctic: { low: '#c9d8e4', high: '#e9f1f7', rock: '#7d8ea0', shore: '#aebfcc', peak: '#ffffff' },
  tropical: { low: '#2f8a46', high: '#4fa257', rock: '#6d5a44', shore: '#e2cf96', peak: '#7aa86a' },
  alpine: { low: '#4f6b48', high: '#6e7c62', rock: '#7a7c80', shore: '#a69f86', peak: '#f2f4f7' },
  coastal: { low: '#4f7a4c', high: '#7b8f5a', rock: '#7b7466', shore: '#d8c690', peak: '#d8dde0' },
};
const WATER: Readonly<Record<BiomeId, ColorHex>> = {
  temperate: '#2f6f8f',
  desert: '#2f8a9a',
  arctic: '#6f9fbf',
  tropical: '#1f8fa0',
  alpine: '#3a6f8a',
  coastal: '#2a6a8c',
};

const lift = (p: Vec3, dy: number): Vec3 => [p[0], p[1] + dy, p[2]];

export function buildSceneEnvironment(bp: WorldBlueprint, options: SceneEnvironmentOptions): WorldgenSceneEnvironment {
  const { yOffset } = options;
  if (!Number.isFinite(yOffset)) throw new RangeError('yOffset must be a finite number');
  const hf = sampleHeightfield(bp, options.resolution ?? 97);
  const biome = bp.theme.biome;

  const falls = bp.water.waterfalls.flatMap((w) => {
    const river = bp.water.rivers.find((r) => r.id === w.riverId);
    const top = river?.points[w.segmentIndex];
    const bottom = river?.points[w.segmentIndex + 1];
    return top && bottom ? [{ top, bottom, width: w.width }] : [];
  });

  // Opening shot: the first establishing (or first) camera keyframe; otherwise a
  // high three-quarter view of the whole map.
  const cam = bp.composition.cameraPaths.find((c) => c.kind === 'establishing') ?? bp.composition.cameraPaths[0];
  const key = cam?.keyframes[0];
  const E = bp.space.extent;
  const home = key
    ? { position: lift(key.position, yOffset), target: lift(key.lookAt, yOffset) }
    : { position: [E * 0.7, E * 0.6 + yOffset, E * 0.7] as Vec3, target: [0, yOffset, 0] as Vec3 };

  return {
    blueprintId: bp.identity.id,
    yOffset,
    extent: hf.extent,
    seaLevel: hf.seaLevel,
    resolution: hf.resolution,
    heights: hf.heights,
    ground: GROUND[biome],
    water: WATER[biome],
    path: biome === 'arctic' ? '#9aa6b2' : biome === 'desert' ? '#b88a5a' : '#a8916a',
    lakes: bp.water.lakes.map((l) => ({ x: l.center[0], z: l.center[1], radius: l.radius, surfaceY: l.surfaceY })),
    rivers: bp.water.rivers.map((r) => ({ points: r.points, width: r.width })),
    waterfalls: falls,
    paths: bp.paths.map((p) => ({ points: p.points, width: p.width })),
    home,
  };
}
