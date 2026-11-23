/**
 * Renderer side of the WorldGen integration, without WebGL: every entity a
 * generated world contains gets a real `wg.*` recipe (not the fallback), with
 * finite geometry of the expected size, and the environment layer builds the
 * terrain, water and path meshes the blueprint describes.
 */
import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Entity } from '../core/types';
import { WORLDGEN_ARCHETYPE_NAMES } from '../worldgen/adapter';
import { generateWorldDeterministic } from '../worldgen/generate';
import { STRUCTURE_DEFS } from '../worldgen/catalog';
import { buildSceneEnvironment } from '../worldgen/sceneEnvironment';
import { buildGeneratedWorld } from '../worldgen/session';
import type { WorldBlueprint } from '../worldgen/types';
import { ARCHETYPES, createArchetype } from './archetypes';
import { SEA_LEVEL } from './environment';
import { buildRibbonGeometry, buildTerrainGeometry, createWorldgenLayer } from './worldgen-layer';
import { WORLDGEN_ARCHETYPES, readDims } from './worldgen-archetypes';

let bp: WorldBlueprint;
let entities: Entity[];

beforeAll(() => {
  const r = generateWorldDeterministic({ prompt: 'A misty coastal village with a lighthouse on the cliffs, a river with a waterfall and a stone bridge, forest and flowers', seed: 7 });
  if (!r.ok) throw new Error(r.message);
  bp = r.candidates.find((c) => c.strategy === r.comparison.preferred)!.blueprint;
  const w = buildGeneratedWorld(bp, SEA_LEVEL);
  if (!w.ok) throw new Error(w.reason);
  entities = w.world.order.map((id) => w.world.entities[id]!);
});

const meshesOf = (o: THREE.Object3D) => {
  const out: THREE.Mesh[] = [];
  o.traverse((x) => {
    if ((x as THREE.Mesh).isMesh) out.push(x as THREE.Mesh);
  });
  return out;
};

describe('wg.* archetypes', () => {
  it('are registered alongside the existing archetypes, one per name the adapter can emit', () => {
    expect(Object.keys(WORLDGEN_ARCHETYPES).sort()).toEqual([...WORLDGEN_ARCHETYPE_NAMES].sort());
    for (const key of Object.keys(WORLDGEN_ARCHETYPES)) expect(ARCHETYPES[key]).toBe(WORLDGEN_ARCHETYPES[key]);
    for (const key of ['floatingIsland', 'crystalSpire', 'crystalCitadel', 'castle', 'obelisk']) expect(ARCHETYPES[key]).toBeDefined();
  });

  it('cover every entity of a generated world with finite geometry', () => {
    expect(entities.length).toBeGreaterThan(5);
    for (const e of entities) {
      const key = e.components.visual!.archetype;
      expect(ARCHETYPES[key], key).toBeDefined();
      const inst = createArchetype(e);
      inst.applyVisual(e.components.visual!);
      const meshes = meshesOf(inst.body);
      expect(meshes.length, key).toBeGreaterThan(0);
      const box = new THREE.Box3().setFromObject(inst.body);
      expect(box.isEmpty(), key).toBe(false);
      for (const v of [box.min, box.max]) expect([v.x, v.y, v.z].every(Number.isFinite), key).toBe(true);
    }
  });

  it('draw structures at their planned footprint and height', () => {
    for (const s of bp.structures) {
      const e = entities.find((x) => x.id === s.id)!;
      const size = new THREE.Box3().setFromObject(createArchetype(e).body).getSize(new THREE.Vector3());
      const def = STRUCTURE_DEFS[s.structureKind];
      expect(size.y, s.structureKind).toBeGreaterThan(def.height * 0.6);
      expect(size.y, s.structureKind).toBeLessThan(def.height * 1.25);
      expect(Math.max(size.x, size.z), s.structureKind).toBeLessThan(def.footprint * 2.4);
    }
  });

  it('draw a bridge as long as its span', () => {
    const b = bp.bridges[0]!;
    const e = entities.find((x) => x.id === b.id)!;
    const size = new THREE.Box3().setFromObject(createArchetype(e).body).getSize(new THREE.Vector3());
    expect(size.x).toBeGreaterThanOrEqual(b.length);
    expect(size.x).toBeLessThan(b.length + 2);
  });

  it('follow Inspector colour edits', () => {
    const e = entities.find((x) => x.kind === 'house') ?? entities[0]!;
    const inst = createArchetype(e);
    inst.applyVisual({ ...e.components.visual!, color: '#ff0000' });
    const colours = meshesOf(inst.body).map((m) => (m.material as THREE.MeshStandardMaterial).color.getHexString());
    expect(colours).toContain('ff0000');
  });

  it('read size tags defensively', () => {
    const base = entities[0]!;
    expect(readDims({ ...base, tags: ['wg-dims:12.5,3'] }, [1, 1])).toEqual([12.5, 3]);
    expect(readDims({ ...base, tags: ['wg-dims:NaN,-1'] }, [4, 2])).toEqual([4, 2]);
    expect(readDims({ ...base, tags: ['wg-dims:9999,1'] }, [4, 2])).toEqual([4, 1]);
    expect(readDims({ ...base, tags: [] }, [4, 2])).toEqual([4, 2]);
  });
});

describe('createWorldgenLayer', () => {
  it('builds terrain, lakes, rivers, waterfalls and paths, lifted and unpickable', () => {
    const env = buildSceneEnvironment(bp, { yOffset: SEA_LEVEL, resolution: 33 });
    const layer = createWorldgenLayer(env);
    expect(layer.blueprintId).toBe(bp.identity.id);
    expect(layer.group.position.y).toBe(SEA_LEVEL);
    expect(layer.group.userData.noPick).toBe(true);
    const names = meshesOf(layer.group).map((m) => m.name);
    expect(names.filter((n) => n === 'worldgen-terrain')).toHaveLength(1);
    // The terrain occludes picking (entities behind hills cannot be hovered or selected).
    expect(layer.occluder.name).toBe('worldgen-terrain');
    expect(names.filter((n) => n === 'worldgen-lake')).toHaveLength(env.lakes.length);
    expect(names.filter((n) => n === 'worldgen-river')).toHaveLength(env.rivers.filter((r) => r.points.length >= 2).length);
    expect(names.filter((n) => n === 'worldgen-waterfall')).toHaveLength(env.waterfalls.length);
    expect(names.filter((n) => n === 'worldgen-path')).toHaveLength(env.paths.filter((p) => p.points.length >= 2).length);
    const parent = new THREE.Group();
    parent.add(layer.group);
    layer.dispose();
    expect(layer.group.parent).toBeNull();
  });

  it('adds a sky dome, waterfall foam and ambient particles, and animates them in update()', () => {
    const env = buildSceneEnvironment(bp, { yOffset: SEA_LEVEL, resolution: 33 });
    const layer = createWorldgenLayer(env);
    const named = (n: string) => {
      const out: THREE.Object3D[] = [];
      layer.group.traverse((o) => {
        if (o.name === n) out.push(o);
      });
      return out;
    };
    expect(named('worldgen-sky')).toHaveLength(1);
    expect(named('worldgen-foam')).toHaveLength(env.waterfalls.length);
    expect(named('worldgen-clouds')).toHaveLength(1);
    expect(named('worldgen-particles')).toHaveLength(env.atmosphere.particles === 'none' ? 0 : 1);
    const river = named('worldgen-river')[0] as THREE.Mesh;
    const normal = (river.material as THREE.MeshStandardMaterial).normalMap!;
    const particles = named('worldgen-particles')[0] as THREE.Points | undefined;
    const before = normal.offset.y;
    const p0 = particles ? Array.from((particles.geometry.getAttribute('position') as THREE.BufferAttribute).array.slice(0, 3)) : [];
    const camera = new THREE.PerspectiveCamera();
    camera.position.set(10, 20, 30);
    layer.update(1.5, 0.5, camera);
    expect(normal.offset.y).not.toBe(before); // water flows
    expect(named('worldgen-sky')[0]!.position.x).toBe(10); // the dome follows the camera
    if (particles) expect(Array.from((particles.geometry.getAttribute('position') as THREE.BufferAttribute).array.slice(0, 3))).not.toEqual(p0);
    layer.dispose();
  });

  it('terrain geometry matches the heightfield and closes the map edge', () => {
    const env = buildSceneEnvironment(bp, { yOffset: 0, resolution: 17 });
    const g = buildTerrainGeometry(env);
    const pos = g.getAttribute('position');
    const n = env.resolution;
    expect(pos.count).toBe(n * n + 4 * (n - 1));
    for (let i = 0; i < n * n; i++) expect(pos.getY(i)).toBeCloseTo(env.heights[i]!, 4);
    for (let i = 0; i < pos.count; i++) expect([pos.getX(i), pos.getY(i), pos.getZ(i)].every(Number.isFinite)).toBe(true);
    expect(g.getAttribute('color').count).toBe(pos.count);
  });

  it('ribbons are as wide as requested and follow the points', () => {
    const g = buildRibbonGeometry([[0, 1, 0], [10, 1, 0], [20, 0.5, 0]], 4, 0.1);
    const pos = g.getAttribute('position');
    expect(pos.count).toBe(6);
    expect(Math.abs(pos.getZ(0) - pos.getZ(1))).toBeCloseTo(4, 6);
    expect(pos.getY(4)).toBeCloseTo(0.6, 6);
    expect(g.getIndex()!.count).toBe(12);
  });
});
