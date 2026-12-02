/**
 * Procedural alpine architecture at real scale (metres), textured with CC0 PBR
 * sets: stone plinth, lime-plaster ground floor, dark timber upper storey,
 * deep tiled roof with eaves, rafters, framed windows with shutters, flower
 * balconies; a stone church tower with spire; an arched stone bridge; a timber
 * footbridge. Every builder returns a Group whose userData.kind names it.
 */
import * as THREE from 'three';
import { metricBox, pbr, withAoUv } from './pbr';

export interface Props {
  readonly planter: THREE.Object3D | null;
  readonly flower: THREE.Object3D | null;
}

const M = {
  plaster: () => pbr('painted_plaster_wall', { tile: 2.2, color: 0xf4efe6, roughness: 0.95 }),
  timber: () => pbr('dark_wooden_planks', { tile: 2.4, color: 0xa9785a, roughness: 0.9, normalScale: 1.2 }),
  boards: () => pbr('brown_planks_05', { tile: 1.6, color: 0x9a6a46, roughness: 0.85 }),
  stone: () => pbr('rustic_stone_wall', { tile: 2.6, color: 0xd8d2c8, normalScale: 1.4 }),
  // Bridge masonry: same CC0 wall at a finer scale and greyer (alpine granite).
  bridgeStone: () => pbr('rustic_stone_wall', { tile: 1.7, color: 0xb9b8b4, normalScale: 1.6 }),
  cobble: () => pbr('cobblestone_floor_01', { tile: 2.0, color: 0xd9d4cc, normalScale: 1.3 }),
};
const shared = new Map<string, THREE.Material>();
function mat(key: keyof typeof M | 'roofGrey' | 'roofRed' | 'glass' | 'frame' | 'shutterGreen' | 'shutterRed' | 'iron' | 'fabric' | 'gold' | 'dial'): THREE.Material {
  const hit = shared.get(key);
  if (hit) return hit;
  let m: THREE.Material;
  if (key in M) m = M[key as keyof typeof M]();
  else if (key === 'roofGrey' || key === 'roofRed') {
    const r = pbr(key === 'roofGrey' ? 'grey_roof_tiles_02' : 'clay_roof_tiles_02', { tile: 2.0, color: key === 'roofGrey' ? 0x8c8580 : 0xc87a5a, normalScale: 1.5 });
    for (const t of [r.map, r.normalMap, r.roughnessMap, r.aoMap]) if (t) t.rotation = Math.PI / 2;
    m = r;
  } else if (key === 'glass') m = new THREE.MeshPhysicalMaterial({ color: 0x12202a, roughness: 0.04, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.6 });
  else if (key === 'frame') m = new THREE.MeshStandardMaterial({ color: 0xf1ece2, roughness: 0.55 });
  else if (key === 'shutterGreen') m = pbr('brown_planks_05', { tile: 1.2, color: 0x4f7a52, roughness: 0.7 });
  else if (key === 'shutterRed') m = pbr('brown_planks_05', { tile: 1.2, color: 0xa04a3a, roughness: 0.7 });
  else if (key === 'iron') m = new THREE.MeshStandardMaterial({ color: 0x23262a, roughness: 0.45, metalness: 0.8 });
  else if (key === 'fabric') m = new THREE.MeshStandardMaterial({ color: 0xf3efe4, roughness: 0.9, side: THREE.DoubleSide });
  else if (key === 'gold') m = new THREE.MeshStandardMaterial({ color: 0xd9b25a, roughness: 0.25, metalness: 1 });
  else m = new THREE.MeshStandardMaterial({ color: 0xf6f2e8, roughness: 0.6 });
  shared.set(key, m);
  return m;
}

function part(g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D, ry = 0, rz = 0): THREE.Mesh {
  const mesh = new THREE.Mesh(g, m);
  mesh.position.set(x, y, z);
  mesh.rotation.set(0, ry, rz);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

/** A window centred at (u, v) on a wall whose outward normal is local +z of `wall`. */
function windowOn(wall: THREE.Object3D, u: number, v: number, w: number, h: number, shutter: 'shutterGreen' | 'shutterRed' | null): void {
  const g = new THREE.Group();
  g.position.set(u, v, 0);
  wall.add(g);
  part(metricBox(w, h, 0.06), mat('glass'), 0, 0, -0.04, g);
  const t = 0.09;
  part(metricBox(w + 0.16, t, 0.14), mat('frame'), 0, h / 2 + t / 2, 0.02, g);
  part(metricBox(w + 0.26, t * 1.3, 0.22), mat('frame'), 0, -h / 2 - t / 2, 0.06, g); // sill
  part(metricBox(t, h, 0.14), mat('frame'), -w / 2 - t / 2, 0, 0.02, g);
  part(metricBox(t, h, 0.14), mat('frame'), w / 2 + t / 2, 0, 0.02, g);
  part(metricBox(0.05, h, 0.08), mat('frame'), 0, 0, 0.0, g); // mullion
  part(metricBox(w, 0.05, 0.08), mat('frame'), 0, h * 0.18, 0.0, g); // transom
  if (shutter) {
    const sw = w / 2 + 0.08;
    const l = part(metricBox(sw, h + 0.1, 0.05), mat(shutter), -w / 2 - t - sw / 2 + 0.05, 0, 0.12, g);
    const r = part(metricBox(sw, h + 0.1, 0.05), mat(shutter), w / 2 + t + sw / 2 - 0.05, 0, 0.12, g);
    l.rotation.y = 0.35;
    r.rotation.y = -0.35;
  }
}

export interface ChaletOptions {
  readonly width: number; // along x (gable width)
  readonly depth: number; // along z (ridge direction)
  readonly floors: 2 | 3;
  readonly roof: 'roofGrey' | 'roofRed';
  readonly shutter: 'shutterGreen' | 'shutterRed';
  readonly balconies: boolean;
  readonly seed: number;
}

/** Swiss/Austrian chalet. Origin at ground level, centre of footprint; gable faces +z. */
export function buildChalet(o: ChaletOptions, props: Props): THREE.Group {
  const root = new THREE.Group();
  root.userData.kind = 'chalet';
  const W = o.width;
  const D = o.depth;
  const plinthH = 1.0;
  const masonryH = o.floors === 3 ? 5.6 : 2.9; // plastered storeys
  const timberH = 2.7;
  const pitch = THREE.MathUtils.degToRad(24);
  const eaveSide = 1.5;
  const eaveGable = 1.9;

  // Stone plinth (extends below ground so it sits on any slope) and plaster storeys.
  part(metricBox(W + 0.25, plinthH + 2, D + 0.25), mat('stone'), 0, plinthH / 2 - 1, 0, root);
  const masonry = part(metricBox(W, masonryH, D), mat('plaster'), 0, plinthH + masonryH / 2, 0, root);
  masonry.userData.part = 'masonry';
  // Corner quoins in stone.
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) part(metricBox(0.45, masonryH, 0.45), mat('stone'), sx * (W / 2 - 0.15), plinthH + masonryH / 2, sz * (D / 2 - 0.15), root);

  // Timber upper storey with the gable (pentagon extruded along z).
  const base = plinthH + masonryH;
  const peak = timberH + (W / 2) * Math.tan(pitch);
  const shape = new THREE.Shape([new THREE.Vector2(-W / 2, 0), new THREE.Vector2(W / 2, 0), new THREE.Vector2(W / 2, timberH), new THREE.Vector2(0, peak), new THREE.Vector2(-W / 2, timberH)]);
  const upper = withAoUv(new THREE.ExtrudeGeometry(shape, { depth: D, bevelEnabled: false }));
  upper.translate(0, 0, -D / 2);
  part(upper, mat('timber'), 0, base, 0, root);
  // Floor band (beam) between plaster and timber.
  part(metricBox(W + 0.3, 0.28, D + 0.3), mat('boards'), 0, base, 0, root);

  // Roof: two tiled slabs with deep eaves, ridge and bargeboards.
  const halfSpan = W / 2 + eaveSide;
  const slabLen = halfSpan / Math.cos(pitch);
  const roofD = D + eaveGable * 2;
  const thick = 0.32;
  for (const s of [-1, 1]) {
    const cx = (s * halfSpan) / 2;
    const cy = base + peak - (halfSpan / 2) * Math.tan(pitch) + thick / 2 + 0.05;
    part(metricBox(slabLen, thick, roofD), mat(o.roof), cx, cy, 0, root, 0, -s * pitch);
    // Bargeboards on both gables.
    for (const gz of [-1, 1]) part(metricBox(slabLen, 0.36, 0.08), mat('boards'), cx, cy - 0.12, gz * (roofD / 2 + 0.04), root, 0, -s * pitch);
    // Fascia along the eave.
    part(metricBox(0.08, 0.3, roofD), mat('boards'), s * (halfSpan + 0.02), base + peak - halfSpan * Math.tan(pitch) - 0.05, 0, root);
    // Rafter ends under the side eaves.
    for (let z = -D / 2 - eaveGable + 0.4; z <= D / 2 + eaveGable - 0.4; z += 0.85) {
      const len = eaveSide + 0.3;
      part(metricBox(len, 0.18, 0.13), mat('boards'), s * (W / 2 + len / 2 - 0.2), base + timberH - 0.15 + 0.0, z, root, 0, -s * pitch);
    }
  }
  part(metricBox(0.35, 0.22, roofD + 0.1), mat(o.roof), 0, base + peak + 0.3, 0, root); // ridge cap
  // Purlins visible under the gable overhang.
  for (const px of [-W / 3, 0, W / 3]) {
    const py = base + peak - Math.abs(px) * Math.tan(pitch) - 0.12;
    part(metricBox(0.22, 0.26, roofD - 0.2), mat('boards'), px, py, 0, root);
  }
  // Chimney.
  part(metricBox(0.7, 2.2, 0.7), mat('stone'), W * 0.22, base + peak + 0.2, -D * 0.2, root);

  // Windows: plaster storeys on all four walls, timber storey on the long sides.
  const facades: { ry: number; len: number; off: number }[] = [
    { ry: 0, len: W, off: D / 2 },
    { ry: Math.PI, len: W, off: D / 2 },
    { ry: Math.PI / 2, len: D, off: W / 2 },
    { ry: -Math.PI / 2, len: D, off: W / 2 },
  ];
  const rows = o.floors === 3 ? [plinthH + 1.55, plinthH + 4.35] : [plinthH + 1.6];
  facades.forEach((f, fi) => {
    const wall = new THREE.Group();
    wall.rotation.y = f.ry;
    wall.position.set(Math.sin(f.ry) * f.off, 0, Math.cos(f.ry) * f.off);
    wall.translateZ(0.02);
    root.add(wall);
    const n = Math.max(1, Math.floor((f.len - 1.5) / 2.6));
    for (const y of rows) {
      for (let i = 0; i < n; i++) {
        const u = -f.len / 2 + (f.len / n) * (i + 0.5);
        if (fi === 0 && y === rows[0] && i === Math.floor(n / 2)) continue; // door position
        windowOn(wall, u, y, 1.05, 1.3, o.shutter);
      }
    }
    if (fi >= 2) for (let i = 0; i < n; i++) windowOn(wall, -f.len / 2 + (f.len / n) * (i + 0.5), base + 1.45, 0.95, 1.15, null);
    if (fi === 0) {
      // Front door with frame.
      const u = -f.len / 2 + (f.len / n) * (Math.floor(n / 2) + 0.5);
      part(metricBox(1.15, 2.2, 0.12), mat('boards'), u, plinthH + 1.1 - 0.2, 0.02, wall);
      part(metricBox(1.45, 0.16, 0.2), mat('stone'), u, plinthH + 2.0, 0.06, wall);
    }
  });

  // Gable windows in the timber storey (front and back).
  for (const gz of [1, -1]) {
    const wall = new THREE.Group();
    wall.position.set(0, 0, gz * (D / 2 + 0.02));
    wall.rotation.y = gz > 0 ? 0 : Math.PI;
    root.add(wall);
    for (const u of [-W / 4, W / 4]) windowOn(wall, u, base + 1.4, 1.0, 1.2, o.shutter);
    windowOn(wall, 0, base + timberH + 0.9, 0.8, 0.9, null);
  }

  // Flower balconies on the front gable (and on both long sides when requested).
  const balcony = (len: number, ry: number, off: number, y: number) => {
    const g = new THREE.Group();
    g.rotation.y = ry;
    g.position.set(Math.sin(ry) * off, y, Math.cos(ry) * off);
    root.add(g);
    const depth = 1.25;
    part(metricBox(len, 0.14, depth), mat('boards'), 0, 0, depth / 2, g);
    // Cut-board balustrade (Swiss style): vertical boards with gaps.
    const boards = Math.floor(len / 0.16);
    const geo = metricBox(0.12, 0.95, 0.035);
    const inst = new THREE.InstancedMesh(geo, mat('boards'), boards);
    const m4 = new THREE.Matrix4();
    for (let i = 0; i < boards; i++) inst.setMatrixAt(i, m4.makeTranslation(-len / 2 + 0.08 + i * 0.16, 0.55, depth - 0.02));
    inst.castShadow = true;
    inst.receiveShadow = true;
    g.add(inst);
    part(metricBox(len + 0.1, 0.1, 0.16), mat('boards'), 0, 1.05, depth - 0.02, g);
    // Brackets under the deck.
    for (let x = -len / 2 + 0.3; x <= len / 2 - 0.3; x += 1.6) part(metricBox(0.12, 0.5, depth), mat('boards'), x, -0.3, depth / 2, g);
    // Planter boxes with flowers along the rail, outside.
    if (props.planter && props.flower) {
      for (let x = -len / 2 + 0.55; x <= len / 2 - 0.45; x += 0.95) {
        const p = props.planter.clone();
        p.position.set(x, 1.1, depth + 0.12);
        g.add(p);
        for (let k = 0; k < 3; k++) {
          const f = props.flower.clone();
          const s = 1.3 + ((o.seed * 7 + k * 13 + Math.round(x * 10)) % 5) * 0.1;
          f.scale.setScalar(s);
          f.position.set(x - 0.25 + k * 0.25, 1.42, depth + 0.12 + (k % 2) * 0.05);
          f.rotation.set(-0.5 - k * 0.15, k * 1.7, 0);
          g.add(f);
          // Trailing blooms over the front of the box.
          const t = props.flower.clone();
          t.scale.setScalar(s * 0.8);
          t.position.set(x - 0.2 + k * 0.2, 1.18, depth + 0.32);
          t.rotation.set(-1.25, k * 2.1, 0);
          g.add(t);
        }
      }
    }
  };
  balcony(W - 0.4, 0, D / 2, base + 0.05);
  if (o.floors === 3) balcony(W - 0.4, 0, D / 2, plinthH + 2.95);
  if (o.balconies) {
    balcony(D - 1.2, Math.PI / 2, W / 2, base + 0.05);
    balcony(D - 1.2, -Math.PI / 2, W / 2, base + 0.05);
  }
  return root;
}

/** Village church: plastered nave, stone-and-plaster tower, belfry, clock, tiled spire, cross. */
export function buildChurch(): THREE.Group {
  const root = new THREE.Group();
  root.userData.kind = 'church';
  const navW = 10;
  const navL = 20;
  const wallH = 8;
  part(metricBox(navW + 0.3, 3, navL + 0.3), mat('stone'), 0, 0, -navL / 2, root);
  part(metricBox(navW, wallH, navL), mat('plaster'), 0, wallH / 2 + 0.5, -navL / 2, root);
  const pitch = THREE.MathUtils.degToRad(38);
  const half = navW / 2 + 0.8;
  for (const s of [-1, 1]) {
    part(metricBox(half / Math.cos(pitch), 0.35, navL + 1.2), mat('roofRed'), (s * half) / 2, wallH + 0.5 + (half / 2) * Math.tan(pitch) - 0.3, -navL / 2, root, 0, -s * pitch);
  }
  // Tall arched windows (rectangular frames) along the nave.
  for (const s of [-1, 1]) {
    const wall = new THREE.Group();
    wall.rotation.y = (s * Math.PI) / 2;
    wall.position.set(s * (navW / 2 + 0.02), 0, -navL / 2);
    root.add(wall);
    for (let i = 0; i < 4; i++) windowOn(wall, -navL / 2 + 3 + i * 4.6, 4.8, 1.3, 3.2, null);
  }
  // Tower.
  const tw = 5.2;
  const stoneH = 10;
  const upperH = 12;
  part(metricBox(tw, stoneH + 2, tw), mat('stone'), 0, stoneH / 2 - 1, 2.2, root);
  part(metricBox(tw - 0.3, upperH, tw - 0.3), mat('plaster'), 0, stoneH + upperH / 2, 2.2, root);
  part(metricBox(tw + 0.1, 0.35, tw + 0.1), mat('stone'), 0, stoneH, 2.2, root);
  part(metricBox(tw + 0.1, 0.35, tw + 0.1), mat('stone'), 0, stoneH + upperH, 2.2, root);
  for (let f = 0; f < 4; f++) {
    const ry = (f * Math.PI) / 2;
    const wall = new THREE.Group();
    wall.rotation.y = ry;
    wall.position.set(Math.sin(ry) * ((tw - 0.3) / 2 + 0.02), 0, 2.2 + Math.cos(ry) * ((tw - 0.3) / 2 + 0.02));
    root.add(wall);
    // Belfry openings with louvres.
    for (const u of [-0.9, 0.9]) {
      part(metricBox(1.0, 2.6, 0.2), new THREE.MeshStandardMaterial({ color: 0x15120f, roughness: 1 }), u, stoneH + upperH - 2.2, -0.05, wall);
      for (let k = 0; k < 5; k++) part(metricBox(1.0, 0.08, 0.1), mat('boards'), u, stoneH + upperH - 3.3 + k * 0.5, 0.05, wall);
    }
    // Clock face.
    const dial = new THREE.Mesh(new THREE.CircleGeometry(1.0, 48), mat('dial'));
    dial.position.set(0, stoneH + upperH - 5.6, 0.04);
    wall.add(dial);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.07, 8, 48), mat('gold'));
    ring.position.copy(dial.position);
    wall.add(ring);
    for (const [len, ang] of [[0.75, 0.6], [0.55, 2.3]] as const) {
      const hand = new THREE.Mesh(new THREE.BoxGeometry(0.06, len, 0.02), mat('iron'));
      hand.position.set(Math.sin(ang) * len * 0.5, stoneH + upperH - 5.6 + Math.cos(ang) * len * 0.5, 0.07);
      hand.rotation.z = -ang;
      wall.add(hand);
    }
  }
  // Spire: square base cap, tall needle, ball and cross.
  const capH = 2.2;
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.9, tw * 0.78, capH, 4, 1), mat('roofRed'));
  cap.rotation.y = Math.PI / 4;
  cap.position.set(0, stoneH + upperH + capH / 2 + 0.15, 2.2);
  cap.castShadow = true;
  root.add(cap);
  const needle = new THREE.Mesh(new THREE.ConeGeometry(0.95, 11, 8), mat('roofRed'));
  needle.position.set(0, stoneH + upperH + capH + 5.5, 2.2);
  needle.castShadow = true;
  root.add(needle);
  const ballY = stoneH + upperH + capH + 11.2;
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.28, 20, 14), mat('gold'));
  ball.position.set(0, ballY, 2.2);
  root.add(ball);
  part(new THREE.BoxGeometry(0.08, 1.4, 0.08), mat('gold'), 0, ballY + 0.9, 2.2, root);
  part(new THREE.BoxGeometry(0.7, 0.08, 0.08), mat('gold'), 0, ballY + 1.1, 2.2, root);
  return root;
}

/**
 * Humpback stone bridge: a high segmental arch springing from the banks, a deck
 * that rises over the crown, parapets that follow the hump. Road along local x.
 *   span      clear span of the arch (m)
 *   springY   height where the arch meets the abutments (bank level)
 *   rise      arch rise above springY
 *   endY      deck height at both ends (street level)
 */
export function buildStoneBridge(span: number, width: number, springY: number, rise: number, endY: number): THREE.Group {
  const root = new THREE.Group();
  root.userData.kind = 'bridge';
  const L = span + 12;
  const crownY = springY + rise;
  const midDeck = crownY + 0.9;
  const footY = springY - 3; // foundations below the bed
  // Deck profile: a smooth hump from endY to midDeck.
  const deckAt = (x: number) => endY + (midDeck - endY) * Math.cos((Math.min(1, Math.abs(x) / (L / 2)) * Math.PI) / 2) ** 1.4;
  // Circular segment through (Â±span/2, springY) and (0, crownY).
  const R = ((span / 2) ** 2 + rise * rise) / (2 * rise);
  const cy = crownY - R;
  const a0 = Math.atan2(springY - cy, span / 2);
  const shape = new THREE.Shape();
  shape.moveTo(-L / 2, footY);
  shape.lineTo(-span / 2, footY);
  shape.lineTo(-span / 2, springY);
  shape.absarc(0, cy, R, Math.PI - a0, a0, true);
  shape.lineTo(span / 2, footY);
  shape.lineTo(L / 2, footY);
  for (let i = 0; i <= 24; i++) {
    const x = L / 2 - (L * i) / 24;
    shape.lineTo(x, deckAt(x));
  }
  shape.closePath();
  const body = withAoUv(new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false, curveSegments: 64 }));
  body.translate(0, 0, -width / 2);
  part(body, mat('bridgeStone'), 0, 0, 0, root);
  // Voussoir ring: dressed stones proud of the face around the arch.
  for (const z of [width / 2, -width / 2 - 0.14]) {
    const ring = new THREE.Shape();
    ring.absarc(0, cy, R + 0.75, a0 - 0.03, Math.PI - a0 + 0.03, false);
    ring.absarc(0, cy, R, Math.PI - a0, a0, true);
    const g = withAoUv(new THREE.ExtrudeGeometry(ring, { depth: 0.14, bevelEnabled: false, curveSegments: 64 }));
    part(g, mat('stone'), 0, 0, z, root);
  }
  // Parapets following the hump, with a coping course.
  for (const s of [-1, 1]) {
    const wall = new THREE.Shape();
    wall.moveTo(-L / 2, deckAt(-L / 2) - 0.2);
    for (let i = 0; i <= 24; i++) {
      const x = -L / 2 + (L * i) / 24;
      wall.lineTo(x, deckAt(x) + 0.95);
    }
    for (let i = 24; i >= 0; i--) {
      const x = -L / 2 + (L * i) / 24;
      wall.lineTo(x, deckAt(x) - 0.2);
    }
    const g = withAoUv(new THREE.ExtrudeGeometry(wall, { depth: 0.45, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 1 }));
    part(g, mat('bridgeStone'), 0, 0, s > 0 ? width / 2 - 0.45 : -width / 2, root);
  }
  // Cobbled roadway following the hump.
  const deckGeo = new THREE.PlaneGeometry(L, width - 0.9, 24, 1);
  deckGeo.rotateX(-Math.PI / 2);
  const dp = deckGeo.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < dp.count; i++) dp.setY(i, deckAt(dp.getX(i)) + 0.03);
  const duv = deckGeo.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < duv.count; i++) duv.setXY(i, duv.getX(i) * L, duv.getY(i) * (width - 0.9));
  deckGeo.computeVertexNormals();
  part(withAoUv(deckGeo), mat('cobble'), 0, 0, 0, root);
  return root;
}

/** Timber footbridge across the river; along local x. */
export function buildFootbridge(span: number, deckY: number): THREE.Group {
  const root = new THREE.Group();
  root.userData.kind = 'footbridge';
  const width = 2.2;
  const deck = new THREE.InstancedMesh(metricBox(0.22, 0.06, width), mat('boards'), Math.floor(span / 0.25));
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < deck.count; i++) {
    const x = -span / 2 + i * 0.25;
    const arch = Math.sin((i / deck.count) * Math.PI) * 0.45;
    deck.setMatrixAt(i, m4.makeTranslation(x, deckY + arch, 0));
  }
  deck.castShadow = deck.receiveShadow = true;
  root.add(deck);
  for (const s of [-1, 1]) {
    part(metricBox(span, 0.3, 0.16), mat('boards'), 0, deckY - 0.2 + 0.2, s * (width / 2), root);
    for (let x = -span / 2; x <= span / 2 + 0.01; x += 1.5) {
      const arch = Math.sin(((x + span / 2) / span) * Math.PI) * 0.45;
      part(metricBox(0.12, 1.1, 0.12), mat('boards'), x, deckY + arch + 0.55, s * (width / 2), root);
    }
    part(metricBox(span, 0.08, 0.12), mat('boards'), 0, deckY + 0.45 + 1.0, s * (width / 2), root);
  }
  return root;
}

/** White cafÃ© parasol, about 3 m across. */
export function buildParasol(): THREE.Group {
  const root = new THREE.Group();
  root.userData.kind = 'parasol';
  part(new THREE.CylinderGeometry(0.04, 0.04, 2.5, 10), mat('iron'), 0, 1.25, 0, root);
  const canopy = new THREE.Mesh(new THREE.ConeGeometry(1.6, 0.55, 8, 1, true), mat('fabric'));
  canopy.position.y = 2.45;
  canopy.castShadow = true;
  root.add(canopy);
  return root;
}
