/**
 * Shared, reusable helpers for HUMANOVA zone content (2026-11-29).
 *
 * Ported from Kilo's `ux-sprint-1124` (`src/render/architectural-kit.ts`, commit `a80adcf`) —
 * self-contained, no modification to the logic, only the module path. `loadCachedGlb` is the one
 * GLB-loading entry point every zone module below uses: it caches by URL (one network fetch per
 * asset regardless of how many zones reference it) and returns a fresh clone per call so two
 * zones can each own an independent copy for disposal.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export interface MaterialPreset {
  color: number;
  roughness: number;
  metalness: number;
  transparent?: boolean;
  opacity?: number;
  transmission?: number;
}

export const MATERIALS = {
  creamWall: { color: 0xf5f0e6, roughness: 0.7, metalness: 0.02 } satisfies MaterialPreset,
  warmWoodFloor: { color: 0xe8dcc8, roughness: 0.75, metalness: 0.02 } satisfies MaterialPreset,
  beigeUpholstery: { color: 0xd7ccc8, roughness: 0.85, metalness: 0.0 } satisfies MaterialPreset,
  warmWood: { color: 0x8d6e63, roughness: 0.6, metalness: 0.1 } satisfies MaterialPreset,
  glass: { color: 0xffffff, roughness: 0.05, metalness: 0.0, transparent: true, opacity: 0.25, transmission: 0.9 } satisfies MaterialPreset,
  brushedMetal: { color: 0xc9a227, roughness: 0.3, metalness: 0.6 } satisfies MaterialPreset,
  stone: { color: 0xe0d7c6, roughness: 0.5, metalness: 0.1 } satisfies MaterialPreset,
};

export function createMaterial(preset: MaterialPreset): THREE.MeshStandardMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: preset.color,
    roughness: preset.roughness,
    metalness: preset.metalness,
    transparent: preset.transparent,
    opacity: preset.opacity,
    transmission: preset.transmission,
  });
}

export function createWarmInteriorLighting(scene: THREE.Scene): void {
  const hemi = new THREE.HemisphereLight(0xfff8e7, 0xc9a227, 1.0);
  scene.add(hemi);
  const dir = new THREE.DirectionalLight(0xfff2e6, 0.9);
  dir.position.set(5, 10, 5);
  scene.add(dir);
  const warm = new THREE.PointLight(0xffe0b2, 0.6, 10);
  warm.position.set(0, 2.4, 0);
  scene.add(warm);
}

const glbCache = new Map<string, Promise<THREE.Group>>();

export function loadCachedGlb(url: string): Promise<THREE.Group> {
  let promise = glbCache.get(url);
  if (!promise) {
    const loader = new GLTFLoader();
    promise = loader.loadAsync(url).then((gltf) => gltf.scene);
    glbCache.set(url, promise);
  }
  return promise.then((scene) => scene.clone(true));
}

/** Drops a cached GLB's network/parse result so a later load re-fetches it (test/dispose hook). */
export function forgetCachedGlb(url: string): void {
  glbCache.delete(url);
}

export function disposeGroup(group: THREE.Object3D): void {
  group.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.geometry?.dispose();
      if (Array.isArray(mesh.material)) mesh.material.forEach((m) => m.dispose());
      else mesh.material?.dispose();
    }
  });
}
