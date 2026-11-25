import * as THREE from 'three';
import type { Entity } from '../core/types';
import { metricBox } from '../photoreal/pbr';
import type { ArchetypeFactory, ArchetypeInstance } from './archetypes';
import { GLASS, plain, textured, tinted } from './scenekit-materials';
import { readDims } from './worldgen-archetypes';

/**
 * Recipes for the shared engine's architecture (src/engine): walls with real openings, floor and ceiling
 * slabs, and the accessibility fixtures that no scanned model covers (grab bars, a wall-hung basin, a
 * lowered worktop). They read everything from the entity: size from `wg-dims`, the rest from tags
 *   ph:<height>  ic:#interior  xc:#exterior  ext:f|b|fb  o:<kind>:<at>:<width>:<height>:<sill>  fl:<floor kind>
 * so a saved world rebuilds identically from its entities alone.
 */
const tag = (entity: Entity, prefix: string): string | undefined => entity.tags.find((t) => t.startsWith(prefix))?.slice(prefix.length);
const colorOf = (entity: Entity, prefix: string, fallback: string): string => {
  const v = tag(entity, prefix);
  return v && /^#[0-9a-fA-F]{6}$/.test(v) ? v : fallback;
};

interface Opening {
  readonly kind: 'door' | 'window' | 'archway';
  readonly at: number;
  readonly width: number;
  readonly height: number;
  readonly sill: number;
}
function openingsOf(entity: Entity): Opening[] {
  const out: Opening[] = [];
  for (const t of entity.tags) {
    const p = t.split(':');
    if (p[0] !== 'o' || p.length !== 6) continue;
    const [kind, at, width, height, sill] = [p[1], Number(p[2]), Number(p[3]), Number(p[4]), Number(p[5])];
    if ((kind !== 'door' && kind !== 'window' && kind !== 'archway') || ![at, width, height, sill].every(Number.isFinite) || width <= 0 || height <= 0) continue;
    out.push({ kind, at, width, height, sill });
  }
  return out.sort((a, b) => a.at - b.at);
}

const FOOT = 0.4;
const BASE = -0.004;

/** Elevation of the wall: a slab with rectangular holes, centred on the wall's local origin. */
function wallShape(length: number, height: number, openings: readonly Opening[], grow = 0): THREE.Shape {
  const s = new THREE.Shape();
  const x0 = -length / 2 - grow;
  const x1 = length / 2 + grow;
  s.moveTo(x0, -FOOT);
  s.lineTo(x1, -FOOT);
  s.lineTo(x1, height + grow);
  s.lineTo(x0, height + grow);
  s.lineTo(x0, -FOOT);
  for (const o of openings) {
    const y0 = o.kind === 'window' ? o.sill : BASE;
    const y1 = Math.min(o.sill + o.height, height - 0.05);
    const hole = new THREE.Path();
    hole.moveTo(o.at - o.width / 2, y0);
    hole.lineTo(o.at - o.width / 2, y1);
    hole.lineTo(o.at + o.width / 2, y1);
    hole.lineTo(o.at + o.width / 2, y0);
    hole.lineTo(o.at - o.width / 2, y0);
    s.holes.push(hole);
  }
  return s;
}

function extrude(shape: THREE.Shape, depth: number, z: number): THREE.ExtrudeGeometry {
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 1 });
  g.translate(0, 0, z);
  return g;
}

const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, shadow = true): THREE.Mesh => {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = shadow;
  m.receiveShadow = true;
  return m;
};

const TRIM = plain('#f4f2ed', 0.5);
const DOOR = plain('#d9c3a3', 0.55);
const SKIRT = plain('#f7f5f0', 0.5);

function pwall(): ArchetypeFactory {
  return (entity): ArchetypeInstance => {
    const [length, thickness] = readDims(entity, [3, 0.15]);
    const height = Number(tag(entity, 'ph:')) || 2.7;
    const openings = openingsOf(entity);
    const ext = tag(entity, 'ext:') ?? '';
    const g = new THREE.Group();

    // Plain painted plaster: the scanned plaster textures are dark and read as dirt once tinted.
    const inner = tinted(plain('#ffffff', 0.92), colorOf(entity, 'ic:', '#f3efe6'));
    const outer = tinted(plain('#ffffff', 0.95), colorOf(entity, 'xc:', '#e6dccb'));
    const shape = wallShape(length, height, openings);
    g.add(mesh(extrude(shape, thickness, -thickness / 2), inner, 0, 0, 0));
    // exterior cladding: a thin skin over the outside face, with the same holes
    const skin = 0.03;
    if (ext.includes('f')) g.add(mesh(extrude(shape, skin, thickness / 2), outer, 0, 0, 0));
    if (ext.includes('b')) g.add(mesh(extrude(shape, skin, -thickness / 2 - skin), outer, 0, 0, 0));

    // swing the door leaf towards the room: back when the front face is outdoors
    const swing = ext === 'f' ? -1 : 1;
    for (const o of openings) {
      const a0 = o.at - o.width / 2;
      const a1 = o.at + o.width / 2;
      const depth = thickness + 0.02;
      if (o.kind === 'window') {
        const top = o.sill + o.height;
        const frameT = 0.05;
        g.add(mesh(new THREE.BoxGeometry(o.width + 0.04, frameT, depth), TRIM, o.at, o.sill + frameT / 2 - 0.005, 0));
        g.add(mesh(new THREE.BoxGeometry(o.width + 0.04, frameT, depth), TRIM, o.at, top - frameT / 2 + 0.005, 0));
        g.add(mesh(new THREE.BoxGeometry(frameT, o.height, depth), TRIM, a0 + frameT / 2 - 0.005, o.sill + o.height / 2, 0));
        g.add(mesh(new THREE.BoxGeometry(frameT, o.height, depth), TRIM, a1 - frameT / 2 + 0.005, o.sill + o.height / 2, 0));
        if (o.width > 1.1) g.add(mesh(new THREE.BoxGeometry(0.035, o.height, 0.05), TRIM, o.at, o.sill + o.height / 2, 0));
        const glass = new THREE.Mesh(new THREE.PlaneGeometry(o.width - 0.05, o.height - 0.05), GLASS);
        glass.position.set(o.at, o.sill + o.height / 2, 0);
        g.add(glass);
        // sill board, standing proud on the inside face
        g.add(mesh(new THREE.BoxGeometry(o.width + 0.12, 0.03, thickness + 0.1), TRIM, o.at, o.sill - 0.012, 0));
      } else {
        const top = o.sill + o.height;
        g.add(mesh(new THREE.BoxGeometry(o.width + 0.08, 0.06, depth), TRIM, o.at, top + 0.01, 0));
        g.add(mesh(new THREE.BoxGeometry(0.05, o.height + 0.03, depth), TRIM, a0 - 0.02, o.sill + o.height / 2, 0));
        g.add(mesh(new THREE.BoxGeometry(0.05, o.height + 0.03, depth), TRIM, a1 + 0.02, o.sill + o.height / 2, 0));
        if (o.kind === 'door') {
          const leafW = o.width - 0.08;
          const leaf = mesh(new THREE.BoxGeometry(0.04, o.height - 0.05, leafW), DOOR, a0 + 0.02, (o.height - 0.05) / 2, swing * (thickness / 2 + leafW / 2 + 0.01));
          g.add(leaf);
          g.add(mesh(new THREE.SphereGeometry(0.03, 8, 6), plain('#b9b6ae', 0.3, 0.8), a0 + 0.045, 1.0, swing * (thickness / 2 + leafW - 0.06)));
        }
      }
    }

    // skirting boards on the faces that look into a room, interrupted at doorways and archways
    const spans: [number, number][] = [];
    let cursor = -length / 2;
    for (const o of openings) {
      if (o.kind === 'window') continue;
      spans.push([cursor, o.at - o.width / 2 - 0.02]);
      cursor = o.at + o.width / 2 + 0.02;
    }
    spans.push([cursor, length / 2]);
    for (const [p, q] of spans) {
      if (q - p < 0.05) continue;
      if (!ext.includes('f')) g.add(mesh(new THREE.BoxGeometry(q - p, 0.1, 0.012), SKIRT, (p + q) / 2, 0.05, thickness / 2 + 0.006, false));
      if (!ext.includes('b')) g.add(mesh(new THREE.BoxGeometry(q - p, 0.1, 0.012), SKIRT, (p + q) / 2, 0.05, -thickness / 2 - 0.006, false));
    }
    return {
      body: g,
      applyVisual(v) {
        const base = (inner.userData.baseColor as THREE.Color | undefined) ?? (inner.userData.baseColor = inner.color.clone());
        inner.color.copy(base).multiply(new THREE.Color(v.color));
      },
    };
  };
}

function floorMaterial(kind: string): THREE.Material {
  switch (kind) {
    case 'tile':
      return textured('floor_tiles_06', 2.0, { roughness: 0.5, color: '#e9e4da' });
    case 'concrete':
      return textured('concrete_floor_01', 2.6, { roughness: 0.6, color: '#cfcac1' });
    case 'softmat':
      return plain('#8cc3d4', 0.85);
    default:
      return textured('wood_floor', 2.2, { roughness: 0.62 });
  }
}

function slab(): ArchetypeFactory {
  return (entity): ArchetypeInstance => {
    const [w, d] = readDims(entity, [4, 4]);
    const height = Number(tag(entity, 'ph:')) || 2.7;
    const g = new THREE.Group();
    // The floor top sits 4 cm above the ground plane so the two never share a depth (that z-fighting showed as green patches).
    g.add(mesh(metricBox(w, 0.1, d), floorMaterial(tag(entity, 'fl:') ?? 'oak'), 0, -0.01, 0, false));
    // The ceiling is a downward-facing plane. Unlit, so the outdoor image-based light (green from the grass
    // below) cannot tint it; it is kept slightly darker than the walls so rooms read as enclosed.
    const ceilMat = new THREE.MeshBasicMaterial({ color: '#e4e1da', name: 'ceiling' });
    const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(w, d), ceilMat);
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.set(0, height, 0);
    g.add(ceiling);
    const lightAnchor = new THREE.Object3D();
    lightAnchor.position.set(0, height - 0.35, 0);
    g.add(lightAnchor);
    return {
      body: g,
      lightAnchor,
      applyVisual() {
        /* the glow colour drives the room light only */
      },
    };
  };
}

// ---- accessibility fixtures ------------------------------------------------------------------
const STEEL = plain('#c9ced3', 0.28, 0.85);
const CERAMIC = plain('#f6f7f8', 0.22);

function grabBar(): ArchetypeFactory {
  return (): ArchetypeInstance => {
    const g = new THREE.Group();
    const bar = mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.8, 12), STEEL, 0, 0.025, 0.012);
    bar.rotation.z = Math.PI / 2;
    g.add(bar);
    for (const x of [-0.34, 0.34]) {
      const stub = mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.045, 8), STEEL, x, 0.025, -0.012);
      stub.rotation.x = Math.PI / 2;
      g.add(stub);
      g.add(mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.008, 12), STEEL, x, 0.025, -0.034).rotateX(Math.PI / 2));
    }
    return { body: g, applyVisual() {} };
  };
}

function wallBasin(): ArchetypeFactory {
  return (): ArchetypeInstance => {
    const g = new THREE.Group();
    // wall-hung basin: no cupboard below, so a wheelchair user can roll under it
    g.add(mesh(metricBox(0.6, 0.12, 0.46), CERAMIC, 0, 0.73, -0.02));
    g.add(mesh(metricBox(0.44, 0.02, 0.32), plain('#dfe3e6', 0.15), 0, 0.795, -0.0));
    g.add(mesh(metricBox(0.5, 0.35, 0.04), plain('#e5e2db', 0.7), 0, 0.97 + 0.15, -0.23, false));
    const spout = mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.14, 10), STEEL, 0, 0.88, -0.14);
    g.add(spout);
    g.add(mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.08, 10), STEEL, 0, 0.93, -0.1).rotateX(Math.PI / 2));
    // waste trap against the wall
    g.add(mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.3, 10), STEEL, 0, 0.55, -0.2));
    const mirror = mesh(metricBox(0.6, 0.7, 0.015), plain('#cfe0e8', 0.05, 0.9), 0, 1.35, -0.245, false);
    g.add(mirror);
    return { body: g, applyVisual() {} };
  };
}

function loweredWorktop(): ArchetypeFactory {
  return (): ArchetypeInstance => {
    const g = new THREE.Group();
    const top = plain('#59606a', 0.38);
    const [w, d] = [1.2, 0.62];
    g.add(mesh(metricBox(w, 0.04, d), top, 0, 0.76, 0));
    g.add(mesh(metricBox(w, 0.03, 0.02), plain('#2c3036', 0.5), 0, 0.745, d / 2 - 0.01));
    // two wall brackets, nothing underneath: knee space for a seated user
    for (const x of [-0.5, 0.5]) g.add(mesh(metricBox(0.04, 0.04, d - 0.06), STEEL, x, 0.7, -0.01, false));
    g.add(mesh(metricBox(w, 0.5, 0.025), plain('#e9e6df', 0.7), 0, 1.05, -d / 2 + 0.013, false));
    // inset sink and tap
    g.add(mesh(metricBox(0.45, 0.012, 0.36), STEEL, -0.2, 0.782, 0.02, false));
    g.add(mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.22, 10), STEEL, -0.2, 0.89, -0.2));
    return { body: g, applyVisual() {} };
  };
}

export const ENGINE_ARCHETYPES: Readonly<Record<string, ArchetypeFactory>> = {
  pwall: pwall(),
  slab: slab(),
  'grab-bar': grabBar(),
  'wall-basin': wallBasin(),
  'lowered-worktop': loweredWorktop(),
};
