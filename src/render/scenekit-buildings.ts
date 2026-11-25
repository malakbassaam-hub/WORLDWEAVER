import * as THREE from 'three';
import { bakeByMaterial } from '../photoreal/batch';
import { metricBox } from '../photoreal/pbr';
import { GLASS, plain, textured, tinted } from './scenekit-materials';

/**
 * Procedural, textured buildings at real scale (metres). Origin: ground level,
 * centre of the footprint; the front (door side) faces local +z. Parts are
 * built from boxes and planar polygons whose UVs are in metres, then merged
 * into one mesh per material so a building costs about ten draw calls.
 */
export type RoofKind = 'gable' | 'hip' | 'flat';
export interface BuildingSpec {
  readonly w: number;
  readonly d: number;
  readonly storeys: number;
  readonly storeyH: number;
  readonly roof: RoofKind;
  /** Wall material texture id; tinted by the entity colour. */
  readonly wall: 'white_plaster_02' | 'red_brick_03' | 'painted_plaster_wall';
  readonly roofTex: 'grey_roof_tiles_02' | 'clay_roof_tiles_02';
  readonly window: 'classic' | 'modern' | 'ribbon';
  readonly balconies?: boolean;
  readonly chimney?: boolean;
  /** Timber cladding on the upper storey front (modern houses). */
  readonly cladding?: boolean;
  /** Covered front porch with columns and a railing. */
  readonly porch?: boolean;
}

export const BUILDINGS: Readonly<Record<string, BuildingSpec>> = {
  'house-modern': { w: 13, d: 11, storeys: 2, storeyH: 3.1, roof: 'flat', wall: 'painted_plaster_wall', roofTex: 'grey_roof_tiles_02', window: 'modern', cladding: true },
  'house-gable': { w: 11, d: 9, storeys: 2, storeyH: 2.9, roof: 'gable', wall: 'painted_plaster_wall', roofTex: 'grey_roof_tiles_02', window: 'classic', chimney: true, porch: true },
  'house-villa': { w: 14, d: 12, storeys: 2, storeyH: 3.0, roof: 'hip', wall: 'painted_plaster_wall', roofTex: 'clay_roof_tiles_02', window: 'classic', porch: true },
  townhouse: { w: 7, d: 11, storeys: 3, storeyH: 3.0, roof: 'gable', wall: 'red_brick_03', roofTex: 'grey_roof_tiles_02', window: 'classic', chimney: true },
  'apartment-block': { w: 26, d: 15, storeys: 5, storeyH: 3.1, roof: 'flat', wall: 'red_brick_03', roofTex: 'grey_roof_tiles_02', window: 'ribbon', balconies: true },
};

/** Planar polygon with metre UVs. `outward` is a point on the side the normal should face. */
function planar(points: readonly THREE.Vector3[], outward: THREE.Vector3): THREE.BufferGeometry {
  const [p0, p1, p2] = [points[0] as THREE.Vector3, points[1] as THREE.Vector3, points[2] as THREE.Vector3];
  let n = new THREE.Vector3().subVectors(p1, p0).cross(new THREE.Vector3().subVectors(p2, p0)).normalize();
  const centre = points.reduce((a, p) => a.add(p), new THREE.Vector3()).multiplyScalar(1 / points.length);
  const flip = n.dot(new THREE.Vector3().subVectors(outward, centre)) < 0;
  const pts = flip ? [...points].reverse() : [...points];
  if (flip) n = n.clone().negate();
  const u = new THREE.Vector3().subVectors(pts[1] as THREE.Vector3, pts[0] as THREE.Vector3).normalize();
  const v = new THREE.Vector3().crossVectors(n, u).normalize();
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const base = pts[0] as THREE.Vector3;
  for (const p of pts) {
    pos.push(p.x, p.y, p.z);
    nor.push(n.x, n.y, n.z);
    const rel = new THREE.Vector3().subVectors(p, base);
    uv.push(rel.dot(u), rel.dot(v));
  }
  const idx: number[] = [];
  for (let i = 1; i < pts.length - 1; i++) idx.push(0, i, i + 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('uv1', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

export interface BuiltBuilding {
  readonly group: THREE.Group;
  /** Materials that follow the entity colour. */
  readonly paintable: THREE.MeshStandardMaterial[];
}

export function buildBuilding(spec: BuildingSpec, _tint: string): BuiltBuilding {
  const g = new THREE.Group();
  const { w, d, storeys, storeyH } = spec;
  const H = storeys * storeyH;
  const wallMat = tinted(textured(spec.wall, spec.wall === 'red_brick_03' ? 1.6 : 2.4, { roughness: 1 }), '#ffffff');
  const roofMat = textured(spec.roofTex, 2.2, { roughness: 1 });
  const stone = textured('rustic_stone_wall', 2.2, { roughness: 1 });
  const wood = textured('brown_planks_05', 1.6, { roughness: 1 });
  const dark = plain('#2f3438', 0.6, 0.4);
  const white = plain('#f1f1ee', 0.5);
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, ry = 0) => {
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.set(x, y, z);
    mesh.rotation.y = ry;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    g.add(mesh);
    return mesh;
  };
  const box = (bw: number, bh: number, bd: number, m: THREE.Material, x: number, y: number, z: number, ry = 0) => add(metricBox(bw, bh, bd), m, x, y + bh / 2, z, ry);

  // walls, plinth
  box(w, H, d, wallMat, 0, 0, 0);
  box(w + 0.12, 0.55, d + 0.12, stone, 0, 0, 0);
  // storey bands
  for (let s = 1; s < storeys; s++) box(w + 0.08, 0.1, d + 0.08, white, 0, s * storeyH - 0.05, 0);

  // roof
  const ov = 0.55;
  if (spec.roof === 'flat') {
    box(w + 0.3, 0.3, d + 0.3, white, 0, H, 0);
    const pb = 0.5;
    box(w + 0.3, pb, 0.18, wallMat, 0, H + 0.3, d / 2 + 0.06);
    box(w + 0.3, pb, 0.18, wallMat, 0, H + 0.3, -d / 2 - 0.06);
    box(0.18, pb, d + 0.3, wallMat, w / 2 + 0.06, H + 0.3, 0);
    box(0.18, pb, d + 0.3, wallMat, -w / 2 - 0.06, H + 0.3, 0);
    if (storeys >= 4) box(3.2, 2.2, 2.6, wallMat, w * 0.18, H + 0.3, -d * 0.12); // lift and stair core
  } else if (spec.roof === 'gable') {
    const rise = (d / 2 + ov) * Math.tan(THREE.MathUtils.degToRad(31));
    const ridge = H + rise;
    const x0 = -w / 2 - ov;
    const x1 = w / 2 + ov;
    const zf = d / 2 + ov;
    const sunk = 0.18; // slab thickness feel: the eave is lowered at the edge
    add(planar([V(x0, H - sunk, zf), V(x1, H - sunk, zf), V(x1, ridge, 0), V(x0, ridge, 0)], V(0, ridge + 5, zf)), roofMat);
    add(planar([V(x0, H - sunk, -zf), V(x1, H - sunk, -zf), V(x1, ridge, 0), V(x0, ridge, 0)], V(0, ridge + 5, -zf)), roofMat);
    const gz = d / 2;
    const gr = H + (gz / zf) * rise;
    add(planar([V(w / 2, H, gz), V(w / 2, H, -gz), V(w / 2, gr, 0)], V(w, H, 0)), wallMat);
    add(planar([V(-w / 2, H, gz), V(-w / 2, H, -gz), V(-w / 2, gr, 0)], V(-w, H, 0)), wallMat);
    // underside so the eaves look like they have thickness
    add(planar([V(x0, H - sunk, zf), V(x1, H - sunk, zf), V(x1, H, gz), V(x0, H, gz)], V(0, H - 3, zf + 1)), white);
    add(planar([V(x0, H - sunk, -zf), V(x1, H - sunk, -zf), V(x1, H, -gz), V(x0, H, -gz)], V(0, H - 3, -zf - 1)), white);
    if (spec.chimney) box(0.7, rise + 1.1, 0.7, stone, w * 0.28, H + 0.1, -d * 0.1);
  } else {
    const rise = (d / 2 + ov) * Math.tan(THREE.MathUtils.degToRad(24));
    const ridge = H + rise;
    const xe = w / 2 + ov;
    const ze = d / 2 + ov;
    const rl = Math.max(0.6, (w - d) / 2);
    const eaveY = H - 0.15;
    add(planar([V(-xe, eaveY, ze), V(xe, eaveY, ze), V(rl, ridge, 0), V(-rl, ridge, 0)], V(0, ridge + 4, ze)), roofMat);
    add(planar([V(-xe, eaveY, -ze), V(xe, eaveY, -ze), V(rl, ridge, 0), V(-rl, ridge, 0)], V(0, ridge + 4, -ze)), roofMat);
    add(planar([V(xe, eaveY, ze), V(xe, eaveY, -ze), V(rl, ridge, 0)], V(xe + 4, ridge, 0)), roofMat);
    add(planar([V(-xe, eaveY, ze), V(-xe, eaveY, -ze), V(-rl, ridge, 0)], V(-xe - 4, ridge, 0)), roofMat);
    add(planar([V(-xe, eaveY, ze), V(xe, eaveY, ze), V(xe, H, d / 2), V(-xe, H, d / 2)], V(0, H - 3, ze + 1)), white);
    add(planar([V(-xe, eaveY, -ze), V(xe, eaveY, -ze), V(xe, H, -d / 2), V(-xe, H, -d / 2)], V(0, H - 3, -ze - 1)), white);
  }

  // facade furniture
  const sides: { len: number; ry: number; x: number; z: number; front: boolean }[] = [
    { len: w, ry: 0, x: 0, z: d / 2, front: true },
    { len: w, ry: Math.PI, x: 0, z: -d / 2, front: false },
    { len: d, ry: Math.PI / 2, x: w / 2, z: 0, front: false },
    { len: d, ry: -Math.PI / 2, x: -w / 2, z: 0, front: false },
  ];
  for (const s of sides) {
    const f = new THREE.Group();
    facade(f, spec, s.len, s.front, { white, dark, wood, stone, wallMat });
    f.position.set(s.x, 0, s.z);
    f.rotation.y = s.ry;
    g.add(f);
  }
  // timber cladding strip on the modern house upper front
  if (spec.cladding) box(w * 0.46, storeyH * 0.98, 0.1, textured('dark_wooden_planks', 1.5, { roughness: 1 }), -w * 0.2, storeyH + 0.02, d / 2 + 0.04);

  g.updateMatrixWorld(true);
  bakeByMaterial(g);
  g.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) {
      m.castShadow = true;
      m.receiveShadow = true;
    }
  });
  return { group: g, paintable: [wallMat] };
}

interface FacadeMats {
  white: THREE.MeshStandardMaterial;
  dark: THREE.MeshStandardMaterial;
  wood: THREE.MeshStandardMaterial;
  stone: THREE.MeshStandardMaterial;
  wallMat: THREE.MeshStandardMaterial;
}

/** Windows, door and balconies for one facade of length `len`, built in local XY (facing +z). */
function facade(into: THREE.Group, spec: BuildingSpec, len: number, front: boolean, m: FacadeMats): void {
  const put = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    into.add(mesh);
  };
  const bx = (bw: number, bh: number, bd: number, mat: THREE.Material, x: number, y: number, z: number) => put(metricBox(bw, bh, bd), mat, x, y + bh / 2, z);
  const modern = spec.window === 'modern';
  const ribbon = spec.window === 'ribbon';
  const ww = modern ? 2.3 : ribbon ? 1.7 : 1.25;
  const wh = modern ? 1.9 : ribbon ? 1.5 : 1.45;
  const sill = modern ? 0.6 : ribbon ? 0.9 : 0.95;
  const pitch = modern ? 3.4 : ribbon ? 3.0 : 2.9;
  const n = Math.max(1, Math.floor((len - 1.2) / pitch));
  const doorSlot = front ? Math.floor((n - 1) / 2) : -1;
  for (let s = 0; s < spec.storeys; s++) {
    const y0 = s * spec.storeyH;
    for (let k = 0; k < n; k++) {
      const cx = -len / 2 + ((k + 0.5) * len) / n;
      if (front && s === 0 && k === doorSlot) {
        if (spec.porch) {
          const pdw = 1.05;
          // covered porch: deck, two columns, a roof slab and a railing on three sides
          const pw = pdw + 3.2;
          bx(pw, 0.28, 2.1, m.stone, cx, y0 + 0, 1.1);
          for (const sx of [-1, 1]) bx(0.2, 2.45, 0.2, m.white, cx + sx * (pw / 2 - 0.2), y0 + 0.28, 2.0);
          bx(pw + 0.3, 0.16, 2.5, m.white, cx, y0 + 2.73, 1.2);
          for (const sx of [-1, 1]) bx(pw / 2 - 0.8, 0.05, 0.06, m.white, cx + sx * (0.8 + (pw / 2 - 0.8) / 2 - 0.1), y0 + 1.15, 2.0);
          for (const sx of [-1, 1]) {
            bx(0.05, 0.05, 1.7, m.white, cx + sx * (pw / 2 - 0.2), y0 + 1.15, 1.2);
            for (let b = 0; b < 4; b++) bx(0.035, 0.85, 0.035, m.white, cx + sx * (pw / 2 - 0.2), y0 + 0.3, 0.5 + b * 0.5);
          }
          for (let b = 0; b < Math.floor(pw / 0.5); b++) {
            const px = cx - pw / 2 + 0.35 + b * 0.5;
            if (Math.abs(px - cx) > 0.8) bx(0.035, 0.85, 0.035, m.white, px, y0 + 0.3, 2.0);
          }
          bx(pdw + 0.25, 2.25, 0.08, m.white, cx, y0 + 0.42, 0.045);
          bx(pdw, 2.1, 0.1, m.wood, cx, y0 + 0.42, 0.07);
          bx(0.08, 0.1, 0.1, plain('#caa24a', 0.3, 0.9), cx + 0.35, y0 + 1.35, 0.14);
          continue;
        }
        // front door with canopy and a step
        const dw = 1.05;
        bx(dw + 0.25, 2.25, 0.08, m.white, cx, y0 + 0.42, 0.045);
        bx(dw, 2.1, 0.1, m.wood, cx, y0 + 0.42, 0.07);
        bx(0.08, 0.1, 0.1, plain('#caa24a', 0.3, 0.9), cx + 0.35, y0 + 1.35, 0.14);
        bx(dw + 1.2, 0.12, 1.1, m.white, cx, y0 + 2.62, 0.55);
        bx(dw + 0.9, 0.18, 0.9, m.stone, cx, y0 + 0.0, 0.5);
        continue;
      }
      const frame = modern ? m.dark : m.white;
      const t = modern ? 0.06 : 0.07;
      bx(ww + 2 * t, wh + 2 * t, 0.08, frame, cx, y0 + sill - t, 0.04);
      put(new THREE.BoxGeometry(ww, wh, 0.03), GLASS, cx, y0 + sill + wh / 2, 0.09);
      bx(0.04, wh, 0.05, frame, cx, y0 + sill, 0.1);
      if (!modern) {
        bx(ww, 0.04, 0.05, frame, cx, y0 + sill + wh / 2, 0.1);
        bx(ww + 0.3, 0.07, 0.2, m.stone, cx, y0 + sill - 0.1, 0.1);
      }
      if (spec.balconies && front && s > 0 && k % 2 === 0) {
        bx(ww + 0.9, 0.18, 1.3, m.white, cx, y0 + 0.02, 0.65);
        bx(ww + 0.9, 0.9, 0.04, GLASS, cx, y0 + 0.18, 1.28);
        bx(ww + 0.9, 0.05, 0.06, m.dark, cx, y0 + 1.05, 1.28);
      }
    }
  }
}
