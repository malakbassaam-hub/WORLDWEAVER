import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { GLB_ASSETS, makeGlbAsset } from './glbAsset';
import type { Entity } from '../core/types';

const fakeLoader = () => ({
  loadAsync: async () => ({
    scene: new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: '#888888' })),
  }),
});

const entity = (tags: string[]): Entity => ({ tags }) as unknown as Entity;

describe('glb.asset instantiation (real geometry, mocked loader)', () => {
  it('loads and clones an existing CC0 asset into the world', async () => {
    const factory = makeGlbAsset(fakeLoader());
    const inst = factory(entity(['glb:boulder_01', 'wg-dims:2,2']));
    const parent = new THREE.Group();
    parent.add(inst.body); // body.parent set → the async clone attaches
    await new Promise((r) => setTimeout(r, 0));
    let meshes = 0;
    inst.body.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) meshes++;
    });
    expect(meshes).toBe(1);
    expect(Object.keys(GLB_ASSETS)).toContain('boulder_01');
  });

  it('renders an empty group for an unknown asset (no throw)', () => {
    const inst = makeGlbAsset(fakeLoader())(entity(['glb:does_not_exist']));
    expect(inst.body.children.length).toBe(0);
  });
});