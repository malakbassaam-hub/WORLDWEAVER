/**
 * Photoreal alpine village — vertical slice (separate page; not the studio
 * default). Real-time three.js: HDRI image-based lighting (Poly Haven
 * alps_field, also the far horizon), a sun aligned with the HDRI's brightest
 * point, PBR terrain, a flowing shallow river with PBR glints,
 * procedural chalets with CC0 PBR textures, and CC0 Poly Haven models
 * (firs, shrubs, rocks, grass, flowers, café sets, lamps, benches).
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { buildChalet, buildChurch, buildFootbridge, buildParasol, buildStoneBridge, type Props } from './buildings';
import { bakeByMaterial, instanceShared } from './batch';
import { buildGrass } from './grass';
import { setMaxAnisotropy } from './pbr';
import { buildTerrain, FALL_TIERS, fbm, heightAt, POOL, RIVER_HALF_WIDTH, riverZ, WATER_LEVEL } from './terrain';

const A = '/assets/photoreal';
/** `?lite`: about 15% of the vegetation, for smoke tests on software WebGL. */
const query = new URLSearchParams(location.search);
const DENSITY = query.has('density') ? Math.min(1, Math.max(0.05, Number(query.get('density')) || 1)) : query.has('lite') ? 0.15 : 1;
const status = document.getElementById('status')!;
const phases: Record<string, number> = {};
let phaseStart = performance.now();
let phaseName = 'start';
/** Status text plus per-phase timing (window.__photoreal.phases). */
const say = (t: string) => {
  const now = performance.now();
  phases[phaseName] = Math.round(now - phaseStart);
  phaseName = t.replace(/[^A-Za-z ]/g, '').trim();
  phaseStart = now;
  status.textContent = t;
};

interface Ready {
  ready: boolean;
  error: string | null;
  loadMs: number;
  gpu: string;
  views: Record<string, () => void>;
  frameStats: (frames: number) => Promise<{ avgMs: number; p95Ms: number; fps: number }>;
  info: () => { calls: number; triangles: number; textures: number; geometries: number };
  objects: () => { kind: string; name: string }[];
  batch?: { instancedCopiesSaved: number; meshesBaked: number };
  software?: boolean;
  contextLost?: number;
}
const api: Ready = { ready: false, error: null, loadMs: 0, gpu: 'unknown', views: {}, frameStats: async () => ({ avgMs: 0, p95Ms: 0, fps: 0 }), info: () => ({ calls: 0, triangles: 0, textures: 0, geometries: 0 }), objects: () => [] };
(window as unknown as { __photoreal: Ready }).__photoreal = api;
(api as unknown as { phases: Record<string, number> }).phases = phases;

const t0 = performance.now();
const canvas = document.getElementById('view') as HTMLCanvasElement;
function createRenderer():THREE.WebGLRenderer {
  const compatible=query.get('graphics')==='compatible';
  try { return new THREE.WebGLRenderer({canvas,antialias:!compatible,powerPreference:compatible?'default':'high-performance'}); }
  catch (error) {
    if(compatible)throw error;
    // Some shared/integrated GPUs refuse a high-performance multisampled context.
    return new THREE.WebGLRenderer({canvas,antialias:false,powerPreference:'default'});
  }
}
const renderer = createRenderer();
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
setMaxAnisotropy(renderer.capabilities.getMaxAnisotropy());
// A lost context renders nothing while rAF keeps running, so it must be reported,
// never mistaken for a fast frame (Windows resets the GPU after a 2 s draw).
canvas.addEventListener('webglcontextlost', () => {
  api.contextLost = (api.contextLost ?? 0) + 1;
  say('WebGL context lost (GPU reset). Reload the page.');
});
{
  const gl = renderer.getContext();
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  api.gpu = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
  api.software = /swiftshader|llvmpipe|software|basic render/i.test(api.gpu);
}

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.3, 4000);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.autoRotate = false;
// Allow looking up at mountains and the church tower from street level; the
// ground clamp in frame() keeps the camera above the terrain instead.
controls.maxPolarAngle = Math.PI * 0.62;
controls.minDistance = 2;
controls.maxDistance = 900;

// ---------------------------------------------------------------- lighting

const sun = new THREE.DirectionalLight(0xfff1dc, 3.2);
sun.castShadow = true;
// 2048² on integrated GPUs with shared memory (4096² is 4x the memory and fill cost).
sun.shadow.mapSize.set(2048, 2048);
const sc = sun.shadow.camera;
sc.left = -110;
sc.right = 110;
sc.top = 110;
sc.bottom = -110;
sc.near = 10;
sc.far = 700;
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.6;
scene.add(sun, sun.target);
// Light aerial perspective; the HDRI horizon supplies the distant haze.
scene.fog = new THREE.FogExp2(0xaec3d6, 0.00045);

/** Direction of the brightest texel of an equirectangular HDR (the sun). */
function sunDirection(tex: THREE.DataTexture): THREE.Vector3 {
  const { data, width, height } = tex.image as { data: Float32Array | Uint16Array; width: number; height: number };
  const toF = data instanceof Uint16Array ? THREE.DataUtils.fromHalfFloat : (v: number) => v;
  let best = -1;
  let bi = 0;
  for (let y = 0; y < height / 2; y += 2) {
    for (let x = 0; x < width; x += 2) {
      const i = (y * width + x) * 4;
      const l = toF(data[i]!) * 0.2126 + toF(data[i + 1]!) * 0.7152 + toF(data[i + 2]!) * 0.0722;
      if (l > best) {
        best = l;
        bi = y * width + x;
      }
    }
  }
  const u = (bi % width) / width;
  const v = Math.floor(bi / width) / height;
  const phi = u * Math.PI * 2;
  const theta = v * Math.PI;
  return new THREE.Vector3(-Math.cos(phi) * Math.sin(theta), Math.cos(theta), Math.sin(phi) * Math.sin(theta)).normalize();
}

// ---------------------------------------------------------------- assets

const gltf = new GLTFLoader();
gltf.setMeshoptDecoder(MeshoptDecoder);
async function model(id: string): Promise<THREE.Object3D> {
  const g = await gltf.loadAsync(`${A}/models/${id}/${id}.opt.glb`);
  g.scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.castShadow = true;
    m.receiveShadow = true;
    const mat = m.material as THREE.MeshStandardMaterial;
    if (mat.transparent || mat.alphaTest > 0) {
      // Foliage cards. A high alpha test erases needles at a distance (mipmapped
      // alpha averages below the threshold), leaving bare trunks. Alpha-to-coverage
      // with MSAA keeps soft card edges and stable depth under instancing.
      mat.transparent = false;
      mat.alphaTest = 0.2;
      mat.alphaToCoverage = true;
      mat.depthWrite = true;
      mat.side = THREE.DoubleSide;
    }
  });
  return g.scene;
}

/**
 * Distance-culled chunks: InstancedMeshes are culled as a whole, so instances
 * are split into square cells (frustum culling then works per cell), and each
 * cell can be hidden beyond `maxDist` or swap level of detail at `lodDist`.
 */
interface Chunk {
  readonly centre: THREE.Vector3;
  readonly near: THREE.Object3D;
  readonly far: THREE.Object3D | null;
  readonly lodDist: number;
  readonly maxDist: number;
}
const chunks: Chunk[] = [];

function instancedCopy(src: THREE.Object3D, transforms: readonly THREE.Matrix4[], castShadow: boolean): THREE.Group {
  const out = new THREE.Group();
  src.updateMatrixWorld(true);
  src.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || transforms.length === 0) return;
    const im = new THREE.InstancedMesh(m.geometry, m.material, transforms.length);
    const local = m.matrixWorld;
    transforms.forEach((t, i) => im.setMatrixAt(i, new THREE.Matrix4().multiplyMatrices(t, local)));
    im.castShadow = castShadow && m.castShadow;
    im.receiveShadow = true;
    im.computeBoundingSphere();
    out.add(im);
  });
  return out;
}

/** Each mesh of `src` (and optional far LOD) as chunked InstancedMeshes for the given transforms. */
function instance(src: THREE.Object3D, transforms: THREE.Matrix4[], name: string, opts: { cell?: number; maxDist?: number; far?: THREE.Object3D; lodDist?: number; castShadow?: boolean } = {}): THREE.Group {
  const cell = opts.cell ?? 60;
  const out = new THREE.Group();
  out.name = name;
  const cells = new Map<string, THREE.Matrix4[]>();
  const p = new THREE.Vector3();
  for (const t of transforms) {
    p.setFromMatrixPosition(t);
    const key = `${Math.floor(p.x / cell)},${Math.floor(p.z / cell)}`;
    (cells.get(key) ?? cells.set(key, []).get(key)!).push(t);
  }
  for (const list of cells.values()) {
    const centre = list.reduce((c, t) => c.add(p.setFromMatrixPosition(t)), new THREE.Vector3()).divideScalar(list.length);
    const near = instancedCopy(src, list, opts.castShadow ?? true);
    const far = opts.far ? instancedCopy(opts.far, list, opts.castShadow ?? true) : null;
    out.add(near);
    if (far) out.add(far);
    chunks.push({ centre, near, far, lodDist: opts.lodDist ?? Infinity, maxDist: opts.maxDist ?? Infinity });
  }
  return out;
}

function updateChunks(cam: THREE.Vector3): void {
  for (const c of chunks) {
    const d = c.centre.distanceTo(cam);
    const shown = d <= c.maxDist;
    const useFar = c.far !== null && d > c.lodDist;
    c.near.visible = shown && !useFar;
    if (c.far) c.far.visible = shown && useFar;
  }
}

/** Splits a multi-tree scene into separate variants (top-level children), each moved to the origin. */
function variants(root: THREE.Object3D): THREE.Object3D[] {
  const kids = root.children.length === 1 && root.children[0]!.children.length > 1 ? root.children[0]!.children : root.children;
  return kids.map((k) => {
    const holder = new THREE.Group();
    const c = k.clone();
    holder.add(c);
    const box = new THREE.Box3().setFromObject(holder);
    const centre = box.getCenter(new THREE.Vector3());
    c.position.x -= centre.x;
    c.position.z -= centre.z;
    c.position.y -= box.min.y;
    return holder;
  });
}

let seed = 1234567;
const rnd = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};
const place = (x: number, z: number, s: number, ry = rnd() * Math.PI * 2, sink = 0) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, heightAt(x, z) - sink, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(s, s, s));
const slopeAt = (x: number, z: number) => Math.hypot(heightAt(x + 1, z) - heightAt(x - 1, z), heightAt(x, z + 1) - heightAt(x, z - 1)) / 2;
const distRiver = (x: number, z: number) => Math.abs(z - riverZ(x));

// Village layout: chalets on both banks along a riverside street.
const HOUSES: { x: number; side: 1 | -1; w: number; d: number; floors: 2 | 3; roof: 'roofGrey' | 'roofRed'; shutter: 'shutterGreen' | 'shutterRed'; balconies: boolean }[] = [
  { x: -62, side: 1, w: 11, d: 12, floors: 3, roof: 'roofGrey', shutter: 'shutterGreen', balconies: true },
  { x: -42, side: 1, w: 10, d: 11, floors: 2, roof: 'roofRed', shutter: 'shutterRed', balconies: false },
  { x: -20, side: 1, w: 12, d: 13, floors: 3, roof: 'roofGrey', shutter: 'shutterGreen', balconies: true },
  { x: 2, side: 1, w: 10, d: 11, floors: 2, roof: 'roofRed', shutter: 'shutterGreen', balconies: true },
  { x: 24, side: 1, w: 11, d: 12, floors: 3, roof: 'roofGrey', shutter: 'shutterRed', balconies: true },
  { x: 46, side: 1, w: 10, d: 10, floors: 2, roof: 'roofGrey', shutter: 'shutterGreen', balconies: false },
  { x: -50, side: -1, w: 11, d: 12, floors: 2, roof: 'roofRed', shutter: 'shutterGreen', balconies: true },
  { x: -10, side: -1, w: 12, d: 12, floors: 3, roof: 'roofGrey', shutter: 'shutterGreen', balconies: true },
  { x: 36, side: -1, w: 10, d: 11, floors: 2, roof: 'roofRed', shutter: 'shutterRed', balconies: true },
];
const HOUSE_SETBACK = 21; // metres from river centre line to house centre

async function build(): Promise<void> {
  say('Loading sky (HDRI)…');
  const hdr = await new HDRLoader().loadAsync(`${A}/hdri/alps_field_2k.hdr`);
  hdr.mapping = THREE.EquirectangularReflectionMapping;
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromEquirectangular(hdr).texture;
  scene.background = hdr;
  scene.backgroundIntensity = 1.0;
  scene.environmentIntensity = 0.85;
  const dir = sunDirection(hdr);
  if (dir.y < 0.15) dir.y = 0.45;
  dir.normalize();
  sun.position.copy(dir.clone().multiplyScalar(400));
  sun.target.position.set(0, 0, 0);

  say('Building terrain…');
  scene.add(buildTerrain());

  // River surface: a flat ribbon along the channel.
  const ribbon = new THREE.BufferGeometry();
  const pts: number[] = [];
  const idx: number[] = [];
  const N = 220;
  for (let i = 0; i <= N; i++) {
    // From the plunge pool below the falls downstream through the village.
    const x = POOL.x - 8 + ((400 - POOL.x + 8) * i) / N;
    const z = riverZ(x);
    pts.push(x, 0, z - RIVER_HALF_WIDTH - 1.5, x, 0, z + RIVER_HALF_WIDTH + 1.5);
    if (i < N) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  ribbon.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  ribbon.setAttribute('uv', new THREE.Float32BufferAttribute(pts.flatMap((_, i) => (i % 3 === 0 ? [pts[i]! / 30, pts[i + 2]! / 30] : [])), 2));
  ribbon.setIndex(idx);
  ribbon.computeVertexNormals();
  const tl = new THREE.TextureLoader();
  // Water surface. three.js Water2 was used first: on the Intel GPU it rendered
  // the channel as an opaque grass-green sheet and its two extra scene passes
  // cost 164 ms of a 378 ms frame. The stream is about 0.4 m deep, so the bed
  // (darkened with depth in the terrain shader) carries most of the look. Two
  // thin layers sit on top, both driven by moving normal maps:
  // - 'river': a cool, slightly turbid tint with normal blending;
  // - 'river-glints': additive PBR specular only (sun glints and the Fresnel
  //   reflection of the HDRI sky, strongest at grazing angles).
  const flowA = tl.load(`${A}/water/Water_1_M_Normal.jpg`);
  const flowB = tl.load(`${A}/water/Water_2_M_Normal.jpg`);
  for (const t of [flowA, flowB]) (t.wrapS = t.wrapT = THREE.RepeatWrapping), t.repeat.set(1.6, 1.6);
  const water = new THREE.Mesh(
    ribbon,
    new THREE.MeshStandardMaterial({ color: 0x2c4a44, roughness: 1, metalness: 0, normalMap: flowA, normalScale: new THREE.Vector2(0.3, 0.3), envMapIntensity: 0, transparent: true, opacity: 0.32, depthWrite: false }),
  );
  water.position.y = WATER_LEVEL;
  water.name = 'river';
  water.renderOrder = 1;
  scene.add(water);
  const glint = new THREE.Mesh(
    ribbon,
    new THREE.MeshStandardMaterial({ color: 0x000000, roughness: 0.05, metalness: 0, normalMap: flowB, normalScale: new THREE.Vector2(0.55, 0.55), envMapIntensity: 0.9, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  glint.position.y = WATER_LEVEL + 0.01;
  glint.name = 'river-glints';
  glint.renderOrder = 2;
  scene.add(glint);
  // Debug: `?nowater` hides the water surfaces to inspect the river bed.
  if (query.has('nowater')) water.visible = glint.visible = false;
  ticks.push((t) => {
    flowA.offset.set(t * 0.05, t * 0.004);
    flowB.offset.set(t * 0.035, -t * 0.008);
  });

  say('Loading models…');
  const [fir, shrubs, boulder, rocks, grassA, grassB, gazania, ursinia, planter, cafe, lamp, bench] = await Promise.all([
    model('fir_tree_01'),
    Promise.all(['shrub_01', 'shrub_02', 'shrub_03', 'shrub_04'].map(model)),
    model('boulder_01'),
    model('coast_rocks_01'),
    model('grass_medium_01'),
    model('grass_medium_02'),
    model('flower_gazania'),
    model('flower_ursinia'),
    model('planter_box_01'),
    model('outdoor_table_chair_set_01'),
    model('street_lamp_02'),
    model('painted_wooden_bench'),
  ]);
  // Balcony blooms: the gazania model's small blossom meshes only (the large leaf
  // rosettes are 1.4k to 2.6k triangles each and invisible inside a planter).
  const bloom = gazania.clone();
  const big: THREE.Object3D[] = [];
  bloom.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh && (m.geometry.index?.count ?? 0) > 1800) big.push(m);
  });
  big.forEach((m) => m.removeFromParent());
  const props: Props = { planter, flower: bloom };

  say('Building village…');
  const village = new THREE.Group();
  village.name = 'village';
  scene.add(village);
  for (const [i, h] of HOUSES.entries()) {
    const z = riverZ(h.x) + h.side * HOUSE_SETBACK;
    const house = buildChalet({ width: h.w, depth: h.d, floors: h.floors, roof: h.roof, shutter: h.shutter, balconies: h.balconies, seed: i + 3 }, props);
    // Gable faces the river.
    house.rotation.y = h.side > 0 ? Math.PI : 0;
    house.position.set(h.x, Math.min(heightAt(h.x - 4, z), heightAt(h.x + 4, z), heightAt(h.x, z - 4), heightAt(h.x, z + 4)) + 0.05, z);
    house.name = `Chalet ${i + 1}`;
    village.add(house);
  }
  const church = buildChurch();
  // Upstream on the south bank, so the tower rises in the opening view.
  const cx = -78;
  const cz = riverZ(cx) - 30;
  church.position.set(cx, heightAt(cx, cz) - 0.3, cz);
  church.rotation.y = Math.PI * 0.08;
  church.name = 'Church of St. Martin';
  village.add(church);

  // Arched stone bridge downstream of the camera, timber footbridge upstream.
  const bx = 14;
  // Arch springs from the banks just above the water; the deck humps over it.
  const bridge = buildStoneBridge(RIVER_HALF_WIDTH * 2 + 1, 4.6, WATER_LEVEL + 0.4, 3.8, heightAt(bx, riverZ(bx) + 12) + 0.1);
  bridge.rotation.y = Math.PI / 2;
  bridge.position.set(bx, 0, riverZ(bx));
  bridge.name = 'Stone bridge';
  village.add(bridge);
  const fx = -34;
  const foot = buildFootbridge(RIVER_HALF_WIDTH * 2 + 4, 1.4);
  foot.rotation.y = Math.PI / 2;
  foot.position.set(fx, 0, riverZ(fx));
  foot.name = 'Footbridge';
  village.add(foot);

  // Riverside café: tables and parasols on the north bank terrace.
  for (let k = 0; k < 5; k++) {
    const x = -8 + k * 4.2;
    const z = riverZ(x) + 10.5;
    const t = cafe.clone();
    t.position.set(x, heightAt(x, z), z);
    t.rotation.y = rnd() * Math.PI;
    village.add(t);
    if (k % 2 === 0) {
      const p = buildParasol();
      p.position.set(x + 0.2, heightAt(x, z), z + 0.1);
      village.add(p);
    }
  }
  for (let x = -70; x <= 60; x += 16) {
    for (const side of [1, -1]) {
      const z = riverZ(x) + side * 9;
      const l = lamp.clone();
      l.position.set(x, heightAt(x, z), z);
      village.add(l);
    }
  }
  for (const x of [-26, 8, 32]) {
    const z = riverZ(x) - 9.5;
    const b = bench.clone();
    b.position.set(x, heightAt(x, z), z);
    b.rotation.y = 0;
    village.add(b);
  }

  say('Planting forests and meadows…');
  // Firs: forested slopes, thinning with altitude; never on the village floor or steep rock.
  // Budget: variant a (122k triangles) is never instanced; b (66k) only in dense
  // groves near the valley; c (14k) elsewhere. 520 firs is about 9.5M triangles.
  // LOD per 60 m cell: variant b (66k triangles) within 140 m of the camera,
  // variant c (14k) beyond; cells beyond 650 m are hidden (the HDRI horizon has
  // the far forests). Variant a (122k) is not used.
  const firVariants = variants(fir);
  const firNear = firVariants[Math.min(1, firVariants.length - 1)]!;
  const firFar = firVariants[firVariants.length - 1]!;
  const firTransforms: THREE.Matrix4[] = [];
  const firCap = Math.round(420 * DENSITY);
  for (let i = 0; i < 12000 && firTransforms.length < firCap; i++) {
    const x = (rnd() - 0.5) * 1000;
    const z = (rnd() - 0.5) * 1000;
    const d = distRiver(x, z);
    if (d < 28 || slopeAt(x, z) > 0.7) continue;
    // Groves, not a uniform carpet: noise decides where forest stands.
    const density = fbm(x / 70 + 3, z / 70 - 2, 3);
    if (density < 0.5) continue;
    // Keep the village floor and its meadows open.
    if (x > -100 && x < 90 && d < 60) continue;
    firTransforms.push(place(x, z, 0.8 + rnd() * 0.6, undefined, 0.2));
  }
  scene.add(instance(firNear, firTransforms, 'firs', { cell: 60, far: firFar, lodDist: 140, maxDist: 650 }));

  // Riverbanks: boulders, rocks, shrubs, grass and flowers.
  const bank = (min: number, max: number, wanted: number, scale: [number, number], sink: number) => {
    const count = Math.max(1, Math.round(wanted * DENSITY));
    const out: THREE.Matrix4[] = [];
    for (let i = 0; i < count * 6 && out.length < count; i++) {
      const x = (rnd() - 0.5) * 300;
      const side = rnd() < 0.5 ? -1 : 1;
      const z = riverZ(x) + side * (min + rnd() * (max - min));
      out.push(place(x, z, scale[0] + rnd() * (scale[1] - scale[0]), undefined, sink));
    }
    return out;
  };
  // Several Poly Haven plant models are sheets of separate clumps (grass_medium_01
  // has 17, about 19k triangles in total). Each placement must take ONE clump, not
  // the whole sheet: instancing the sheet cost about 13M triangles per frame.
  const scatter = (src: THREE.Object3D, transforms: THREE.Matrix4[], name: string, opts: Parameters<typeof instance>[3]) => {
    const kinds = variants(src);
    const sets: THREE.Matrix4[][] = kinds.map(() => []);
    transforms.forEach((t) => sets[Math.floor(rnd() * kinds.length)]!.push(t));
    const g = new THREE.Group();
    g.name = name;
    kinds.forEach((k, i) => sets[i]!.length && g.add(instance(k, sets[i]!, `${name}-${i}`, opts)));
    return g;
  };
  // Small plants are only drawn near the camera (and cast no shadow: the static
  // shadow map would otherwise need them all); rocks are visible further.
  scene.add(instance(boulder, bank(RIVER_HALF_WIDTH - 1.5, RIVER_HALF_WIDTH + 1.5, 110, [0.5, 1.3], 0.3), 'boulders', { cell: 40, maxDist: 260 }));
  // Stones in the stream bed, many breaking the surface (boulder_01 is a 5 m
  // proxy, so 0.12 to 0.32 scale gives 0.6 to 1.6 m stones). Sunk to half height.
  scene.add(instance(boulder, bank(0.4, RIVER_HALF_WIDTH - 1.2, 170, [0.12, 0.32], 0.2), 'stream-stones', { cell: 30, maxDist: 220 }));
  // coast_rocks_01 is 68k triangles per copy: few, small, and only near the camera.
  // At 0.25+ scale these slabs formed a pale "sand bar" across the channel; kept
  // small and on the waterline at the bank edge.
  scene.add(instance(rocks, bank(RIVER_HALF_WIDTH - 0.8, RIVER_HALF_WIDTH + 0.6, 24, [0.09, 0.16], 0.15), 'river-rocks', { cell: 40, maxDist: 120 }));
  // shrub_01 is 78k triangles; the three lighter shrubs carry the banks.
  shrubs.forEach((s, i) => scene.add(instance(s, bank(RIVER_HALF_WIDTH + 2, RIVER_HALF_WIDTH + 9, i === 0 ? 10 : 50, [0.9, 1.6], 0.05), `shrubs-${i}`, { cell: 40, maxDist: 220 })));
  scene.add(scatter(grassA, bank(RIVER_HALF_WIDTH + 0.3, 34, 2600, [0.9, 1.5], 0.02), 'grass-a', { cell: 25, maxDist: 75, castShadow: false }));
  scene.add(scatter(grassB, bank(RIVER_HALF_WIDTH + 0.3, 34, 1600, [0.9, 1.5], 0.02), 'grass-b', { cell: 25, maxDist: 75, castShadow: false }));
  scene.add(scatter(gazania, bank(RIVER_HALF_WIDTH + 1.5, 10, 700, [1.0, 1.6], 0.0), 'flowers-gazania', { cell: 25, maxDist: 70, castShadow: false }));
  scene.add(scatter(ursinia, bank(RIVER_HALF_WIDTH + 1.5, 16, 700, [1.0, 1.6], 0.0), 'flowers-ursinia', { cell: 25, maxDist: 70, castShadow: false }));

  // Meadow grass field around the camera. Not on the river and its pebble margin,
  // steep rock, house plots, the café terrace or the bridge approaches.
  const plots = HOUSES.map((h) => ({ x: h.x, z: riverZ(h.x) + h.side * HOUSE_SETBACK, r: Math.max(h.w, h.d) / 2 + 2.5 }));
  const grass = buildGrass(heightAt, (x, z) => {
    const d = distRiver(x, z);
    if (d < RIVER_HALF_WIDTH + 1.2 || heightAt(x, z) < 0.35) return 0;
    if (slopeAt(x, z) > 0.55) return 0;
    if (plots.some((p) => Math.hypot(x - p.x, z - p.z) < p.r)) return 0;
    if (x > -11 && x < 12 && d > 8 && d < 13.5) return 0; // café terrace
    if (Math.abs(x - bx) < 3 && d < 16) return 0; // bridge approach
    return 1;
  });
  scene.add(grass.mesh);
  ticks.push((t) => grass.update(camera, t));

  // Waterfall: tiered cascade where the river leaves the western mountains.
  scene.add(buildWaterfall());

  say('Batching static geometry…');
  const callsSaved = instanceShared(village);
  let baked = 0;
  for (const c of village.children) if (c.userData.kind && c.userData.kind !== 'parasol') baked += bakeByMaterial(c);
  api.batch = { instancedCopiesSaved: callsSaved, meshesBaked: baked };
  // Sun, terrain and buildings are static: render the shadow map once (again after edits).
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;

  api.loadMs = Math.round(performance.now() - t0);
  api.ready = true;
  say(`Ready in ${(api.loadMs / 1000).toFixed(1)} s · ${api.gpu}`);
  setTimeout(() => (status.style.opacity = '0'), 4000);
  api.objects = () => village.children.filter((c) => c.userData.kind).map((c) => ({ kind: String(c.userData.kind), name: c.name }));
}

/** Cascade: an animated foam/water sheet laid over the terrain profile, plus mist sprites at each drop. */
function buildWaterfall(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'Waterfall';
  // From the upper plateau over both tiers to the plunge pool.
  const x0 = FALL_TIERS[1].x - 45;
  const x1 = POOL.x - 2;
  const N = 140;
  const width = 7;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  let along = 0;
  let prev: THREE.Vector3 | null = null;
  for (let i = 0; i <= N; i++) {
    const x = x0 + ((x1 - x0) * i) / N;
    const z = riverZ(x);
    const y = Math.max(WATER_LEVEL, heightAt(x, z) + 0.25);
    const p = new THREE.Vector3(x, y, z);
    if (prev) along += p.distanceTo(prev);
    prev = p;
    pos.push(x, y, z - width / 2, x, y, z + width / 2);
    uv.push(0, along / 6, 1, along / 6);
    if (i < N) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 } },
    vertexShader: 'varying vec2 vUv; varying vec3 vN; void main(){ vUv = uv; vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position + normal * 0.15, 1.0); }',
    fragmentShader: `uniform float uTime; varying vec2 vUv; varying vec3 vN;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
void main(){
  float steep = 1.0 - clamp(abs(vN.y), 0.0, 1.0);
  vec2 p = vec2(vUv.x * 9.0, vUv.y * 2.0 - uTime * (0.6 + steep * 2.4));
  float streak = n(p * vec2(1.0, 0.35)) * 0.6 + n(p * vec2(2.3, 0.8)) * 0.4;
  float edge = smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x);
  float foam = smoothstep(0.35, 0.8, streak) * (0.45 + steep * 0.9);
  vec3 col = mix(vec3(0.62, 0.72, 0.74), vec3(0.98), clamp(foam + steep * 0.45, 0.0, 1.0));
  // Only falling water is drawn: the flat reaches above the cliffs are hidden by
  // the lip from the valley and looked like floating slabs.
  float falling = smoothstep(0.3, 0.6, steep);
  gl_FragColor = vec4(col, edge * falling * clamp(0.45 + foam + steep * 0.5, 0.0, 0.96));
}`,
  });
  const sheet = new THREE.Mesh(geo, mat);
  g.add(sheet);
  // Mist where the slope breaks (sprite billboards, slowly drifting).
  const mistTex = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const x = c.getContext('2d')!;
    const grd = x.createRadialGradient(64, 64, 4, 64, 64, 64);
    grd.addColorStop(0, 'rgba(255,255,255,0.55)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = grd;
    x.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  })();
  const mists: THREE.Sprite[] = [];
  for (let i = 1; i < N; i += 6) {
    const xa = x0 + ((x1 - x0) * i) / N;
    const drop = heightAt(xa - 2, riverZ(xa - 2)) - heightAt(xa + 2, riverZ(xa + 2));
    if (drop < 2.5) continue;
    for (let k = 0; k < 3; k++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: mistTex, depthWrite: false, transparent: true, opacity: 0.5 }));
      s.position.set(xa + 3 + k, heightAt(xa + 3, riverZ(xa)) + 1.5 + k, riverZ(xa) + (k - 1) * 2);
      s.scale.setScalar(9 + k * 3);
      s.userData.base = s.position.clone();
      mists.push(s);
      g.add(s);
    }
  }
  g.onBeforeRender = () => {};
  g.userData.tick = (t: number) => {
    mat.uniforms.uTime!.value = t;
    mists.forEach((s, i) => {
      const b = s.userData.base as THREE.Vector3;
      s.position.set(b.x + Math.sin(t * 0.3 + i) * 1.2, b.y + Math.sin(t * 0.5 + i * 2) * 0.6, b.z);
    });
  };
  ticks.push(g.userData.tick as (t: number) => void);
  return g;
}

// ---------------------------------------------------------------- views, intro, loop

const ticks: ((t: number) => void)[] = [];
const VIEWS: Record<string, { pos: [number, number, number]; target: [number, number, number] }> = {
  // Near the river, downstream, looking up the valley: bridge, houses, the falls.
  opening: { pos: [62, 2.6, riverZ(62) + 7], target: [-60, 9, riverZ(-60) - 2] },
  street: { pos: [-14, 2.9, riverZ(-14) + 13], target: [-36, 6, riverZ(-36) + 21] },
  bridge: { pos: [32, 1.9, riverZ(32) + 3], target: [14, 2, riverZ(14)] },
  waterfall: { pos: [-82, 4, riverZ(-82) + 10], target: [-128, 16, riverZ(-128)] },
  balcony: { pos: [-20 - 1, 7.5, riverZ(-20) + HOUSE_SETBACK - 12], target: [-20, 6, riverZ(-20) + HOUSE_SETBACK - 6] },
  flowers: { pos: [6, 1.6, riverZ(6) + 9], target: [-2, 0.4, riverZ(-2) + 7.5] },
  aerial: { pos: [140, 90, 120], target: [-20, 10, -20] },
};
function setView(name: string): void {
  const v = VIEWS[name]!;
  camera.position.set(...v.pos);
  controls.target.set(...v.target);
  controls.update();
}
for (const name of Object.keys(VIEWS)) api.views[name] = () => setView(name);
controls.addEventListener('start', () => {
  pauseCinematic();
});
(api as unknown as { playCinematic: () => void }).playCinematic = playCinematic;
(api as unknown as { pauseCinematic: () => void }).pauseCinematic = pauseCinematic;
(api as unknown as { resetCinematicView: () => void }).resetCinematicView = resetCinematicView;
(api as unknown as { cinematicPaused: () => boolean }).cinematicPaused = () => cinematicPaused;

const CINEMATIC_KEYFRAMES: { t: number; pos: [number, number, number]; target: [number, number, number] }[] = [
  // Original owner-approved motion (rhythm/perspective preserved). Only unsafe keyframes are
  // locally corrected by correctCinematicRoute() below — this is NOT a high-altitude flyover.
  { t: 0, pos: [72, 26, riverZ(72) + 46], target: [-18, 9, riverZ(-18)] },
  { t: 0.16, pos: [52, 16, riverZ(52) + 24], target: [-34, 7, riverZ(-34) + 10] },
  { t: 0.34, pos: [16, 10, riverZ(16) + 16], target: [-24, 5, riverZ(-24) + 10] },
  { t: 0.52, pos: [-22, 9, riverZ(-22) + 14], target: [-52, 6, riverZ(-52) + 4] },
  { t: 0.72, pos: [-74, 13, riverZ(-74) + 22], target: [-118, 16, riverZ(-118)] },
  { t: 1, pos: [34, 24, 28], target: [-10, 8, -8] },
];
const CINEMATIC_DURATION = 26000;
const REDUCED_MOTION = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
let cinematicStart = performance.now();
let cinematicElapsed = 0;
let cinematicPaused = REDUCED_MOTION;
let cinematicActive = !REDUCED_MOTION;
function playCinematic(): void {
  cinematicPaused = false;
  cinematicActive = true;
  cinematicStart = performance.now() - cinematicElapsed;
}
function pauseCinematic(): void {
  if (!cinematicActive) return;
  cinematicPaused = true;
  cinematicElapsed = Math.min(CINEMATIC_DURATION, performance.now() - cinematicStart);
}
function resetCinematicView(): void {
  cinematicActive = false;
  cinematicPaused = true;
  cinematicElapsed = CINEMATIC_DURATION;
  const last = CINEMATIC_KEYFRAMES[CINEMATIC_KEYFRAMES.length - 1]!;
  camera.position.set(...last.pos);
  controls.target.set(...last.target);
  controls.update();
}
function cinematicFrame(now: number): void {
  if (!cinematicActive || cinematicPaused) return;
  cinematicElapsed = Math.min(CINEMATIC_DURATION, now - cinematicStart);
  const progress = cinematicElapsed / CINEMATIC_DURATION;
  const eased = progress < 0.5 ? 4 * progress * progress * progress : 1 - (-2 * progress + 2) ** 3 / 2;
  let i = 0;
  while (i < CINEMATIC_KEYFRAMES.length - 2 && eased > CINEMATIC_KEYFRAMES[i + 1]!.t) i++;
  const a = CINEMATIC_KEYFRAMES[i]!;
  const b = CINEMATIC_KEYFRAMES[Math.min(i + 1, CINEMATIC_KEYFRAMES.length - 1)]!;
  const span = Math.max(0.0001, b.t - a.t);
  const local = Math.min(1, Math.max(0, (eased - a.t) / span));
  const smooth = local < 0.5 ? 4 * local * local * local : 1 - (-2 * local + 2) ** 3 / 2;
  camera.position.lerpVectors(new THREE.Vector3(...a.pos), new THREE.Vector3(...b.pos), smooth);
  controls.target.lerpVectors(new THREE.Vector3(...a.target), new THREE.Vector3(...b.target), smooth);
  if (cinematicElapsed >= CINEMATIC_DURATION) {
    cinematicActive = false;
    cinematicPaused = true;
  }
}
function validateCinematicTrajectory(): { minClearance: number; samples: number; unsafe: boolean; worstT: number; worstPen: boolean } {
  const houses = [
    { x: -62, side: 1, w: 11, d: 12 }, { x: -42, side: 1, w: 10, d: 11 }, { x: -20, side: 1, w: 12, d: 13 },
    { x: 2, side: 1, w: 10, d: 11 }, { x: 24, side: 1, w: 11, d: 12 }, { x: 46, side: 1, w: 10, d: 10 },
    { x: -50, side: -1, w: 11, d: 12 }, { x: -10, side: -1, w: 12, d: 12 }, { x: 36, side: -1, w: 10, d: 11 },
  ];
  const ROOF = 16; // tallest chalet ridge (3 floors + roof)
  const boxes = houses.map((h) => {
    const z = riverZ(h.x) + h.side * HOUSE_SETBACK;
    return { x0: h.x - h.w / 2, x1: h.x + h.w / 2, z0: z - h.d / 2, z1: z + h.d / 2 };
  });
  let minClearance = Infinity;
  let worstT = 0;
  let worstPen = false;
  const samples = 301;
  for (let n = 0; n <= samples; n++) {
    const u = n / samples;
    const eased = u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2;
    let i = 0;
    while (i < CINEMATIC_KEYFRAMES.length - 2 && eased > CINEMATIC_KEYFRAMES[i + 1]!.t) i++;
    const a = CINEMATIC_KEYFRAMES[i]!;
    const b = CINEMATIC_KEYFRAMES[Math.min(i + 1, CINEMATIC_KEYFRAMES.length - 1)]!;
    const span = Math.max(0.0001, b.t - a.t);
    const local = Math.min(1, Math.max(0, (eased - a.t) / span));
    const smooth = local < 0.5 ? 4 * local * local * local : 1 - (-2 * local + 2) ** 3 / 2;
    const x = a.pos[0] + (b.pos[0] - a.pos[0]) * smooth;
    const y = a.pos[1] + (b.pos[1] - a.pos[1]) * smooth;
    const z = a.pos[2] + (b.pos[2] - a.pos[2]) * smooth;
    let clear = Infinity;
    for (const box of boxes) {
      const inside = x >= box.x0 && x <= box.x1 && z >= box.z0 && z <= box.z1;
      if (inside) {
        clear = Math.min(clear, y >= ROOF ? y - ROOF : -1); // above roof = vertical clearance; below = penetration
        continue;
      }
      const dx = Math.max(box.x0 - x, 0, x - box.x1);
      const dz = Math.max(box.z0 - z, 0, z - box.z1);
      clear = Math.min(clear, Math.hypot(dx, dz));
    }
    if (y < heightAt(x, z) + 2) clear = Math.min(clear, -1); // terrain penetration
    if (clear < minClearance) { minClearance = clear; worstT = eased; worstPen = clear < 0; }
  }
  return { minClearance: Math.round(minClearance * 100) / 100, samples, unsafe: minClearance < 2, worstT: Math.round(worstT * 1000) / 1000, worstPen };
}
(api as unknown as { validateCinematicTrajectory: () => { minClearance: number; samples: number; unsafe: boolean; worstT: number; worstPen: boolean } }).validateCinematicTrajectory = validateCinematicTrajectory;
// Correct only the UNSAFE sections, preserving the original rhythm (x-sweep, targets, timing):
// raise the nearest keyframe when the worst point penetrates a building/terrain, otherwise pull
// it gently toward the river (horizontal clearance). Not a global high-altitude flyover.
function correctCinematicRoute(): void {
  let guard = 0;
  let v = validateCinematicTrajectory();
  while (v.unsafe && guard < 80) {
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i < CINEMATIC_KEYFRAMES.length; i++) {
      const d = Math.abs(CINEMATIC_KEYFRAMES[i]!.t - v.worstT);
      if (d < bestD) { bestD = d; best = i; }
    }
    const k = CINEMATIC_KEYFRAMES[best]!;
    if (v.worstPen) {
      k.pos[1] += 2; // local lift over the obstruction
    } else {
      const rz = riverZ(k.pos[0]);
      k.pos[2] = rz + (k.pos[2] - rz) * 0.8; // gentle pull toward the river
    }
    guard++;
    v = validateCinematicTrajectory();
  }
  if (v.unsafe) console.warn('Cinematic route still unsafe after local correction', v);
  else console.info('Cinematic route validated clear (original motion preserved)', v);
}
correctCinematicRoute();

function playIntro(): void {
  playCinematic();
}
if (REDUCED_MOTION) {
  resetCinematicView();
} else {
  camera.position.set(...CINEMATIC_KEYFRAMES[0]!.pos);
  controls.target.set(...CINEMATIC_KEYFRAMES[0]!.target);
  controls.update();
  playCinematic();
}

const clock = new THREE.Clock();
let productFrame:((now:number)=>void)|null=null;
export function setProductFrame(frame:((now:number)=>void)|null){productFrame=frame;}
const frameTimes: number[] = [];
let last = performance.now();
function frame(): void {
  const now = performance.now();
  if(productFrame){productFrame(now);if(!(window as unknown as {__noLoop?:boolean}).__noLoop)requestAnimationFrame(frame);return;}
  frameTimes.push(now - last);
  if (frameTimes.length > 600) frameTimes.shift();
  last = now;
  const t = clock.getElapsedTime();
  // Keep the camera above the ground (looking up is allowed, going underground is not).
  const floorY = heightAt(camera.position.x, camera.position.z) + 1.2;
  if (camera.position.y < floorY) camera.position.y = floorY;
  if (cinematicActive && !cinematicPaused) cinematicFrame(now);
  for (const tick of ticks) tick(t);
  controls.update();
  updateChunks(camera.position);
  renderer.render(scene, camera);
  // `window.__noLoop` (profiling only) stops the loop so measurements are not shared with it.
  if (!(window as unknown as { __noLoop?: boolean }).__noLoop) requestAnimationFrame(frame);
}
api.frameStats = (frames: number) =>
  new Promise((resolve) => {
    const startLen = frameTimes.length;
    const marks: number[] = [];
    let prev = performance.now();
    const step = () => {
      const n = performance.now();
      marks.push(n - prev);
      prev = n;
      if (marks.length < frames) requestAnimationFrame(step);
      else {
        void startLen;
        const sorted = [...marks].sort((a, b) => a - b);
        const avg = marks.reduce((s, v) => s + v, 0) / marks.length;
        resolve({ avgMs: Math.round(avg * 10) / 10, p95Ms: Math.round(sorted[Math.floor(sorted.length * 0.95)]! * 10) / 10, fps: Math.round(1000 / avg) });
      }
    };
    requestAnimationFrame(step);
  });
/**
 * Renders one frame and returns the canvas as a PNG data URL, read in the same
 * task (before the drawing buffer is presented and cleared). Used for evidence
 * captures on software WebGL, where one frame takes longer than a compositor
 * screenshot waits. It is the live renderer's output, nothing else.
 */
(api as unknown as { snapshot: () => string }).snapshot = () => {
  controls.update();
  updateChunks(camera.position);
  renderer.render(scene, camera);
  return renderer.domElement.toDataURL('image/png');
};
/** Times one render per configuration, forcing the GPU to finish (1-pixel readback). */
(api as unknown as { profile: () => Record<string, number> }).profile = () => {
  const gl = renderer.getContext();
  const px = new Uint8Array(4);
  const time = () => {
    const s = performance.now();
    renderer.render(scene, camera);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    return Math.round(performance.now() - s);
  };
  const water = scene.getObjectByName('river')!;
  const veg = scene.children.filter((c) => /^(firs|boulders|river-rocks|shrubs|grass|flowers)/.test(c.name));
  const out: Record<string, number> = {};
  controls.update();
  updateChunks(camera.position);
  const wasAuto = renderer.shadowMap.autoUpdate;
  out.current = time();
  renderer.shadowMap.autoUpdate = true;
  out.full = time();
  renderer.shadowMap.autoUpdate = false;
  out.noShadowUpdate = time();
  water.visible = false;
  out.noShadowUpdateNoWater = time();
  veg.forEach((v) => (v.visible = false));
  out.noShadowNoWaterNoVeg = time();
  water.visible = true;
  veg.forEach((v) => (v.visible = true));
  renderer.shadowMap.autoUpdate = wasAuto;
  return out;
};
api.info = () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, textures: renderer.info.memory.textures, geometries: renderer.info.memory.geometries });

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});
document.getElementById('replay')?.addEventListener('click', playIntro);
document.querySelectorAll<HTMLButtonElement>('[data-view]').forEach((b) => b.addEventListener('click', () => setView(b.dataset.view!)));

export const homeReady=build()
  .then(() => {
    if (!new URLSearchParams(location.search).has('nointro')) playIntro();
  })
  .catch((e: unknown) => {
    api.error = e instanceof Error ? e.message : String(e);
    say(`Failed: ${api.error}`);
  });
requestAnimationFrame(frame);
export {renderer,scene,camera,controls,api,sun,pauseCinematic,playCinematic,resetCinematicView,setView};
