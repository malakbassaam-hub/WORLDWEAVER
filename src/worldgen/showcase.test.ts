import { describe, expect, it } from 'vitest';
import { serializeBlueprint } from './serialize';
import { atmosphereFor, buildSceneEnvironment } from './sceneEnvironment';
import { buildGeneratedWorld, groundFor, worldgenYOffset } from './session';
import { VERDANT_VILLAGE, buildShowcase } from './showcase';
import { heightAt } from './terrain';
import type { WorldBlueprint } from './types';
import { validateBlueprint } from './validate';

const SEA = -17;

function village(): WorldBlueprint {
  const r = buildShowcase();
  if (!r.ok) throw new Error(r.message);
  return r.blueprint;
}

describe('Verdant Village showcase', () => {
  it('is deterministic: the same blueprint every time', () => {
    const a = serializeBlueprint(village());
    const b = serializeBlueprint(village());
    expect(a.ok && b.ok && a.text === b.text).toBe(true);
  });

  it('passes validation with every prompt requirement satisfied', () => {
    const bp = village();
    const report = validateBlueprint(bp);
    expect(report.valid, report.diagnostics.map((d) => d.code).join(',')).toBe(true);
    expect(report.requirements.every((r) => r.satisfied)).toBe(true);
    expect(report.counts.warning).toBe(0);
  });

  it('contains the features of a village scene', () => {
    const bp = village();
    expect(bp.identity.strategy).toBe('composition-first');
    expect(bp.identity.title).toBe(VERDANT_VILLAGE.title);
    expect(bp.water.rivers.length).toBeGreaterThanOrEqual(1);
    expect(bp.water.waterfalls.length).toBeGreaterThanOrEqual(1);
    expect(bp.bridges.length).toBeGreaterThanOrEqual(1);
    expect(bp.paths.length).toBeGreaterThanOrEqual(2);
    expect(bp.settlements).toHaveLength(1);
    expect(bp.structures.filter((s) => s.structureKind === 'house').length).toBeGreaterThanOrEqual(5);
    expect(bp.structures.some((s) => s.structureKind === 'windmill')).toBe(true);
    expect(bp.vegetation.filter((v) => v.vegetationKind === 'tree').length).toBeGreaterThanOrEqual(3);
    expect(bp.vegetation.some((v) => v.vegetationKind === 'flower')).toBe(true);
    expect(bp.characters.length).toBeGreaterThanOrEqual(1);
  });

  it('is labelled as deterministic, never as AI', () => {
    const g = village().identity.generator;
    expect(g.aiInference).toBe(false);
    expect(g.mode).toBe('deterministic-fallback');
    expect(g.note).toMatch(/Showcase world "Verdant Village".*Not AI\./);
  });

  it('opens at golden hour with a low, warm sun', () => {
    const look = atmosphereFor(village());
    expect(look.preset).toBe('golden-hour');
    expect(look.label).toBe('Golden hour');
    const elevation = Math.asin(look.sunDirection[1]) * (180 / Math.PI);
    expect(elevation).toBeGreaterThanOrEqual(10.9);
    expect(elevation).toBeLessThan(25);
    expect(look.particles).toBe('pollen');
  });

  it('builds a studio world and a scene environment that line up', () => {
    const bp = village();
    const world = buildGeneratedWorld(bp, SEA);
    expect(world.ok).toBe(true);
    const env = buildSceneEnvironment(bp, { yOffset: worldgenYOffset(bp, SEA), resolution: 33 });
    expect(env.atmosphere.preset).toBe('golden-hour');
    expect(env.waterfalls.length).toBe(bp.water.waterfalls.length);
  });
});

describe('atmosphereFor', () => {
  const base = village();
  const withTime = (timeOfDay: WorldBlueprint['atmosphere']['timeOfDay'], kind: WorldBlueprint['atmosphere']['weather']['kind'] = 'clear'): WorldBlueprint => ({
    ...base,
    atmosphere: { ...base.atmosphere, timeOfDay, weather: { ...base.atmosphere.weather, kind } },
  });

  it('maps every time of day to a preset with a unit sun vector above the horizon', () => {
    for (const t of ['dawn', 'day', 'sunset', 'night'] as const) {
      const look = atmosphereFor(withTime(t));
      const [x, y, z] = look.sunDirection;
      expect(Math.hypot(x, y, z)).toBeCloseTo(1, 5);
      expect(y).toBeGreaterThan(0.1);
    }
    expect(atmosphereFor(withTime('night')).particles).toBe('fireflies');
  });

  it('weather dims the sun, thickens fog and changes particles', () => {
    const clear = atmosphereFor(withTime('day'));
    const storm = atmosphereFor(withTime('day', 'storm'));
    expect(storm.sunIntensity).toBeLessThan(clear.sunIntensity);
    expect(storm.fogDensity).toBeGreaterThan(clear.fogDensity);
    expect(storm.particles).toBe('rain');
    expect(storm.label).toBe('Day, storm');
    expect(atmosphereFor(withTime('day', 'snow')).particles).toBe('snow');
  });
});

describe('groundFor (Director placements in generated worlds)', () => {
  it('returns the lifted terrain height on land and null on water', () => {
    const bp = village();
    const ground = groundFor(bp, SEA);
    const dy = worldgenYOffset(bp, SEA);
    const house = bp.structures.find((s) => s.structureKind === 'house')!;
    const [x, , z] = house.transform.position;
    expect(ground(x, z)).toBeCloseTo(heightAt(bp.terrain, x, z) + dy, 2);
    const river = bp.water.rivers[0]!;
    const mid = river.points[Math.floor(river.points.length / 2)]!;
    expect(ground(mid[0], mid[2])).toBeNull();
    expect(ground(bp.space.extent * 0.99, 0)).toBeNull();
  });
});
