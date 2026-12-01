/**
 * Real GLB asset instantiation (V3, Phase 3). A `glb.asset` archetype loads an
 * existing openly-licensed GLB (Poly Haven CC0 models under
 * public/assets/photoreal/models) via GLTFLoader and clones it into the world,
 * so retrieved assets affect RENDERED GEOMETRY, not just metadata.
 *
 * The loader is injectable so tests never touch the network/DOM.
 */
import * as THREE from 'three';
import type { Entity } from '../core/types';
import type { ArchetypeFactory, ArchetypeInstance } from './archetypes';

/** Available GLB assets (existing local CC0 Poly Haven models). */
export const GLB_ASSETS: Readonly<Record<string, string>> = {
  'tree_small_02': 'tree_small_02',
  fir_tree_01: 'fir_tree_01',
  shrub_02: 'shrub_02',
  boulder_01: 'boulder_01',
  // Kiln/Holodeck-authored CC0/own assets (offline pipeline, MIT tools).
  aquora: 'aquora',
  cove: 'cove',
};

export interface GltfLike {
  readonly scene: THREE.Object3D;
}
export interface LoaderLike {
  loadAsync(url: string): Promise<GltfLike>;
}

const cache = new Map<string, THREE.Object3D>();

function cloneAsset(source: THREE.Object3D): THREE.Object3D {
  const clone = source.clone(true);
  clone.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) {
      m.castShadow = true;
      m.receiveShadow = true;
    }
  });
  return clone;
}

/**
 * Builds a `glb.asset` archetype. The entity tag `glb:<id>` selects the asset;
 * `wg-dims:a,b` scales it. Loading is async; the clone is added when ready.
 */
export function makeGlbAsset(loader?: LoaderLike): ArchetypeFactory {
  return (entity: Entity): ArchetypeInstance => {
    const id = entity.tags.find((t) => t.startsWith('glb:'))?.slice(4) ?? '';
    const file = GLB_ASSETS[id];
    const body = new THREE.Group();
    const paints: Array<(v: Entity['components']['visual']) => void> = [];
    if (file && loader) {
      const cached = cache.get(file);
      const attach = (obj: THREE.Object3D) => {
        const inst = cloneAsset(obj);
        const [, b] = dimsOf(entity);
        inst.scale.setScalar(b);
        body.add(inst);
      };
      if (cached) attach(cached);
      else
        loader
          .loadAsync(`/assets/photoreal/models/${file}.glb`)
          .then((gltf) => {
            cache.set(file, gltf.scene);
            if (body.parent) attach(gltf.scene); // only if still in the scene
          })
          .catch(() => {
            /* asset unavailable: leave an empty group rather than throwing */
          });
    }
    return { body, applyVisual: (v) => paints.forEach((p) => p(v)) };
  };
}

function dimsOf(entity: Entity): [number, number] {
  const tag = entity.tags.find((t) => t.startsWith('wg-dims:'));
  const parts = tag ? tag.slice(8).split(',').map(Number) : [];
  const a = parts[0];
  const b = parts[1];
  const ok = (n: number | undefined, max: number): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0 && n <= max;
  return [ok(a, 200) ? a : 1, ok(b, 200) ? b : 1];
}