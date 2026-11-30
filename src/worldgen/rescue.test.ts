/**
 * Rescue acceptance (deterministic, no quota): prove the engine can generate
 * DIVERSE, SEMANTICALLY FAITHFUL worlds — not residential templates — and that
 * the router sends creative prompts to the landscape generator.
 *
 * These assert on the actual constructed blueprint and emitted entities, not on
 * unit-test counts or prerecorded fixtures.
 */
import { describe, expect, it } from 'vitest';
import { routeIntent } from '../ui/intent';
import { blueprintToEvents } from './adapter';
import { generateWorldDeterministic, preferredCandidate } from './generate';

const empty = { hasEditableWorld: false, isSceneWorld: false };

function blueprintFor(prompt: string) {
  const r = generateWorldDeterministic({ prompt });
  if (!r.ok) throw new Error(`${r.code}: ${r.message}`);
  return preferredCandidate(r).blueprint;
}

function archetypesFor(prompt: string): string[] {
  const bp = blueprintFor(prompt);
  return blueprintToEvents(bp, { archetypes: 'semantic' }).flatMap((e) =>
    e.type === 'entity/added' ? [e.entity.components.visual?.archetype ?? ''] : [],
  );
}

describe('rescue: routing sends creative prompts to the landscape generator', () => {
  it('routes a realistic medieval castle to landscape (not a residential scene)', () => {
    expect(routeIntent('A realistic magical medieval castle with five tall towers', empty).intent).toBe('create-landscape');
    expect(routeIntent('a pastel fairy-tale castle with pink pointed roofs', empty).intent).toBe('create-landscape');
    expect(routeIntent('a tropical mountainous island surrounded by water', empty).intent).toBe('create-landscape');
    expect(routeIntent('a forest with a lake and a waterfall', empty).intent).toBe('create-landscape');
  });

  it('keeps homes and interiors on the realistic scene path', () => {
    expect(routeIntent('a realistic modern family home with a garden', empty).intent).toBe('create-scene');
    expect(routeIntent('a cosy furnished living room', empty).intent).toBe('create-scene');
  });
});

describe('rescue: text generation produces the requested structure', () => {
  it('builds a castle with towers (real castle geometry, not houses)', () => {
    const bp = blueprintFor('a magical medieval castle with five towers');
    const kinds = bp.structures.map((s) => s.structureKind);
    expect(kinds).toContain('castle');
    // Towers are folded into the castle (one connected silhouette), not scattered.
    expect(kinds).not.toContain('tower');
    // The hero landmark is the castle, not a house.
    expect(bp.structures.find((s) => s.isLandmark)?.structureKind).toBe('castle');
    // Semantic archetypes actually emitted for the renderer.
    const arch = archetypesFor('a magical medieval castle with five towers');
    expect(arch).toContain('wg.castle');
    expect(arch).not.toContain('wg.house');
  });

  it('builds an island with sea, mountains and a waterfall (not flat grass)', () => {
    const bp = blueprintFor('a tropical mountainous island surrounded by the sea with a waterfall and a forest');
    expect(bp.terrain.islandRadius).not.toBeNull(); // island terrain, not an infinite plain
    expect(bp.terrain.regions.length).toBeGreaterThanOrEqual(1); // elevated terrain relief
    expect(bp.water.waterfalls.length).toBeGreaterThanOrEqual(1);
    expect(bp.water.rivers.length).toBeGreaterThanOrEqual(1);
    expect(bp.vegetation.length).toBeGreaterThanOrEqual(1);
  });

  it('two different prompts in the same family produce meaningfully different worlds', () => {
    const a = blueprintFor('a magical medieval castle with five towers');
    const b = blueprintFor('a haunted ruined castle on a cliff at night');
    expect(a.structures.length).toBeGreaterThan(0);
    expect(b.structures.length).toBeGreaterThan(0);
    // Different seeds and different structure mixes => different worlds.
    expect(a.identity.seed).not.toBe(b.identity.seed);
    expect(JSON.stringify(a.structures)).not.toBe(JSON.stringify(b.structures));
  });
});