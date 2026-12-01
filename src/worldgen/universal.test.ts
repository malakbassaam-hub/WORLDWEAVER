import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { generateWorldDeterministic, preferredCandidate } from './generate';
import { universalEvents } from './universal';
import { buildGeneratedWorld } from './session';
import { sampleHeightfield } from './adapter';
import { sampleHeight } from './layoutSolver';
import { validateGeometrySpec, type GeometrySpec } from './geometrySpec';
import { parseInterpretation } from './interpret';
import { buildDynamic } from '../render/dynamicGeometry';

function eventsFor(prompt: string) {
  const r = generateWorldDeterministic({ prompt });
  if (!r.ok) throw new Error(r.message);
  const bp = preferredCandidate(r).blueprint;
  return universalEvents(bp, prompt);
}

function dynSpecs(events: ReturnType<typeof universalEvents>): GeometrySpec[] {
  const specs: GeometrySpec[] = [];
  for (const e of events) {
    if (e.type !== 'entity/added') continue;
    const tag = e.entity.tags.find((t) => t.startsWith('dyn-spec:'));
    if (!tag) continue;
    const spec = JSON.parse(tag.slice('dyn-spec:'.length)) as GeometrySpec;
    expect(e.entity.components.visual?.archetype).toBe('dyn.dynamic');
    expect(validateGeometrySpec(spec)).toEqual([]);
    specs.push(spec);
  }
  return specs;
}

function meshCount(spec: GeometrySpec): number {
  let n = 0;
  buildDynamic(spec).traverse((o) => {
    if ((o as THREE.Mesh).isMesh) n++;
  });
  return n;
}

describe('universal assembly (new structures in the constructed world)', () => {
  it('AQUORA: glass domes + connecting tunnels become real dynamic geometry', () => {
    const events = eventsFor('AQUORA, a futuristic underwater city with glass domes and connected illuminated tunnels and coral reefs');
    const specs = dynSpecs(events);
    expect(specs.length).toBeGreaterThanOrEqual(2); // dome + tunnel
    for (const s of specs) expect(meshCount(s)).toBeGreaterThan(0);
  });

  it('a Gothic gateway request yields a gateway spec with real geometry', () => {
    const events = eventsFor('a detailed Gothic arched gateway of stone');
    const specs = dynSpecs(events);
    expect(specs.length).toBeGreaterThanOrEqual(1);
    expect(meshCount(specs[0]!)).toBeGreaterThan(0);
  });

  it('keeps the base WorldGen events (terrain, structures) alongside dynamic ones', () => {
    const events = eventsFor('a castle with a glass dome');
    expect(events.length).toBeGreaterThan(1);
    expect(events.some((e) => e.type === 'entity/added' && e.entity.kind !== 'dyn')).toBe(true);
  });

  it('uses an AI-authored novel GeometrySpec (not keyword selection)', () => {
    const r = generateWorldDeterministic({ prompt: 'a serene coastal scene' });
    if (!r.ok) throw new Error(r.message);
    const bp = preferredCandidate(r).blueprint;
    // A novel structure the keyword path would never produce (a twisted lathe spire).
    const novel: GeometrySpec = {
      nodes: [{ primitive: { kind: 'lathe', points: [[0, 0], [2.5, 0], [1.6, 2.5], [0.4, 5], [0, 6]], segments: 28 }, material: { color: '#88ffcc', opacity: 0.4, roughness: 0.15 } }],
    };
    const parsed = parseInterpretation({ language: 'en', biome: 'coastal', theme: 'serene', timeOfDay: 'day', weather: 'clear', requirements: [], geometry: novel });
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const events = universalEvents(bp, 'a serene coastal scene', parsed.value);
    const specs = dynSpecs(events);
    expect(specs).toHaveLength(1);
    expect(specs[0]).toEqual(novel); // the AI's exact spec, not a preset
    expect(meshCount(specs[0]!)).toBeGreaterThan(0);
  });

  it('ignores an invalid AI-authored geometry spec (best-effort, no 502)', () => {
    const parsed = parseInterpretation({ language: 'en', biome: 'coastal', theme: 'serene', timeOfDay: 'day', weather: 'clear', requirements: [], geometry: { nodes: [{ primitive: { kind: 'box', size: [0, 0, 0] } }] } });
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.value.geometry).toBeUndefined();
  });

  it('production build path (buildGeneratedWorld + prompt) emits dynamic geometry', () => {
    const prompt = 'AQUORA, a futuristic underwater city with glass domes and connected tunnels';
    const r = generateWorldDeterministic({ prompt });
    if (!r.ok) throw new Error(r.message);
    const bp = preferredCandidate(r).blueprint;
    const built = buildGeneratedWorld(bp, 0, prompt);
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    const dyn = built.world.order.filter((id) => built.world.entities[id]!.components.visual?.archetype === 'dyn.dynamic');
    expect(dyn.length).toBeGreaterThanOrEqual(2); // dome + tunnel in the actual built world
  });

  it('applies the seaLevel yOffset to solver/alpine/dyn entities (no floating)', () => {
    const prompt = 'a mountain village with charming houses, trees and a church';
    const r = generateWorldDeterministic({ prompt });
    if (!r.ok) throw new Error(r.message);
    const bp = preferredCandidate(r).blueprint;
    const sea = 12;
    const built = buildGeneratedWorld(bp, sea, prompt);
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    const hf = sampleHeightfield(bp, 129);
    const world = built.world;
    const grounded = world.order.filter((id) => {
      const a = world.entities[id]!.components.visual?.archetype ?? '';
      return a.startsWith('alpine.') || a === 'glb.asset' || a === 'dyn.dynamic';
    });
    expect(grounded.length).toBeGreaterThan(0);
    for (const id of grounded) {
      const [x, y, z] = world.entities[id]!.components.transform.position;
      const expected = sampleHeight(hf, x, z) + sea; // terrain height + seaLevel offset
      expect(Math.abs(y - expected), `entity ${id} y=${y} expected ${expected}`).toBeLessThan(0.75);
    }
  });

  it('village prompt places approved Alpine chalets + church', () => {
    const prompt = 'a beautiful mountain village with charming houses and a church';
    const r = generateWorldDeterministic({ prompt });
    if (!r.ok) throw new Error(r.message);
    const built = buildGeneratedWorld(preferredCandidate(r).blueprint, 0, prompt);
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    const alpine = built.world.order.filter((id) => built.world.entities[id]!.components.visual?.archetype?.startsWith('alpine.'));
    expect(alpine.length).toBeGreaterThanOrEqual(2); // chalets + church
    expect(built.world.order.some((id) => built.world.entities[id]!.components.visual?.archetype === 'alpine.church')).toBe(true);
  });

  it('asset-first: a non-dynamic prompt yields grounded glb.asset placements', () => {
    const prompt = 'a rocky coast with boulders and a few trees';
    const r = generateWorldDeterministic({ prompt });
    if (!r.ok) throw new Error(r.message);
    const built = buildGeneratedWorld(preferredCandidate(r).blueprint, 0, prompt);
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    const glb = built.world.order.filter((id) => built.world.entities[id]!.components.visual?.archetype === 'glb.asset');
    expect(glb.length).toBeGreaterThan(0);
    for (const id of glb) expect(Number.isFinite(built.world.entities[id]!.components.transform.position[1])).toBe(true);
  });
});