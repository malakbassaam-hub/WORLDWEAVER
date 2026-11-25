import * as THREE from 'three';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';

/**
 * Image-based daylight for realistic scenes: the CC0 Poly Haven "alps_field"
 * HDRI (2k, 6 MB, already deployed for the Alpine Village) is filtered once
 * into a PMREM cube and used as `scene.environment`, which gives PBR
 * materials, glass and plaster natural sky/ground bounce light.
 *
 * Loaded lazily, only when a realistic scene is on screen, and cached per
 * WebGL renderer. Returns null when the file cannot be loaded (the scene then
 * keeps the studio's sun and hemisphere light; it never fails the render).
 */
const HDRI_URL = '/assets/photoreal/hdri/alps_field_2k.hdr';
const cache = new WeakMap<THREE.WebGLRenderer, Promise<THREE.Texture | null>>();

export function loadDaylightIbl(renderer: THREE.WebGLRenderer): Promise<THREE.Texture | null> {
  const hit = cache.get(renderer);
  if (hit) return hit;
  const p = new HDRLoader()
    .loadAsync(HDRI_URL)
    .then((hdr) => {
      hdr.mapping = THREE.EquirectangularReflectionMapping;
      const pmrem = new THREE.PMREMGenerator(renderer);
      const target = pmrem.fromEquirectangular(hdr);
      hdr.dispose();
      pmrem.dispose();
      target.texture.userData.shared = true;
      return target.texture;
    })
    .catch((e: unknown) => {
      console.warn('[scenekit] daylight HDRI could not be loaded; using studio lighting only', e);
      return null;
    });
  cache.set(renderer, p);
  return p;
}

/** Forgets the cached texture (after a WebGL context loss its GPU data is gone). */
export function forgetDaylightIbl(renderer: THREE.WebGLRenderer): void {
  cache.delete(renderer);
}
