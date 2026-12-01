import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { buildDynamic } from './dynamicGeometry';
import { validateGeometrySpec, type GeometrySpec } from '../worldgen/geometrySpec';

/**
 * V3 Phase 2/5: three genuinely new structures built from the SAME reusable
 * declarative system (extrude / lathe / sweep) — not three hardcoded archetypes.
 */
const gothicGateway: GeometrySpec = {
  nodes: [
    { primitive: { kind: 'extrude', shape: { kind: 'arch', width: 6, height: 8, archHeight: 3 }, depth: 1.5, bevel: 0.08 }, material: { color: '#8a8f98', roughness: 0.9 } },
    { primitive: { kind: 'box', size: [8, 0.4, 2.2] }, position: [0, 0.2, 0], material: { color: '#6b6f77' } },
    { primitive: { kind: 'cone', radius: 0.5, height: 2 }, position: [-3, 9, 0], material: { color: '#5a5f67' } },
    { primitive: { kind: 'cone', radius: 0.5, height: 2 }, position: [3, 9, 0], material: { color: '#5a5f67' } },
  ],
};

const glassDome: GeometrySpec = {
  nodes: [
    { primitive: { kind: 'lathe', points: [[0, 0], [5, 0], [5, 1], [4, 3], [2, 5], [0, 6]], segments: 32 }, material: { color: '#a9d6e5', opacity: 0.35, roughness: 0.1 } },
    { primitive: { kind: 'torus', radius: 5, tube: 0.2, radialSegments: 12, tubularSegments: 32 }, position: [0, 0.1, 0], material: { color: '#7f8790' } },
  ],
};

const curvedTunnel: GeometrySpec = {
  nodes: [
    { primitive: { kind: 'sweep', path: [[0, 0, 0], [4, 0, 2], [4, 1, 4], [0, 1, 6]], radius: 1.2, tubularSegments: 40, radialSegments: 16 }, material: { color: '#7f8790', roughness: 0.7 } },
  ],
};

function meshStats(root: THREE.Object3D): { meshes: number; vertices: number; empty: boolean } {
  let meshes = 0;
  let vertices = 0;
  let empty = true;
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh && m.geometry) {
      meshes++;
      const pos = m.geometry.getAttribute('position');
      if (pos) vertices += pos.count;
      m.geometry.computeBoundingBox();
      const bb = m.geometry.boundingBox;
      if (bb && !bb.isEmpty()) empty = false;
    }
  });
  return { meshes, vertices, empty };
}

describe('dynamic geometry system (declarative, reusable)', () => {
  for (const [name, spec] of [['gothic gateway', gothicGateway], ['glass dome', glassDome], ['curved tunnel', curvedTunnel]] as const) {
    it(`builds a ${name} from primitives`, () => {
      expect(validateGeometrySpec(spec)).toEqual([]);
      const root = buildDynamic(spec);
      const s = meshStats(root);
      expect(s.meshes).toBeGreaterThan(0);
      expect(s.vertices).toBeGreaterThan(0);
      expect(s.empty).toBe(false);
    });
  }

  it('composes hierarchically (children + transforms)', () => {
    const spec: GeometrySpec = {
      nodes: [{ primitive: { kind: 'box', size: [1, 1, 1] }, children: [{ primitive: { kind: 'sphere', radius: 0.5 }, position: [0, 1.5, 0] }] }],
    };
    const root = buildDynamic(spec);
    expect(meshStats(root).meshes).toBe(2);
  });

  it('rejects invalid specs (no code, bounded)', () => {
    expect(validateGeometrySpec({ nodes: [{ primitive: { kind: 'box', size: [0, 0, 0] } }] }).length).toBeGreaterThan(0);
    expect(validateGeometrySpec({ nodes: [{ primitive: { kind: 'evil' } }] }).length).toBeGreaterThan(0);
    expect(validateGeometrySpec({ nodes: 'nope' }).length).toBeGreaterThan(0);
  });
});