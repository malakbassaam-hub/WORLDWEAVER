import * as THREE from 'three';
import { pbr, setMaxAnisotropy } from '../photoreal/pbr';

/**
 * Shared PBR materials for scene-kit archetypes. Textures are CC0 Poly Haven
 * sets (public/assets/photoreal/textures) and are marked `shared`, so
 * `disposeObject` never frees them while other entities still use them.
 * Materials are cached per (texture, tile, roughness); a recolour clones one
 * (`tinted`) so one entity's tint never leaks into another.
 */
setMaxAnisotropy(8);

const cache = new Map<string, THREE.MeshStandardMaterial>();

function markShared(m: THREE.MeshStandardMaterial): void {
  for (const t of [m.map, m.normalMap, m.roughnessMap, m.aoMap]) if (t) t.userData.shared = true;
}

export function textured(id: string, tile: number, o: { roughness?: number; normal?: number; color?: THREE.ColorRepresentation } = {}): THREE.MeshStandardMaterial {
  const key = `${id}|${tile}|${o.roughness ?? 1}|${o.normal ?? 1}|${o.color ?? ''}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const m = pbr(id, { tile, roughness: o.roughness ?? 1, normalScale: o.normal ?? 1, ...(o.color !== undefined ? { color: o.color } : {}) });
  markShared(m);
  cache.set(key, m);
  return m;
}

export function plain(color: THREE.ColorRepresentation, roughness = 0.75, metalness = 0): THREE.MeshStandardMaterial {
  const key = `plain|${new THREE.Color(color).getHexString()}|${roughness}|${metalness}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const m = new THREE.MeshStandardMaterial({ color, roughness, metalness });
  m.name = `plain-${new THREE.Color(color).getHexString()}`;
  cache.set(key, m);
  return m;
}

/** A private copy of `base` whose colour is multiplied by `hex` (textures stay shared). */
export function tinted(base: THREE.MeshStandardMaterial, hex: string): THREE.MeshStandardMaterial {
  const m = base.clone();
  markShared(m);
  m.color.set(hex);
  return m;
}

export const GLASS = (() => {
  const m = new THREE.MeshStandardMaterial({ color: '#a9c2cf', roughness: 0.06, metalness: 0.35, transparent: true, opacity: 0.72 });
  m.name = 'glass';
  return m;
})();
