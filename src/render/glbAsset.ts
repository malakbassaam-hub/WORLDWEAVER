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

/** Available GLB assets (existing local CC0 Poly Haven models). Files live at
 * `models/<id>/<id>.opt.glb`. */
export const GLB_ASSETS: Readonly<Record<string, string>> = {
  'tree_small_02': 'tree_small_02',
  fir_tree_01: 'fir_tree_01',
  pine_tree_01: 'pine_tree_01',
  shrub_02: 'shrub_02',
  boulder_01: 'boulder_01',
  coast_rocks_01: 'coast_rocks_01',
  fern_02: 'fern_02',
  grass_medium_01: 'grass_medium_01',
  street_lamp_01: 'street_lamp_01',
  painted_wooden_bench: 'painted_wooden_bench',
  planter_box_01: 'planter_box_01',
  // Kiln/Holodeck-authored CC0/own assets (offline pipeline, MIT tools).
  aquora: 'aquora',
  cove: 'cove',
};

/** Measured bounds per asset (filled lazily after load). */
export interface AssetBounds {
  readonly size: readonly [number, number, number];
  readonly center: readonly [number, number, number];
}
const boundsCache = new Map<string, AssetBounds>();
export const getAssetBounds = (id: string): AssetBounds | undefined => boundsCache.get(id);

function measure(obj: THREE.Object3D): AssetBounds {
  const box = new THREE.Box3().setFromObject(obj);
  const s = box.getSize(new THREE.Vector3());
  const c = box.getCenter(new THREE.Vector3());
  return { size: [s.x, s.y, s.z], center: [c.x, c.y, c.z] };
}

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
          .loadAsync(`/assets/photoreal/models/${file}/${file}.opt.glb`)
          .then((gltf) => {
            cache.set(file, gltf.scene);
            boundsCache.set(file, measure(gltf.scene));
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