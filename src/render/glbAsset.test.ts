import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { GLB_ASSETS, getAssetBounds, makeGlbAsset } from './glbAsset';
import type { Entity } from '../core/types';

const fakeLoader = (seen: string[]) => ({
  loadAsync: async (url: string) => {
    seen.push(url);
    return { scene: new THREE.Mesh(new THREE.BoxGeometry(2, 3, 4), new THREE.MeshStandardMaterial({ color: '#888888' })) };
  },
});

const entity = (tags: string[]): Entity => ({ tags }) as unknown as Entity;

describe('glb.asset instantiation (real geometry, mocked loader)', () => {
  it('loads the .opt.glb path, clones it, and measures bounds', async () => {
    const seen: string[] = [];
    const inst = makeGlbAsset(fakeLoader(seen))(entity(['glb:boulder_01', 'wg-dims:2,2']));
    const parent = new THREE.Group();
    parent.add(inst.body); // body.parent set → the async clone attaches
    await new Promise((r) => setTimeout(r, 0));
    expect(seen[0]).toBe('/assets/photoreal/models/boulder_01/boulder_01.opt.glb');
    let meshes = 0;
    inst.body.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) meshes++;
    });
    expect(meshes).toBe(1);
    expect(getAssetBounds('boulder_01')).toMatchObject({ size: [2, 3, 4] });
    expect(Object.keys(GLB_ASSETS)).toContain('fir_tree_01');
  });

  it('renders an empty group for an unknown asset (no throw)', () => {
    const inst = makeGlbAsset(fakeLoader([]))(entity(['glb:does_not_exist']));
    expect(inst.body.children.length).toBe(0);
  });
});