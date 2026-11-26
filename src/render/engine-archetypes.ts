import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Entity } from '../core/types';
import { metricBox } from '../photoreal/pbr';
import * as museum from './kilo/museum-equipment';
import * as medical from './kilo/medical-equipment';
import * as possibilityLab from './kilo/possibility-lab-components';
import { hashString } from '../core/random';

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

const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material | THREE.Material[], x: number, y: number, z: number, shadow = true): THREE.Mesh => {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = shadow;
  m.receiveShadow = true;
  return m;
};

// Trim is unlit cream: lit, the underside of a door head or window head picked up the green ground bounce (olive stripe).
const TRIM = new THREE.MeshBasicMaterial({ color: '#ebe8e0', name: 'trim' });
const REVEAL = new THREE.MeshBasicMaterial({ color: '#d9d5cb', name: 'reveal' });
const DOOR = plain('#d9c3a3', 0.55);
const SKIRT = plain('#f7f5f0', 0.5);

/**
 * A floor-to-ceiling glazed curtain wall: a slim frame, mullions every ~1.4 m, glass panes in between.
 * Doors still cut a true opening through it (the door leaf needs a solid jamb), so glazing and door
 * openings share the same wall; window openings are redundant on a glass wall and are skipped.
 */
function glassWall(length: number, height: number, thickness: number, openings: readonly Opening[]): THREE.Group {
  const g = new THREE.Group();
  const frameT = 0.06;
  const frame = TRIM;
  const doors = openings.filter((o) => o.kind === 'door' || o.kind === 'archway');
  g.add(mesh(new THREE.BoxGeometry(length, frameT, thickness), frame, 0, frameT / 2, 0));
  g.add(mesh(new THREE.BoxGeometry(length, frameT, thickness), frame, 0, height - frameT / 2, 0));
  g.add(mesh(new THREE.BoxGeometry(frameT, height, thickness), frame, -length / 2 + frameT / 2, height / 2, 0));
  g.add(mesh(new THREE.BoxGeometry(frameT, height, thickness), frame, length / 2 - frameT / 2, height / 2, 0));
  const inDoor = (x: number) => doors.some((o) => x > o.at - o.width / 2 - 0.1 && x < o.at + o.width / 2 + 0.1);
  const bayWidth = 1.4;
  const bays = Math.max(1, Math.round((length - frameT) / bayWidth));
  const cuts = [-length / 2, ...Array.from({ length: bays - 1 }, (_, i) => -length / 2 + ((i + 1) * (length - frameT)) / bays), length / 2];
  for (let i = 0; i < cuts.length - 1; i++) {
    const x0 = cuts[i]! + (i === 0 ? frameT : frameT / 2);
    const x1 = cuts[i + 1]! - (i === cuts.length - 2 ? frameT : frameT / 2);
    const mid = (x0 + x1) / 2;
    if (inDoor(mid)) continue; // a doorway interrupts the glass; the door opening's own frame covers it
    if (i > 0) g.add(mesh(new THREE.BoxGeometry(frameT, height - 2 * frameT, thickness), frame, x0 - frameT / 2, height / 2, 0));
    const w = x1 - x0;
    if (w < 0.1) continue;
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.02, height - 2 * frameT - 0.02), GLASS);
    pane.position.set(mid, height / 2, 0);
    g.add(pane);
  }
  for (const o of doors) {
    const a0 = o.at - o.width / 2;
    const a1 = o.at + o.width / 2;
    g.add(mesh(new THREE.BoxGeometry(frameT, height - frameT, thickness), frame, a0, (height - frameT) / 2, 0));
    g.add(mesh(new THREE.BoxGeometry(frameT, height - frameT, thickness), frame, a1, (height - frameT) / 2, 0));
    if (o.kind === 'door') {
      const leafW = o.width - 0.08;
      g.add(mesh(new THREE.BoxGeometry(0.04, o.height - 0.05, leafW), DOOR, a0 + 0.02, (o.height - 0.05) / 2, thickness / 2 + leafW / 2 + 0.01));
    } else {
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(o.width - 0.06, height - 2 * frameT - 0.02), GLASS);
      pane.position.set(o.at, height / 2, 0);
      g.add(pane);
    }
  }
  return g;
}

function pwall(): ArchetypeFactory {
  return (entity): ArchetypeInstance => {
    const [length, thickness] = readDims(entity, [3, 0.15]);
    const height = Number(tag(entity, 'ph:')) || 2.7;
    const openings = openingsOf(entity);
    const ext = tag(entity, 'ext:') ?? '';
    const glazed = tag(entity, 'gl:') === '1';
    if (glazed) {
      const g = glassWall(length, height, thickness, openings);
      return { body: g, applyVisual() {} };
    }
    const g = new THREE.Group();

    // Plain painted plaster: the scanned plaster textures are dark and read as dirt once tinted.
    const inner = tinted(plain('#ffffff', 0.92), colorOf(entity, 'ic:', '#f3efe6'));
    const outer = tinted(plain('#ffffff', 0.95), colorOf(entity, 'xc:', '#e6dccb'));
    const shape = wallShape(length, height, openings);
    // Extrusion groups: 0 = the two wall faces, 1 = the opening reveals and the edges. Reveals are unlit cream:
    // lit, their downward faces picked up the green ground bounce and read as an olive stripe.
    g.add(mesh(extrude(shape, thickness, -thickness / 2), [inner, REVEAL], 0, 0, 0));
    // exterior cladding: a thin skin over the outside face, with the same holes
    const skin = 0.03;
    if (ext.includes('f')) g.add(mesh(extrude(shape, skin, thickness / 2), [outer, REVEAL], 0, 0, 0));
    if (ext.includes('b')) g.add(mesh(extrude(shape, skin, -thickness / 2 - skin), [outer, REVEAL], 0, 0, 0));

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
    case 'polished':
      return textured('floor_tiles_06', 2.4, { roughness: 0.18, color: '#efece6' });
    case 'stone':
      return textured('concrete_floor_01', 2.2, { roughness: 0.7, color: '#b9b4ab' });
    case 'carpet':
      return plain('#7d7262', 0.95);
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
    // A separate invisible plane above the wall tops casts the roof shadow, so the sun reaches a room only through
    // its windows and doors without the visible ceiling shadowing the wall tops it touches (that striped them).
    const roof = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.5, d + 0.5), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide }));
    roof.material.shadowSide = THREE.DoubleSide;
    roof.castShadow = true;
    roof.rotation.x = Math.PI / 2;
    roof.position.set(0, height + 0.12, 0);
    g.add(roof);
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
const STEEL = plain('#c9ced3', 0.3, 0.55);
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
    g.add(mesh(metricBox(0.5, 0.2, 0.03), plain('#eceae4', 0.6), 0, 1.0, -0.23, false));
    const spout = mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.14, 10), STEEL, 0, 0.88, -0.14);
    g.add(spout);
    g.add(mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.08, 10), STEEL, 0, 0.93, -0.1).rotateX(Math.PI / 2));
    // waste trap against the wall
    g.add(mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.3, 10), STEEL, 0, 0.55, -0.2));
    const mirror = mesh(metricBox(0.6, 0.7, 0.015), plain('#dfe9ee', 0.08, 0.15), 0, 1.4, -0.245, false);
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

// ---- cabinetry, bathroom suite, beds, wardrobe (procedural PBR) ------------------------------------------
// Local frame: origin at the centre of the footprint on the floor, front is +z, the back (against the wall) is -z.
const rbox = (w: number, h: number, d: number, r = 0.012): THREE.BufferGeometry => new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3));
const put = (g: THREE.Group, geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, shadow = true): THREE.Mesh => {
  const m = mesh(geo, mat, x, y, z, shadow);
  g.add(m);
  return m;
};
/** A private material for the part the user can recolour. */
const own = (color: string, rough: number, metal = 0): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
function paint(group: THREE.Group, paintable: THREE.MeshStandardMaterial[]): ArchetypeInstance {
  return {
    body: group,
    applyVisual(v) {
      for (const m of paintable) {
        const base = (m.userData.baseColor as THREE.Color | undefined) ?? (m.userData.baseColor = m.color.clone());
        m.color.copy(base).multiply(new THREE.Color(v.color));
      }
    },
  };
}
const CERAMIC_MAT = plain('#f4f5f5', 0.18);
const WORKTOP = plain('#4a4f55', 0.32);
const STEEL_BRUSHED = plain('#b8bdc2', 0.35, 0.55);
const tileGrey = () => textured('floor_tiles_06', 2.5, { roughness: 0.45, color: '#d6d3cc' });

function cabinet(kind: 'base' | 'drawers' | 'sink'): ArchetypeFactory {
  return () => {
    const g = new THREE.Group();
    const w = 0.6;
    const d = 0.62;
    const front = own('#ebe8e1', 0.5);
    const dark = plain('#26292d', 0.6);
    put(g, rbox(w - 0.004, 0.1, d - 0.08, 0.004), dark, 0, 0.05, -0.02, false); // recessed plinth
    put(g, rbox(w - 0.004, 0.76, d - 0.03, 0.006), plain('#dcd9d2', 0.7), 0, 0.48, -0.015); // carcass
    if (kind === 'drawers') {
      for (let k = 0; k < 3; k++) {
        const y = 0.2 + k * 0.25;
        put(g, rbox(w - 0.012, 0.235, 0.02, 0.004), front, 0, y + 0.05, d / 2 - 0.01);
        put(g, new THREE.CylinderGeometry(0.008, 0.008, 0.28, 8).rotateZ(Math.PI / 2), STEEL_BRUSHED, 0, y + 0.15, d / 2 + 0.03, false);
      }
    } else {
      put(g, rbox(w - 0.012, 0.73, 0.02, 0.004), front, 0, 0.485, d / 2 - 0.01);
      put(g, new THREE.CylinderGeometry(0.008, 0.008, 0.2, 8), STEEL_BRUSHED, w / 2 - 0.06, 0.62, d / 2 + 0.03, false);
    }
    put(g, rbox(w, 0.04, d + 0.02, 0.004), WORKTOP, 0, 0.88, 0.0);
    if (kind === 'sink') {
      put(g, rbox(0.44, 0.012, 0.36, 0.004), STEEL_BRUSHED, 0, 0.905, 0.04, false);
      put(g, new THREE.CylinderGeometry(0.014, 0.014, 0.26, 10), STEEL_BRUSHED, 0, 1.03, -0.2);
      const spout = put(g, new THREE.CylinderGeometry(0.011, 0.011, 0.18, 10), STEEL_BRUSHED, 0, 1.15, -0.11);
      spout.rotation.x = Math.PI / 2;
    }
    return paint(g, [front]);
  };
}

function wallCabinet(): ArchetypeFactory {
  return () => {
    const g = new THREE.Group();
    const w = 0.6;
    const d = 0.35;
    const front = own('#ebe8e1', 0.5);
    put(g, rbox(w - 0.004, 0.7, d - 0.02, 0.006), plain('#dcd9d2', 0.7), 0, 0.35, -0.01);
    put(g, rbox(w - 0.012, 0.68, 0.02, 0.004), front, 0, 0.35, d / 2 - 0.01);
    put(g, new THREE.CylinderGeometry(0.008, 0.008, 0.18, 8), STEEL_BRUSHED, w / 2 - 0.06, 0.12, d / 2 + 0.03, false);
    return paint(g, [front]);
  };
}

function toilet(): ArchetypeFactory {
  return () => {
    const g = new THREE.Group();
    // pan: a rounded ellipsoid on a short pedestal; seat ring on top; cistern at the back
    const bowl = put(g, new THREE.SphereGeometry(0.5, 24, 16), CERAMIC_MAT, 0, 0.25, 0.08);
    bowl.scale.set(0.36, 0.34, 0.6);
    put(g, rbox(0.2, 0.2, 0.3, 0.05), CERAMIC_MAT, 0, 0.1, 0.0);
    const ring = new THREE.Shape();
    ring.absellipse(0, 0, 0.18, 0.28, 0, Math.PI * 2, false, 0);
    const hole = new THREE.Path();
    hole.absellipse(0, 0, 0.115, 0.2, 0, Math.PI * 2, true, 0);
    ring.holes.push(hole);
    const seat = new THREE.Mesh(new THREE.ExtrudeGeometry(ring, { depth: 0.03, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 2 }), plain('#fafafa', 0.28));
    seat.rotation.x = -Math.PI / 2;
    seat.position.set(0, 0.425, 0.1);
    seat.castShadow = true;
    g.add(seat);
    put(g, rbox(0.38, 0.4, 0.18, 0.03), CERAMIC_MAT, 0, 0.62, -0.26);
    put(g, new THREE.CylinderGeometry(0.03, 0.03, 0.012, 16), STEEL_BRUSHED, 0, 0.828, -0.26, false);
    return { body: g, applyVisual() {} };
  };
}

function rollInShower(): ArchetypeFactory {
  return () => {
    const g = new THREE.Group();
    const TILE_GREY = tileGrey();
    const w = 1.5;
    const d = 1.2;
    // level-access tray: tiled, no step, linear drain along the back wall
    put(g, rbox(w, 0.012, d, 0.003), TILE_GREY, 0, 0.006, 0, false);
    put(g, rbox(w - 0.1, 0.014, 0.04, 0.003), STEEL_BRUSHED, 0, 0.012, -d / 2 + 0.12, false);
    // tiled back wall
    put(g, rbox(w, 2.1, 0.02, 0.003), TILE_GREY, 0, 1.05, -d / 2 + 0.01, false);
    // fold-down seat on the left wall: slatted teak-colour seat with a support arm
    const teak = textured('brown_planks_05', 1.0, { roughness: 0.7, color: '#c9a579' });
    put(g, rbox(0.46, 0.035, 0.42, 0.008), teak, -w / 2 + 0.24, 0.48, -d / 2 + 0.25);
    const leg = put(g, new THREE.CylinderGeometry(0.014, 0.014, 0.5, 8), STEEL_BRUSHED, -w / 2 + 0.24, 0.24, -d / 2 + 0.42);
    leg.rotation.set(0, 0, 0);
    put(g, rbox(0.44, 0.03, 0.03, 0.005), STEEL_BRUSHED, -w / 2 + 0.24, 0.5, -d / 2 + 0.035, false);
    // shower column on the back wall: rail, rain head, handheld
    put(g, new THREE.CylinderGeometry(0.014, 0.014, 1.1, 10), STEEL_BRUSHED, 0.2, 1.3, -d / 2 + 0.07);
    put(g, new THREE.CylinderGeometry(0.1, 0.1, 0.018, 20), STEEL_BRUSHED, 0.2, 2.02, -d / 2 + 0.2, false);
    put(g, new THREE.CylinderGeometry(0.012, 0.012, 0.2, 8).rotateX(Math.PI / 2), STEEL_BRUSHED, 0.2, 2.0, -d / 2 + 0.1, false);
    put(g, new THREE.CylinderGeometry(0.03, 0.026, 0.14, 12), STEEL_BRUSHED, 0.2, 1.1, -d / 2 + 0.1, false);
    put(g, rbox(0.12, 0.12, 0.05, 0.01), STEEL_BRUSHED, 0.2, 1.0, -d / 2 + 0.04, false);
    // fixed glass screen on the open side, with a steel edge
    put(g, new THREE.BoxGeometry(0.012, 1.9, 0.8), GLASS, w / 2 - 0.01, 0.95, -d / 2 + 0.4, false);
    put(g, new THREE.BoxGeometry(0.03, 1.92, 0.025), STEEL_BRUSHED, w / 2 - 0.01, 0.96, -d / 2 + 0.8, false);
    // vertical grab bar beside the controls
    put(g, new THREE.CylinderGeometry(0.017, 0.017, 0.7, 10), STEEL, -0.1, 0.95, -d / 2 + 0.06, false);
    return { body: g, applyVisual() {} };
  };
}

function bed(width: number): ArchetypeFactory {
  return () => {
    const g = new THREE.Group();
    const w = width;
    const L = 2.0;
    const wood = textured('dark_wooden_planks', 1.2, { roughness: 0.6, color: '#b9a48e' });
    const duvet = own('#9aa7b0', 0.95);
    put(g, rbox(w + 0.06, 0.2, L + 0.06, 0.02), wood, 0, 0.18, 0.0); // base
    put(g, rbox(w, 0.22, L, 0.05), plain('#f1eee8', 0.9), 0, 0.39, 0.0); // mattress
    put(g, rbox(w + 0.02, 0.08, L * 0.68, 0.04), duvet, 0, 0.52, L * 0.16); // duvet over the lower two thirds
    put(g, rbox(w + 0.02, 0.1, 0.22, 0.045), duvet, 0, 0.53, -L * 0.16 + 0.03); // folded edge
    const n = w > 1.2 ? 2 : 1;
    for (let k = 0; k < n; k++) {
      const x = n === 1 ? 0 : (k - 0.5) * (w / 2);
      put(g, rbox(Math.min(0.6, w / n - 0.08), 0.13, 0.4, 0.05), plain('#fbfaf7', 0.95), x, 0.55, -L / 2 + 0.3);
    }
    put(g, rbox(w + 0.1, 0.95, 0.08, 0.03), own('#8a847d', 0.95), 0, 0.475, -L / 2 - 0.06); // upholstered headboard
    return paint(g, [duvet]);
  };
}

function wardrobe(): ArchetypeFactory {
  return () => {
    const g = new THREE.Group();
    const w = 1.2;
    const d = 0.55;
    const h = 2.1;
    const front = own('#e4dfd5', 0.55);
    put(g, rbox(w, 0.08, d - 0.1, 0.004), plain('#26292d', 0.6), 0, 0.04, -0.03, false);
    put(g, rbox(w - 0.004, h - 0.08, d - 0.02, 0.006), plain('#d3cec4', 0.7), 0, h / 2 + 0.04, -0.01);
    for (const sx of [-1, 1]) {
      put(g, rbox(w / 2 - 0.012, h - 0.1, 0.02, 0.004), front, sx * (w / 4), h / 2 + 0.04, d / 2 - 0.01);
      put(g, new THREE.CylinderGeometry(0.008, 0.008, 0.3, 8), STEEL_BRUSHED, sx * 0.04, 1.0, d / 2 + 0.03, false);
    }
    return paint(g, [front]);
  };
}


// ---- adapters for the simple procedural models in src/render/kilo (museum, clinic, residential, possibility lab) ---
/**
 * Wraps a plain `createX(): Group` factory from src/render/kilo: shadows on, heavy transmission
 * glass swapped for the shared glass, and each mesh's flat colour routed through the shared
 * `plain()` cache so it matches the rest of the scene's tone mapping and shares one material
 * instance per colour instead of leaving one unique MeshStandardMaterial per mesh per instance.
 */
function fromKilo(create: () => THREE.Group): ArchetypeFactory {
  return () => {
    const g = create();
    g.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.castShadow = true;
      m.receiveShadow = true;
      const list = Array.isArray(m.material) ? m.material : [m.material];
      if (list.some((x) => (x as THREE.MeshPhysicalMaterial).isMeshPhysicalMaterial)) {
        m.material = GLASS;
        return;
      }
      const src = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.MeshStandardMaterial | undefined;
      if (src?.isMeshStandardMaterial && !src.map && !src.emissive?.getHex()) {
        m.material = plain(src.color, src.roughness, src.metalness);
      }
    });
    return { body: g, applyVisual() {} };
  };
}

/** A framed abstract painting: the canvas is drawn from the entity id, so each piece differs and stays the same after a reload. */
function artwork(): ArchetypeFactory {
  return (entity) => {
    const g = new THREE.Group();
    const seed = hashString(entity.id);
    const rnd = (n: number) => ((Math.imul(seed ^ (n * 2654435761), 2246822519) >>> 0) % 1000) / 1000;
    const palettes = [['#1f3a5f', '#e0b04a', '#f2efe6', '#a63d40'], ['#2b2d42', '#8d99ae', '#edf2f4', '#ef233c'], ['#264653', '#2a9d8f', '#e9c46a', '#e76f51'], ['#3d405b', '#e07a5f', '#f4f1de', '#81b29a']];
    const pal = palettes[seed % palettes.length] as string[];
    let canvasMat: THREE.Material;
    if (typeof document !== 'undefined') {
      const cv = document.createElement('canvas');
      cv.width = 256;
      cv.height = 320;
      const ctx = cv.getContext('2d');
      if (ctx) {
        ctx.fillStyle = pal[2] as string;
        ctx.fillRect(0, 0, 256, 320);
        for (let i = 0; i < 6; i++) {
          ctx.fillStyle = pal[i % 4] as string;
          ctx.globalAlpha = 0.85;
          const w = 40 + rnd(i * 3) * 150;
          const h = 40 + rnd(i * 3 + 1) * 190;
          if (i % 2) ctx.fillRect(rnd(i * 5) * (256 - w), rnd(i * 7) * (320 - h), w, h);
          else {
            ctx.beginPath();
            ctx.arc(30 + rnd(i * 5) * 196, 30 + rnd(i * 7) * 260, 20 + rnd(i) * 70, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.globalAlpha = 1;
      }
      const tex = new THREE.CanvasTexture(cv);
      tex.colorSpace = THREE.SRGBColorSpace;
      canvasMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 });
    } else canvasMat = plain(pal[2] as string, 0.8);
    put(g, rbox(1.0, 1.2, 0.04, 0.01), plain('#2b2622', 0.5), 0, 0.6, 0);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.1), canvasMat);
    face.position.set(0, 0.6, 0.022);
    g.add(face);
    return { body: g, applyVisual() {} };
  };
}
export const ENGINE_ARCHETYPES: Readonly<Record<string, ArchetypeFactory>> = {
  'opening-marker': () => ({ body: new THREE.Group(), applyVisual() {} }),
  pwall: pwall(),
  slab: slab(),
  'grab-bar': grabBar(),
  'wall-basin': wallBasin(),
  'lowered-worktop': loweredWorktop(),
  'kitchen-base': cabinet('base'),
  'kitchen-drawers': cabinet('drawers'),
  'kitchen-sink': cabinet('sink'),
  'kitchen-upper': wallCabinet(),
  toilet: toilet(),
  'roll-in-shower': rollInShower(),
  'bed-double': bed(1.6),
  'bed-single': bed(0.95),
  wardrobe: wardrobe(),
  pedestal: fromKilo(museum.createExhibitionPedestal),
  'display-case': fromKilo(museum.createGlassDisplayCase),
  'museum-bench': fromKilo(museum.createMuseumBench),
  artwork: artwork(),
  sculpture: fromKilo(museum.createAbstractSculpture),
  'info-stand': fromKilo(museum.createInfoStand),
  'space-exhibit': fromKilo(museum.createSpaceExhibit),
  'medical-monitor': fromKilo(medical.createMedicalMonitor),
  'iv-stand': fromKilo(medical.createIVStand),
  'medical-cabinet': fromKilo(medical.createMedicalCabinet),
  'exam-lamp': fromKilo(medical.createExamLight),
  'pediatric-bed': fromKilo(medical.createPediatricBed),
  'play-structure': fromKilo(medical.createPlayEquipment),
  'family-seating': fromKilo(medical.createFamilySeating),
  'sensory-panel': fromKilo(medical.createSensoryPanel),
  'tech-desk': fromKilo(possibilityLab.createCurvedTechDesk),
  'display-frame': fromKilo(possibilityLab.createFuturisticDisplayFrame),
  'circular-platform': fromKilo(possibilityLab.createCircularPlatform),
  'tech-glass-panel': fromKilo(possibilityLab.createGlassPanel),
  'screen-mount': fromKilo(possibilityLab.createScreenMount),
};
