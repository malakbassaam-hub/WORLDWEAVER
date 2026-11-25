#!/usr/bin/env node
/**
 * Converts the CC0 "Furniture Pack" by Kenney (www.kenney.nl, OBJ + MTL) into small GLB files:
 *   public/assets/kenney/<id>.glb  and  src/scenekit/kenney.generated.ts (sizes in metres)
 *
 * Why: Poly Haven has no bathroom fixtures, refrigerator, modern bed or kitchen cabinets.
 * These models are low-poly with flat colours, so each material gets PBR values here
 * (roughness, metalness) and the renderer may repaint named materials (see
 * src/render/engine-materials.ts).
 *
 *   node scripts/convert-kenney.mjs <path-to-extracted-pack>/Models
 */
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const SRC = process.argv[2];
if (!SRC) {
  console.error('usage: node scripts/convert-kenney.mjs <Models dir>');
  process.exit(1);
}
const OUT = 'public/assets/kenney';
/** The pack's units: a 0.6 m kitchen cabinet is 3 units wide, so one unit is about 0.2 m. */
const UNIT = 0.2;
mkdirSync(OUT, { recursive: true });

const WANTED = [
  'bathroomCabinet', 'bathroomMirror', 'bathroomSink', 'bathtub', 'shower', 'toilet', 'washer',
  'bedDouble', 'bedSingle', 'bedBunk', 'cabinetBed', 'cabinetBedDrawer', 'bookcaseClosed', 'bookcaseClosedWide', 'bookcaseOpen', 'bookcaseClosedDoors',
  'kitchenCabinet', 'kitchenCabinetDrawer', 'kitchenCabinetUpper', 'kitchenCabinetUpperDouble', 'kitchenCabinetCornerInner', 'kitchenFridge', 'kitchenFridgeSmall', 'kitchenFridgeBuiltIn',
  'kitchenSink', 'kitchenStove', 'kitchenStoveElectric', 'kitchenMicrowave', 'kitchenBar', 'kitchenCoffeeMachine', 'kitchenBlender',
  'loungeSofa', 'loungeSofaLong', 'loungeSofaCorner', 'loungeChair', 'loungeChairRelax', 'loungeSofaOttoman',
  'table', 'tableRound', 'tableCoffee', 'tableCoffeeGlass', 'sideTable', 'sideTableDrawers', 'desk', 'chair', 'chairCushion', 'chairRounded', 'chairDesk', 'stoolBar', 'bench', 'benchCushion',
  'cabinetTelevision', 'televisionModern', 'lampRoundFloor', 'lampRoundTable', 'lampSquareTable', 'lampSquareFloor', 'lampSquareCeiling',
  'rugRectangle', 'rugRound', 'rugRounded', 'rugSquare', 'pillow', 'pillowLong', 'coatRack', 'coatRackStanding', 'plantSmall1', 'plantSmall2', 'plantSmall3', 'pottedPlant', 'trashcan', 'books', 'bear', 'radio', 'laptop', 'computerScreen', 'ceilingFan',
];

function parseMtl(path) {
  const out = new Map();
  if (!existsSync(path)) return out;
  let cur = null;
  for (const line of readFileSync(path, 'utf8').split(/\r?\n/)) {
    const p = line.trim().split(/\s+/);
    if (p[0] === 'newmtl') cur = p[1];
    else if (p[0] === 'Kd' && cur) out.set(cur, [Number(p[1]), Number(p[2]), Number(p[3])]);
  }
  return out;
}

/** PBR values by material name (the Kenney palette is named by what it is). */
function pbrFor(name) {
  const n = name.toLowerCase();
  if (n.includes('glass')) return { rough: 0.08, metal: 0.1, alpha: 0.35 };
  if (n.includes('metal') || n.includes('chrome') || n.includes('steel')) return { rough: 0.32, metal: 0.75 };
  if (n.includes('wood')) return { rough: 0.62, metal: 0 };
  if (n.includes('carpet') || n.includes('cloth') || n.includes('fabric') || n.includes('leather')) return { rough: 0.95, metal: 0 };
  if (n.includes('plastic') || n.includes('white')) return { rough: 0.45, metal: 0 };
  return { rough: 0.6, metal: 0 };
}

/**
 * Proportion fixes [x, y, z] applied after the unit scale, so kitchen modules are 0.6 m wide and about 0.6 m deep (the pack's are
 * chunkier) and a bath is a bath. Real-world references: base cabinet 0.6 x 0.6 x 0.9 m, bath about 1.7 x 0.75 m.
 */
const PROPORTION = {
  kitchenCabinet: [0.7, 1, 0.68], kitchenCabinetDrawer: [0.7, 1, 0.68], kitchenSink: [0.7, 1, 0.68], kitchenStove: [0.7, 1, 0.68], kitchenStoveElectric: [0.7, 1, 0.68],
  kitchenCabinetCornerInner: [0.7, 1, 0.68], kitchenCabinetUpper: [0.7, 1, 0.8], kitchenCabinetUpperDouble: [0.7, 1, 0.8], kitchenMicrowave: [0.8, 1, 0.8], kitchenCoffeeMachine: [0.8, 1, 0.8], kitchenBlender: [0.8, 1, 0.8],
  kitchenFridge: [0.8, 1, 1.15], kitchenFridgeSmall: [0.8, 1, 1.15], kitchenFridgeBuiltIn: [0.8, 1, 1.15],
  toilet: [0.72, 0.9, 0.78], bathtub: [0.72, 0.68, 0.68], shower: [1.35, 1, 1.0], bathroomSink: [0.85, 0.85, 0.85], bathroomCabinet: [0.8, 1, 0.8],
  bedDouble: [0.85, 1, 0.9], bedSingle: [0.9, 1, 0.9], washer: [0.8, 1, 0.8],
};

function parseObj(path, k = [1, 1, 1]) {
  const v = [];
  const vn = [];
  const groups = new Map(); // material -> { pos:[], nor:[] }
  let mat = 'default';
  const get = () => {
    if (!groups.has(mat)) groups.set(mat, { pos: [], nor: [] });
    return groups.get(mat);
  };
  const idx = (s, len) => {
    const i = Number(s);
    return i < 0 ? len + i : i - 1;
  };
  for (const line of readFileSync(path, 'utf8').split(/\r?\n/)) {
    const p = line.trim().split(/\s+/);
    if (p[0] === 'v') v.push([Number(p[1]) * UNIT * k[0], Number(p[2]) * UNIT * k[1], Number(p[3]) * UNIT * k[2]]);
    else if (p[0] === 'vn') vn.push([Number(p[1]), Number(p[2]), Number(p[3])]);
    else if (p[0] === 'usemtl') mat = p[1];
    else if (p[0] === 'f') {
      const corners = p.slice(1).map((c) => {
        const [a, , c3] = c.split('/');
        return { v: v[idx(a, v.length)], n: c3 ? vn[idx(c3, vn.length)] : null };
      });
      for (let i = 1; i + 1 < corners.length; i++) {
        const tri = [corners[0], corners[i], corners[i + 1]];
        const [a, b, c] = tri.map((t) => t.v);
        const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
        const e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
        let fn = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
        const l = Math.hypot(...fn) || 1;
        fn = fn.map((x) => x / l);
        const g = get();
        for (const t of tri) {
          g.pos.push(...t.v);
          g.nor.push(...(t.n ?? fn));
        }
      }
    }
  }
  return groups;
}

/** Fixtures that are glazed ceramic or enamel: every non-metal, non-glass material is glossy. */
const GLOSSY = /^(bathroom|bathtub|shower|toilet|kitchenSink|kitchenFridge|kitchenStove|kitchenMicrowave|washer)/;

function writeGlb(groups, mtl, file, glossy) {
  const bufs = [];
  let offset = 0;
  const views = [];
  const accessors = [];
  const prims = [];
  const mats = [];
  const push = (arr) => {
    const b = Buffer.from(new Float32Array(arr).buffer);
    views.push({ buffer: 0, byteOffset: offset, byteLength: b.length, target: 34962 });
    bufs.push(b);
    offset += b.length;
    return views.length - 1;
  };
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const [name, g] of groups) {
    if (g.pos.length === 0) continue;
    const kd = mtl.get(name) ?? [0.8, 0.8, 0.8];
    const pb = pbrFor(name);
    if (glossy && pb.metal === 0 && !pb.alpha) pb.rough = 0.26;
    const pmin = [Infinity, Infinity, Infinity];
    const pmax = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < g.pos.length; i += 3) for (let k = 0; k < 3; k++) {
      pmin[k] = Math.min(pmin[k], g.pos[i + k]);
      pmax[k] = Math.max(pmax[k], g.pos[i + k]);
      min[k] = Math.min(min[k], g.pos[i + k]);
      max[k] = Math.max(max[k], g.pos[i + k]);
    }
    const pv = push(g.pos);
    const nv = push(g.nor);
    accessors.push({ bufferView: pv, componentType: 5126, count: g.pos.length / 3, type: 'VEC3', min: pmin, max: pmax });
    accessors.push({ bufferView: nv, componentType: 5126, count: g.nor.length / 3, type: 'VEC3' });
    mats.push({
      name,
      pbrMetallicRoughness: { baseColorFactor: [...kd, pb.alpha ?? 1], metallicFactor: pb.metal, roughnessFactor: pb.rough },
      ...(pb.alpha ? { alphaMode: 'BLEND' } : {}),
      doubleSided: true,
    });
    prims.push({ attributes: { POSITION: accessors.length - 2, NORMAL: accessors.length - 1 }, material: mats.length - 1 });
  }
  const bin = Buffer.concat(bufs);
  const json = {
    asset: { version: '2.0', generator: 'worldweaver convert-kenney (Kenney Furniture Pack, CC0)' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0 }],
    meshes: [{ primitives: prims }],
    materials: mats,
    accessors,
    bufferViews: views,
    buffers: [{ byteLength: bin.length }],
  };
  let js = Buffer.from(JSON.stringify(json));
  js = Buffer.concat([js, Buffer.alloc((4 - (js.length % 4)) % 4, 0x20)]);
  const binPad = Buffer.concat([bin, Buffer.alloc((4 - (bin.length % 4)) % 4)]);
  const head = Buffer.alloc(12);
  head.writeUInt32LE(0x46546c67, 0);
  head.writeUInt32LE(2, 4);
  head.writeUInt32LE(12 + 8 + js.length + 8 + binPad.length, 8);
  const jh = Buffer.alloc(8);
  jh.writeUInt32LE(js.length, 0);
  jh.writeUInt32LE(0x4e4f534a, 4);
  const bh = Buffer.alloc(8);
  bh.writeUInt32LE(binPad.length, 0);
  bh.writeUInt32LE(0x004e4942, 4);
  writeFileSync(file, Buffer.concat([head, jh, js, bh, binPad]));
  return { size: [max[0] - min[0], max[1] - min[1], max[2] - min[2]].map((x) => Math.round(x * 1000) / 1000), materials: [...groups.keys()] };
}

const sizes = {};
const allMats = new Set();
for (const name of WANTED) {
  const obj = join(SRC, `${name}.obj`);
  if (!existsSync(obj)) {
    console.log(`skip ${name}: not in pack`);
    continue;
  }
  const id = `kn_${name}`;
  const r = writeGlb(parseObj(obj, PROPORTION[name]), parseMtl(join(SRC, `${name}.mtl`)), join(OUT, `${id}.glb`));
  sizes[id] = r.size;
  for (const m of r.materials) allMats.add(m);
}
const body = Object.entries(sizes)
  .map(([k, v]) => `  ${JSON.stringify(k)}: [${v.join(', ')}],`)
  .join('\n');
writeFileSync(
  'src/scenekit/kenney.generated.ts',
  `/**\n * GENERATED by scripts/convert-kenney.mjs from the CC0 Kenney Furniture Pack (www.kenney.nl). Do not edit.\n * Bounding-box size [x, y, z] of each converted model, in metres.\n */\nexport const KENNEY_SIZES: Readonly<Record<string, readonly [number, number, number]>> = {\n${body}\n};\n`,
);
console.log(`converted ${Object.keys(sizes).length} models`);
console.log('materials:', [...allMats].sort().join(', '));



