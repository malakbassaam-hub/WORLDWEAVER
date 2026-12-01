/**
 * Alpine Village architectural archetypes (V1). Reuses the approved procedural
 * construction from Yellow's photoreal module (ported here, read-only source):
 * `buildChalet` / `buildChurch` with CC0 PBR materials. Browser-only (textures);
  * falls back to an empty group in non-DOM tests.
 */
import * as THREE from 'three';
import { hashString } from '../../core/random';
import type { ArchetypeFactory } from '../archetypes';
import { buildChalet, buildChurch } from './buildings';

const HAS_DOM = typeof document !== 'undefined';

export const alpineChalet: ArchetypeFactory = (entity) => {
  const seed = hashString(entity.id);
  const body = new THREE.Group();
  if (HAS_DOM) {
    const g = buildChalet(
      { width: 8, depth: 10, floors: 2, roof: seed % 2 ? 'roofGrey' : 'roofRed', shutter: seed % 3 ? 'shutterGreen' : 'shutterRed', balconies: seed % 2 === 0, seed },
      { planter: null, flower: null },
    );
    body.add(g);
  }
  return { body, applyVisual() {} };
};

export const alpineChurch: ArchetypeFactory = () => {
  const body = new THREE.Group();
  if (HAS_DOM) body.add(buildChurch());
  return { body, applyVisual() {} };
};