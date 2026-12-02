/**
 * PBR material sets from the CC0 textures in public/assets/photoreal/textures.
 * All geometry in the slice carries UVs in METRES, so `tile` is the real-world
 * size (m) one texture repeat covers.
 */
import * as THREE from 'three';

const BASE = '/assets/photoreal/textures';
const loader = new THREE.TextureLoader();
const cache = new Map<string, THREE.Texture>();
let anisotropy = 8;

export function setMaxAnisotropy(value: number): void {
  anisotropy = Math.max(1, Math.min(16, value));
}

export function texture(id: string, map: 'diff' | 'nor' | 'rough' | 'ao' | 'disp', tile: number, srgb = false): THREE.Texture {
  const key = `${id}/${map}/${tile}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const t = loader.load(`${BASE}/${id}/${map}.jpg`);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1 / tile, 1 / tile);
  t.anisotropy = anisotropy;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  cache.set(key, t);
  return t;
}

export interface PbrOptions {
  readonly tile: number;
  readonly color?: THREE.ColorRepresentation;
  readonly roughness?: number;
  readonly normalScale?: number;
  readonly envMapIntensity?: number;
}

export function pbr(id: string, o: PbrOptions): THREE.MeshStandardMaterial {
  // No AO map: on integrated GPUs texture memory is system RAM, and tiled AO on
  // generated geometry adds little; the shadow map and IBL carry the occlusion.
  const m = new THREE.MeshStandardMaterial({
    map: texture(id, 'diff', o.tile, true),
    normalMap: texture(id, 'nor', o.tile),
    roughnessMap: texture(id, 'rough', o.tile),
    roughness: o.roughness ?? 1,
    metalness: 0,
    color: o.color ?? 0xffffff,
    envMapIntensity: o.envMapIntensity ?? 1,
  });
  const n = o.normalScale ?? 1;
  m.normalScale.set(n, n);
  m.name = id;
  return m;
}

/** Scales a BoxGeometry's UVs so 1 UV unit = 1 metre on every face. */
export function metricBox(w: number, h: number, d: number): THREE.BoxGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  // Face order: +x, -x, +y, -y, +z, -z (4 vertices each).
  const dims: [number, number][] = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) {
    const [su, sv] = dims[f]!;
    for (let k = 0; k < 4; k++) {
      const i = f * 4 + k;
      uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
    }
  }
  g.setAttribute('uv1', uv.clone());
  return g;
}

/** Copies uv to uv1 so aoMap works on generated geometry. */
export function withAoUv<T extends THREE.BufferGeometry>(g: T): T {
  const uv = g.getAttribute('uv');
  if (uv) g.setAttribute('uv1', uv.clone());
  return g;
}
