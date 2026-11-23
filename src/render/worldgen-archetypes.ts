import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createRng, hashString } from '../core/random';
import type { Entity, VisualComponent } from '../core/types';
import { STRUCTURE_DEFS } from '../worldgen/catalog';
import type { StructureKind } from '../worldgen/types';
import type { ArchetypeFactory, ArchetypeInstance } from './archetypes';

/**
 * Procedural recipes for WorldGen entities (`wg.*` archetypes, produced by
 * `blueprintToEvents(bp, { archetypes: 'semantic' })`).
 *
 * Sizes are real world units: structures use the same STRUCTURE_DEFS table the
 * planners and validator use; bridges and vegetation read a `wg-dims:a,b` tag.
 * Geometry is deterministic per entity id. Each recipe merges its parts into a
 * few meshes so a generated world costs a bounded number of draw calls.
 * `applyVisual` recolours the main material, so Inspector colour and glow edits
 * work on generated objects like on any other entity.
 */

type Paint = (v: VisualComponent) => void;

function make(body: THREE.Object3D, paints: Paint[], extra: Partial<Pick<ArchetypeInstance, 'tick' | 'lightAnchor'>> = {}): ArchetypeInstance {
  return { body, ...extra, applyVisual: (v) => paints.forEach((p) => p(v)) };
}

/** Parses `wg-dims:a,b`; falls back to the defaults for anything missing or invalid. */
export function readDims(entity: Entity, defaults: readonly [number, number]): [number, number] {
  const tag = entity.tags.find((t) => t.startsWith('wg-dims:'));
  const parts = tag ? tag.slice('wg-dims:'.length).split(',').map(Number) : [];
  const a = parts[0];
  const b = parts[1];
  const ok = (n: number | undefined, max: number): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0 && n <= max;
  return [ok(a, 200) ? a : defaults[0], ok(b, 200) ? b : defaults[1]];
}

/** Merges geometries (each already transformed) into one mesh with a shared material. */
function merged(parts: THREE.BufferGeometry[], material: THREE.Material, shadow = true): THREE.Mesh {
  const nonIndexed = parts.map((g) => (g.index ? g.toNonIndexed() : g));
  const geometry = mergeGeometries(nonIndexed, false) ?? new THREE.BufferGeometry();
  for (const g of parts) g.dispose();
  for (const g of nonIndexed) g.dispose();
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = shadow;
  mesh.receiveShadow = true;
  return mesh;
}

const at = (g: THREE.BufferGeometry, x: number, y: number, z: number, ry = 0): THREE.BufferGeometry => {
  if (ry !== 0) g.rotateY(ry);
  return g.translate(x, y, z);
};

function standard(color = '#cccccc', flat = true): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0.05, flatShading: flat });
}

/** Main material follows the entity colour; accent material follows its glow. */
function paintable(main: THREE.MeshStandardMaterial, accent: THREE.MeshStandardMaterial | null, paints: Paint[], glowFloor = 0): void {
  paints.push((v) => {
    main.color.set(v.color);
    if (accent) {
      accent.emissive.set(v.emissive);
      accent.emissiveIntensity = glowFloor + v.emissiveIntensity * 0.8;
    }
  });
}

// ---------------------------------------------------------------------------
// Structures
// ---------------------------------------------------------------------------

function structure(kind: StructureKind, build: (f: number, h: number, rng: ReturnType<typeof createRng>, main: THREE.MeshStandardMaterial, accent: THREE.MeshStandardMaterial, body: THREE.Group) => Partial<Pick<ArchetypeInstance, 'tick' | 'lightAnchor'>> | void): ArchetypeFactory {
  return (entity) => {
    const def = STRUCTURE_DEFS[kind];
    const rng = createRng(hashString(entity.id));
    const body = new THREE.Group();
    const main = standard();
    const accent = standard('#3a3a44');
    const paints: Paint[] = [];
    paintable(main, accent, paints);
    const extra = build(def.footprint, def.height, rng, main, accent, body) ?? {};
    return make(body, paints, extra);
  };
}

const roofMaterial = () => standard('#7a3b2e');

const lighthouse = structure('lighthouse', (f, h, _rng, main, accent, body) => {
  const towerH = h * 0.78;
  body.add(merged([new THREE.CylinderGeometry(f * 0.9, f, 1.2, 12).translate(0, 0.6, 0), new THREE.CylinderGeometry(f * 0.48, f * 0.72, towerH, 12).translate(0, 1.2 + towerH / 2, 0)], main));
  // Two painted bands carry the accent (glow) colour.
  const bands = [0.3, 0.62].map((k) => {
    const r = f * (0.72 - 0.24 * k) + 0.04;
    return new THREE.CylinderGeometry(r, r, towerH * 0.08, 12).translate(0, 1.2 + towerH * k, 0);
  });
  body.add(merged(bands, accent));
  const lampY = 1.2 + towerH;
  const lamp = new THREE.MeshStandardMaterial({ color: '#fff4cf', emissive: '#ffe9a8', emissiveIntensity: 2.2, roughness: 0.2 });
  body.add(merged([new THREE.CylinderGeometry(f * 0.42, f * 0.42, h * 0.1, 10).translate(0, lampY + h * 0.05, 0)], lamp, false));
  body.add(merged([new THREE.ConeGeometry(f * 0.55, h * 0.12, 10).translate(0, lampY + h * 0.1 + h * 0.06, 0)], roofMaterial()));
  const anchor = new THREE.Object3D();
  anchor.position.y = lampY + h * 0.05;
  body.add(anchor);
  return { lightAnchor: anchor };
});

const castle = structure('castle', (f, h, rng, main, accent, body) => {
  const keepW = f * 0.8;
  const keepH = h * 0.55;
  const wallR = f * 0.92;
  const parts: THREE.BufferGeometry[] = [new THREE.BoxGeometry(keepW, keepH, keepW).translate(0, keepH / 2, 0)];
  const towers: THREE.BufferGeometry[] = [];
  const roofs: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    const x = Math.cos(a) * wallR;
    const z = Math.sin(a) * wallR;
    const th = h * (0.42 + rng.range(0, 0.08));
    towers.push(new THREE.CylinderGeometry(f * 0.16, f * 0.18, th, 10).translate(x, th / 2, z));
    roofs.push(new THREE.ConeGeometry(f * 0.21, h * 0.14, 10).translate(x, th + h * 0.07, z));
    // Curtain wall to the next tower.
    const b = a + Math.PI / 2;
    const nx = Math.cos(b) * wallR;
    const nz = Math.sin(b) * wallR;
    const len = Math.hypot(nx - x, nz - z);
    parts.push(at(new THREE.BoxGeometry(len, h * 0.22, f * 0.1), (x + nx) / 2, h * 0.11, (z + nz) / 2, -Math.atan2(nz - z, nx - x)));
  }
  body.add(merged([...parts, ...towers], main));
  body.add(merged(roofs, roofMaterial()));
  body.add(merged([new THREE.ConeGeometry(keepW * 0.75, h * 0.2, 4).rotateY(Math.PI / 4).translate(0, keepH + h * 0.1, 0)], accent));
});

const tower = structure('tower', (f, h, _rng, main, accent, body) => {
  body.add(merged([new THREE.CylinderGeometry(f * 0.62, f * 0.8, h * 0.82, 10).translate(0, h * 0.41, 0)], main));
  body.add(merged([new THREE.ConeGeometry(f * 0.8, h * 0.2, 10).translate(0, h * 0.82 + h * 0.1, 0)], accent));
});

const temple = structure('temple', (f, h, _rng, main, accent, body) => {
  const steps = [0, 1, 2].map((i) => new THREE.BoxGeometry(f * (1.9 - i * 0.28), h * 0.06, f * (1.5 - i * 0.22)).translate(0, h * 0.03 + i * h * 0.06, 0));
  const top = h * 0.18;
  const cols: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 6; i++) {
    for (const s of [-1, 1]) cols.push(new THREE.CylinderGeometry(f * 0.07, f * 0.08, h * 0.5, 8).translate(-f * 0.6 + i * f * 0.24, top + h * 0.25, s * f * 0.45));
  }
  body.add(merged([...steps, ...cols, new THREE.BoxGeometry(f * 1.4, h * 0.06, f * 1.06).translate(0, top + h * 0.53, 0)], main));
  body.add(merged([new THREE.CylinderGeometry(0.01, f * 0.78, h * 0.2, 4, 1).rotateY(Math.PI / 4).scale(1, 1, 0.75).translate(0, top + h * 0.66, 0)], accent));
});

const house = structure('house', (f, h, rng, main, accent, body) => {
  const w = f * 1.3;
  const d = f * (0.95 + rng.range(0, 0.25));
  const wallH = h * 0.55;
  body.add(merged([new THREE.BoxGeometry(w, wallH, d).translate(0, wallH / 2, 0)], main));
  const roof = new THREE.CylinderGeometry(0.01, d * 0.78, h * 0.45, 4, 1).rotateY(Math.PI / 4).scale(w / d, 1, 1).translate(0, wallH + h * 0.225, 0);
  body.add(merged([roof], roofMaterial()));
  // A lit window carries the glow colour (bright at night when glow is high).
  body.add(merged([new THREE.BoxGeometry(w * 0.22, wallH * 0.3, 0.06).translate(0, wallH * 0.5, d / 2 + 0.03)], accent, false));
});

const ruins = structure('ruins', (f, h, rng, main, _accent, body) => {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + rng.range(-0.2, 0.2);
    const ch = h * rng.range(0.25, 1);
    parts.push(new THREE.CylinderGeometry(f * 0.1, f * 0.12, ch, 7).translate(Math.cos(a) * f * 0.7, ch / 2, Math.sin(a) * f * 0.7));
  }
  for (let i = 0; i < 6; i++) {
    const s = f * rng.range(0.12, 0.25);
    parts.push(at(new THREE.BoxGeometry(s, s * 0.6, s), rng.range(-f * 0.6, f * 0.6), s * 0.3, rng.range(-f * 0.6, f * 0.6), rng.range(0, Math.PI)));
  }
  body.add(merged(parts, main));
});

const windmill = structure('windmill', (f, h, _rng, main, accent, body) => {
  const bodyH = h * 0.7;
  body.add(merged([new THREE.CylinderGeometry(f * 0.42, f * 0.62, bodyH, 10).translate(0, bodyH / 2, 0)], main));
  body.add(merged([new THREE.ConeGeometry(f * 0.5, h * 0.14, 10).translate(0, bodyH + h * 0.07, 0)], roofMaterial()));
  const hub = new THREE.Group();
  hub.position.set(f * 0.55, bodyH * 0.9, 0);
  const sails = [0, 1, 2, 3].map((i) => new THREE.BoxGeometry(0.12, h * 0.42, f * 0.32).translate(0, h * 0.21, 0).rotateX((i * Math.PI) / 2));
  hub.add(merged(sails, accent));
  body.add(hub);
  return { tick: (t: number) => (hub.rotation.x = t * 0.6) };
});

const monument = structure('monument', (f, h, _rng, main, accent, body) => {
  body.add(merged([new THREE.BoxGeometry(f * 1.1, h * 0.06, f * 1.1).translate(0, h * 0.03, 0), new THREE.CylinderGeometry(f * 0.2, f * 0.32, h * 0.82, 4).rotateY(Math.PI / 4).translate(0, h * 0.47, 0)], main));
  body.add(merged([new THREE.ConeGeometry(f * 0.28, h * 0.12, 4).rotateY(Math.PI / 4).translate(0, h * 0.94, 0)], accent));
});

// ---------------------------------------------------------------------------
// Bridge: deck along local +x, centred on the entity position (deck height).
// ---------------------------------------------------------------------------

const bridge: ArchetypeFactory = (entity) => {
  const [length, width] = readDims(entity, [12, 3]);
  const body = new THREE.Group();
  const main = standard('#8a7a62');
  const paints: Paint[] = [];
  paintable(main, null, paints);
  const rails = [-1, 1].map((s) => new THREE.BoxGeometry(length, 0.6, 0.15).translate(0, 0.45, (s * width) / 2));
  const posts: THREE.BufferGeometry[] = [];
  const n = Math.max(2, Math.round(length / 3));
  for (let i = 0; i <= n; i++) for (const s of [-1, 1]) posts.push(new THREE.BoxGeometry(0.2, 0.9, 0.2).translate(-length / 2 + (i * length) / n, 0.3, (s * width) / 2));
  const abutments = [-1, 1].map((s) => new THREE.BoxGeometry(1.4, 2.4, width + 0.6).translate((s * length) / 2, -1.1, 0));
  body.add(merged([new THREE.BoxGeometry(length, 0.35, width).translate(0, -0.17, 0), ...rails, ...posts, ...abutments], main));
  return make(body, paints);
};

// ---------------------------------------------------------------------------
// Vegetation clusters: `wg-dims:<radius>,<count>`, species from tags.
// ---------------------------------------------------------------------------

const CONIFERS = new Set(['spruce', 'pine']);
const PALMS = new Set(['palm', 'date-palm']);

function scatter(entity: Entity, radius: number, count: number): { x: number; z: number; s: number }[] {
  const rng = createRng(hashString(entity.id) ^ 0x7ee5);
  const n = Math.max(3, Math.min(14, Math.round(count / 6)));
  const out: { x: number; z: number; s: number }[] = [];
  for (let i = 0; i < n; i++) {
    // Sunflower layout keeps instances spread out without overlap checks.
    const r = radius * 0.85 * Math.sqrt((i + 0.5) / n);
    const a = i * 2.39996 + rng.range(-0.3, 0.3);
    out.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, s: rng.range(0.75, 1.25) });
  }
  return out;
}

function vegetation(kind: 'tree' | 'shrub' | 'flower' | 'cactus' | 'grass'): ArchetypeFactory {
  return (entity) => {
    const [radius, count] = readDims(entity, [5, 30]);
    const species = entity.tags.find((t) => CONIFERS.has(t) || PALMS.has(t)) ?? '';
    const spots = scatter(entity, radius, count);
    const body = new THREE.Group();
    const foliage = standard('#3f7a3a');
    const paints: Paint[] = [];
    paintable(foliage, null, paints);
    const trunk = standard('#5a4030');
    const leaves: THREE.BufferGeometry[] = [];
    const wood: THREE.BufferGeometry[] = [];
    for (const { x, z, s } of spots) {
      if (kind === 'tree' && CONIFERS.has(species)) {
        wood.push(new THREE.CylinderGeometry(0.18 * s, 0.25 * s, 1.6 * s, 6).translate(x, 0.8 * s, z));
        leaves.push(new THREE.ConeGeometry(1.5 * s, 4.2 * s, 7).translate(x, 3.4 * s, z), new THREE.ConeGeometry(1.1 * s, 3 * s, 7).translate(x, 4.9 * s, z));
      } else if (kind === 'tree' && PALMS.has(species)) {
        wood.push(new THREE.CylinderGeometry(0.16 * s, 0.24 * s, 4.6 * s, 6).translate(x, 2.3 * s, z));
        leaves.push(new THREE.SphereGeometry(1.5 * s, 7, 4).scale(1.3, 0.35, 1.3).translate(x, 4.7 * s, z));
      } else if (kind === 'tree') {
        wood.push(new THREE.CylinderGeometry(0.2 * s, 0.3 * s, 2.2 * s, 6).translate(x, 1.1 * s, z));
        leaves.push(new THREE.IcosahedronGeometry(1.7 * s, 0).translate(x, 3.3 * s, z));
      } else if (kind === 'cactus') {
        leaves.push(new THREE.CylinderGeometry(0.3 * s, 0.35 * s, 2.4 * s, 7).translate(x, 1.2 * s, z), new THREE.CylinderGeometry(0.18 * s, 0.18 * s, 0.9 * s, 6).translate(x + 0.45 * s, 1.4 * s, z));
      } else if (kind === 'flower') {
        leaves.push(new THREE.IcosahedronGeometry(0.28 * s, 0).translate(x, 0.35 * s, z), new THREE.IcosahedronGeometry(0.22 * s, 0).translate(x + 0.5, 0.3 * s, z + 0.3));
      } else if (kind === 'grass') {
        leaves.push(new THREE.ConeGeometry(0.35 * s, 1.1 * s, 4).translate(x, 0.55 * s, z));
      } else {
        leaves.push(new THREE.IcosahedronGeometry(0.8 * s, 0).scale(1, 0.7, 1).translate(x, 0.55 * s, z));
      }
    }
    if (leaves.length) body.add(merged(leaves, foliage));
    if (wood.length) body.add(merged(wood, trunk));
    return make(body, paints);
  };
}

// ---------------------------------------------------------------------------
// Character: a small figure with a glow that follows the entity's emissive.
// ---------------------------------------------------------------------------

const character: ArchetypeFactory = () => {
  const body = new THREE.Group();
  const main = standard('#c8b49a', false);
  const glow = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.4 });
  const paints: Paint[] = [];
  paintable(main, glow, paints, 0.2);
  body.add(merged([new THREE.CapsuleGeometry(0.35, 0.9, 4, 8).translate(0, 0.8, 0)], main));
  body.add(merged([new THREE.SphereGeometry(0.28, 10, 8).translate(0, 1.65, 0)], glow));
  return make(body, paints);
};

export const WORLDGEN_ARCHETYPES: Readonly<Record<string, ArchetypeFactory>> = {
  'wg.lighthouse': lighthouse,
  'wg.castle': castle,
  'wg.tower': tower,
  'wg.temple': temple,
  'wg.house': house,
  'wg.ruins': ruins,
  'wg.windmill': windmill,
  'wg.monument': monument,
  'wg.bridge': bridge,
  'wg.vegetation.tree': vegetation('tree'),
  'wg.vegetation.shrub': vegetation('shrub'),
  'wg.vegetation.flower': vegetation('flower'),
  'wg.vegetation.cactus': vegetation('cactus'),
  'wg.vegetation.grass': vegetation('grass'),
  'wg.character': character,
};
