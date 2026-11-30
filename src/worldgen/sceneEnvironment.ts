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
  /** Sky, sun, fog and ambient particles for this world's time of day and weather. */
  readonly atmosphere: AtmosphereLook;
  /** True for photoreal scene worlds: image-based daylight, no bloom. */
  readonly realistic: boolean;
  /** Eye-level start for Walk mode (world space, yOffset applied), when the blueprint defines one. */
  readonly walk: { readonly position: Vec3; readonly target: Vec3 } | null;
}

export type AtmospherePreset = 'dawn' | 'day' | 'golden-hour' | 'night';

/** Presentation-only lighting description; the renderer maps it onto lights, fog and sky. */
export interface AtmosphereLook {
  readonly preset: AtmospherePreset;
  /** Human-readable, e.g. "Golden hour". */
  readonly label: string;
  /** Unit vector pointing TOWARD the sun (or moon at night). */
  readonly sunDirection: Vec3;
  readonly sunColor: ColorHex;
  readonly sunIntensity: number;
  readonly skyZenith: ColorHex;
  readonly skyHorizon: ColorHex;
  readonly sunGlow: ColorHex;
  readonly hemiSky: ColorHex;
  readonly hemiGround: ColorHex;
  readonly hemiIntensity: number;
  readonly fogColor: ColorHex;
  readonly fogDensity: number;
  readonly exposure: number;
  readonly cloudTint: ColorHex;
  /** 0 = clear, 1 = overcast. */
  readonly cloudiness: number;
  readonly particles: 'pollen' | 'fireflies' | 'snow' | 'rain' | 'none';
}

type PresetLook = Omit<AtmosphereLook, 'preset' | 'label' | 'sunDirection' | 'cloudiness' | 'particles'>;

const PRESETS: Readonly<Record<AtmospherePreset, PresetLook & { readonly label: string; readonly minElevationDeg: number }>> = {
  dawn: {
    label: 'Dawn',
    minElevationDeg: 7,
    sunColor: '#ffd1a1',
    sunIntensity: 2.2,
    skyZenith: '#5f7fb8',
    skyHorizon: '#ffcba3',
    sunGlow: '#fff0d8',
    hemiSky: '#c4d2ff',
    hemiGround: '#5c4c3c',
    hemiIntensity: 0.75,
    fogColor: '#e0c4b0',
    fogDensity: 0.0032,
    exposure: 1.0,
    cloudTint: '#ffd9c4',
  },
  day: {
    label: 'Day',
    minElevationDeg: 35,
    sunColor: '#fff3df',
    sunIntensity: 2.6,
    skyZenith: '#3f79d0',
    skyHorizon: '#c7def2',
    sunGlow: '#fffaf0',
    hemiSky: '#cfe4ff',
    hemiGround: '#5b6b3a',
    hemiIntensity: 0.9,
    fogColor: '#c4d8e8',
    fogDensity: 0.0022,
    exposure: 0.95,
    cloudTint: '#ffffff',
  },
  'golden-hour': {
    label: 'Golden hour',
    minElevationDeg: 11,
    sunColor: '#ffc07a',
    sunIntensity: 3.0,
    skyZenith: '#4b69a8',
    skyHorizon: '#ffb46a',
    sunGlow: '#ffe2a8',
    hemiSky: '#ffd8ad',
    hemiGround: '#4c5a2e',
    hemiIntensity: 0.8,
    fogColor: '#e6b688',
    fogDensity: 0.0027,
    exposure: 1.05,
    cloudTint: '#ffc79a',
  },
  night: {
    label: 'Night',
    minElevationDeg: 32,
    sunColor: '#a4b8ff',
    sunIntensity: 0.7,
    skyZenith: '#070b24',
    skyHorizon: '#25305e',
    sunGlow: '#c9d6ff',
    hemiSky: '#3c4c86',
    hemiGround: '#0a0c18',
    hemiIntensity: 0.4,
    fogColor: '#141a33',
    fogDensity: 0.0036,
    exposure: 1.1,
    cloudTint: '#4a5688',
  },
};

const PRESET_FOR: Readonly<Record<WorldBlueprint['atmosphere']['timeOfDay'], AtmospherePreset>> = {
  dawn: 'dawn',
  day: 'day',
  sunset: 'golden-hour',
  night: 'night',
};

/** Maps a blueprint's time of day, weather and sun angle to a renderer look. Deterministic. */
export function atmosphereFor(bp: WorldBlueprint): AtmosphereLook {
  const preset = PRESET_FOR[bp.atmosphere.timeOfDay];
  const p = PRESETS[preset];
  const sun = bp.atmosphere.lighting.sun;
  // Night uses the moon: opposite the sun's azimuth, comfortably above the horizon.
  const azDeg = preset === 'night' ? sun.azimuthDeg + 180 : sun.azimuthDeg;
  const elDeg = Math.max(p.minElevationDeg, preset === 'night' ? 0 : sun.elevationDeg);
  const az = (azDeg * Math.PI) / 180;
  const el = (elDeg * Math.PI) / 180;
  const round = (n: number) => Math.round(n * 1e6) / 1e6;
  const sunDirection: Vec3 = [round(Math.cos(el) * Math.cos(az)), round(Math.sin(el)), round(Math.cos(el) * Math.sin(az))];

  const weather = bp.atmosphere.weather.kind;
  const overcast = weather === 'storm' ? 0.95 : weather === 'rain' ? 0.8 : weather === 'snow' ? 0.7 : weather === 'fog' ? 0.55 : 0.25;
  const dim = weather === 'storm' ? 0.45 : weather === 'rain' ? 0.6 : weather === 'fog' ? 0.75 : weather === 'snow' ? 0.8 : 1;
  const fogMul = weather === 'fog' ? 2.6 : weather === 'storm' || weather === 'rain' ? 1.8 : weather === 'snow' ? 1.6 : 1;
  const particles: AtmosphereLook['particles'] =
    weather === 'snow' ? 'snow' : weather === 'rain' || weather === 'storm' ? 'rain' : preset === 'night' || bp.theme.theme === 'mystic' ? 'fireflies' : 'pollen';

  return {
    preset,
    label: weather === 'clear' ? p.label : `${p.label}, ${weather}`,
    sunDirection,
    sunColor: p.sunColor,
    sunIntensity: Math.round(p.sunIntensity * dim * 100) / 100,
    skyZenith: p.skyZenith,
    skyHorizon: p.skyHorizon,
    sunGlow: p.sunGlow,
    hemiSky: p.hemiSky,
    hemiGround: p.hemiGround,
    hemiIntensity: p.hemiIntensity,
    fogColor: p.fogColor,
    // Clamp fog so generated worlds are not drowned in yellow haze (owner feedback).
    fogDensity: Math.round(Math.min(0.0032, p.fogDensity * fogMul * 0.55) * 1e6) / 1e6,
    exposure: p.exposure,
    cloudTint: p.cloudTint,
    cloudiness: overcast,
    particles,
  };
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

/** Natural, slightly desaturated meadow for photoreal scenes (the stylised palette reads as flat green). */
const REALISTIC_GROUND: GroundColors = { low: '#5d6a44', high: '#74804f', rock: '#6b6458', shore: '#b9a77a', peak: '#d9dde2' };
export function buildSceneEnvironment(bp: WorldBlueprint, options: SceneEnvironmentOptions): WorldgenSceneEnvironment {
  const { yOffset } = options;
  if (!Number.isFinite(yOffset)) throw new RangeError('yOffset must be a finite number');
  const hf = sampleHeightfield(bp, options.resolution ?? 145);
  const biome = bp.theme.biome;
  const realistic = bp.planning.stages.some((st) => st.name === 'scene-plan');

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
  const walkKey = bp.composition.cameraPaths.find((c) => c.kind === 'dolly')?.keyframes[0];
  const E = bp.space.extent;
  // Frame the hero landmark closely (a three-quarter establishing shot) instead
  // of a distant whole-map view that made the castle look tiny.
  const heroId = bp.composition.focalPoints.find((f) => f.role === 'hero')?.targetId;
  const heroEl = heroId ? bp.structures.find((s) => s.id === heroId) : undefined;
  const heroPos = heroEl?.transform.position;
  const heroScale = heroEl?.transform.scale ?? [1, 1, 1];
  const heroSpan = Math.max(heroScale[0], heroScale[2], 8);
  const dist = Math.max(heroSpan * 2.4, 24);
  const home = heroPos
    ? { position: [heroPos[0] + dist, heroPos[1] + dist * 0.55 + yOffset, heroPos[2] + dist] as Vec3, target: [heroPos[0], heroPos[1] + yOffset, heroPos[2]] as Vec3 }
    : key
      ? { position: lift(key.position, yOffset), target: lift(key.lookAt, yOffset) }
      : { position: [E * 0.7, E * 0.6 + yOffset, E * 0.7] as Vec3, target: [0, yOffset, 0] as Vec3 };

  return {
    blueprintId: bp.identity.id,
    yOffset,
    extent: hf.extent,
    seaLevel: hf.seaLevel,
    resolution: hf.resolution,
    heights: hf.heights,
    ground: realistic ? REALISTIC_GROUND : GROUND[biome],
    water: WATER[biome],
    path: biome === 'arctic' ? '#9aa6b2' : biome === 'desert' ? '#b88a5a' : '#a8916a',
    lakes: bp.water.lakes.map((l) => ({ x: l.center[0], z: l.center[1], radius: l.radius, surfaceY: l.surfaceY })),
    rivers: bp.water.rivers.map((r) => ({ points: r.points, width: r.width })),
    waterfalls: falls,
    paths: bp.paths.map((p) => ({ points: p.points, width: p.width })),
    home,
    atmosphere: atmosphereFor(bp),
    realistic,
    walk: walkKey ? { position: lift(walkKey.position, yOffset), target: lift(walkKey.lookAt, yOffset) } : null,
  };
}
