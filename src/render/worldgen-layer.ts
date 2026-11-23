import * as THREE from 'three';
import type { Vec3 } from '../core/types';
import type { AtmosphereLook, WorldgenSceneEnvironment } from '../worldgen/sceneEnvironment';
import { disposeObject } from './environment';
import { fbm3 } from './noise';

/**
 * Static WorldGen environment: sky, terrain, lakes, rivers, waterfalls, paths,
 * clouds and ambient particles.
 *
 * Presentation only, built from a `WorldgenSceneEnvironment` (plain data from
 * src/worldgen). It is never pickable and never changes world state. Editable
 * objects are core entities rendered by archetypes like any other entity.
 * The layer is lifted by `env.yOffset`, so the blueprint's sea level meets the
 * studio's existing sea plane. `update()` animates water, clouds and particles.
 *
 * All textures are generated procedurally as DataTextures (no DOM), so the
 * layer also builds in unit tests.
 */
export interface WorldgenLayer {
  readonly group: THREE.Group;
  readonly blueprintId: string;
  /** The terrain mesh: never selectable, but it hides entities behind hills from picking. */
  readonly occluder: THREE.Mesh;
  setShadows(enabled: boolean): void;
  /** Per-frame animation (presentation only). */
  update(time: number, dt: number, camera: THREE.Camera): void;
  dispose(): void;
}

const SKIRT_DEPTH = 40;

// ---------------------------------------------------------------------------
// Procedural textures
// ---------------------------------------------------------------------------

function dataTexture(size: number, height: number, pixel: (u: number, v: number) => [number, number, number, number]): THREE.DataTexture {
  const data = new Uint8Array(size * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < size; x++) {
      const p = pixel(x / size, y / height);
      const i = (y * size + x) * 4;
      data[i] = p[0];
      data[i + 1] = p[1];
      data[i + 2] = p[2];
      data[i + 3] = p[3];
    }
  }
  const tex = new THREE.DataTexture(data, size, height, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

/** Seamless ripple normal map: a sum of sines with integer frequencies (tiles exactly). */
export function waterNormalTexture(size = 128): THREE.DataTexture {
  const waves: readonly [number, number, number, number][] = [
    // [kx, ky, amplitude, phase]
    [3, 1, 0.5, 0.3],
    [-2, 4, 0.35, 1.7],
    [5, -3, 0.22, 2.9],
    [1, 7, 0.16, 4.1],
    [-7, -2, 0.12, 5.3],
    [9, 5, 0.07, 0.8],
  ];
  const tex = dataTexture(size, size, (u, v) => {
    let dx = 0;
    let dy = 0;
    for (const [kx, ky, a, ph] of waves) {
      const c = Math.cos(2 * Math.PI * (kx * u + ky * v) + ph) * a * 2 * Math.PI;
      dx += c * kx;
      dy += c * ky;
    }
    const n = new THREE.Vector3(-dx * 0.03, -dy * 0.03, 1).normalize();
    return [Math.round((n.x * 0.5 + 0.5) * 255), Math.round((n.y * 0.5 + 0.5) * 255), Math.round((n.z * 0.5 + 0.5) * 255), 255];
  });
  tex.colorSpace = THREE.NoColorSpace;
  return tex;
}

/** Vertical falling-water streaks (white, varying alpha), periodic in both directions. */
function streakTexture(): THREE.DataTexture {
  return dataTexture(64, 128, (u, v) => {
    const stripes = 0.5 + 0.5 * Math.sin(2 * Math.PI * (u * 9 + Math.sin(2 * Math.PI * v * 2) * 0.15));
    const fine = 0.5 + 0.5 * Math.sin(2 * Math.PI * (u * 23 + v * 3));
    const pulse = 0.5 + 0.5 * Math.sin(2 * Math.PI * (v * 6 + u * 2));
    const a = 0.25 + 0.75 * Math.min(1, stripes * 0.6 + fine * 0.25 + pulse * 0.3);
    return [255, 255, 255, Math.round(a * 255)];
  });
}

/** Soft round dot: radial alpha falloff. Used for clouds and particles. */
function softDotTexture(): THREE.DataTexture {
  const tex = dataTexture(64, 64, (u, v) => {
    const d = Math.hypot(u - 0.5, v - 0.5) * 2;
    const a = Math.max(0, 1 - d);
    return [255, 255, 255, Math.round(a * a * (3 - 2 * a) * 255)];
  });
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

// ---------------------------------------------------------------------------
// Terrain
// ---------------------------------------------------------------------------

function segDist(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const abx = bx - ax;
  const abz = bz - az;
  const len2 = abx * abx + abz * abz;
  const t = len2 === 0 ? 0 : Math.min(1, Math.max(0, ((px - ax) * abx + (pz - az) * abz) / len2));
  return Math.hypot(px - (ax + abx * t), pz - (az + abz * t));
}

/** Distance from (x, z) to the nearest river bank or lake shore (0 inside water). */
function waterDistance(env: WorldgenSceneEnvironment, x: number, z: number): number {
  let best = Infinity;
  for (const lake of env.lakes) best = Math.min(best, Math.max(0, Math.hypot(x - lake.x, z - lake.z) - lake.radius));
  for (const r of env.rivers) {
    for (let i = 0; i + 1 < r.points.length; i++) {
      const a = r.points[i] as Vec3;
      const b = r.points[i + 1] as Vec3;
      best = Math.min(best, Math.max(0, segDist(x, z, a[0], a[2], b[0], b[2]) - r.width / 2));
    }
  }
  return best;
}

const MEADOW = new THREE.Color('#9fb04a');
const DIRT = new THREE.Color('#7a6446');
const WET = new THREE.Color('#3f5530');

function colorAt(env: WorldgenSceneEnvironment, x: number, z: number, h: number, slope: number, out: THREE.Color, tmp: THREE.Color): THREE.Color {
  const g = env.ground;
  const above = h - env.seaLevel;
  if (above < 0.8) return out.set(g.shore);
  out.set(g.low).lerp(tmp.set(g.high), THREE.MathUtils.clamp(above / 26, 0, 1));
  // Large-scale meadows and dirt patches, then fine grain, so the ground is not flat-coloured.
  const patch = fbm3(x * 0.035, 0.7, z * 0.035, 1337, 4);
  if (patch > 0.58) out.lerp(MEADOW, THREE.MathUtils.clamp((patch - 0.58) / 0.2, 0, 0.55));
  if (patch < 0.32) out.lerp(DIRT, THREE.MathUtils.clamp((0.32 - patch) / 0.2, 0, 0.35));
  const grain = 0.9 + 0.2 * fbm3(x * 0.22, 3.1, z * 0.22, 4242, 3);
  out.multiplyScalar(grain);
  // Wet banks and sandy shores beside rivers and lakes.
  const wd = waterDistance(env, x, z);
  if (wd < 6) out.lerp(WET, THREE.MathUtils.clamp(1 - wd / 6, 0, 1) * 0.55);
  if (above < 2.2) out.lerp(tmp.set(g.shore), THREE.MathUtils.clamp((2.2 - above) / 1.4, 0, 1));
  if (slope > 0.55) out.lerp(tmp.set(g.rock), THREE.MathUtils.clamp((slope - 0.55) / 0.6, 0, 1));
  if (above > 30) out.lerp(tmp.set(g.peak), THREE.MathUtils.clamp((above - 30) / 10, 0, 1));
  return out;
}

export function buildTerrainGeometry(env: WorldgenSceneEnvironment): THREE.BufferGeometry {
  const n = env.resolution;
  const E = env.extent;
  const step = (2 * E) / (n - 1);
  const hAt = (xi: number, zi: number) => env.heights[THREE.MathUtils.clamp(zi, 0, n - 1) * n + THREE.MathUtils.clamp(xi, 0, n - 1)] ?? 0;

  const positions: number[] = [];
  const colors: number[] = [];
  const c = new THREE.Color();
  const tmp = new THREE.Color();
  for (let zi = 0; zi < n; zi++) {
    for (let xi = 0; xi < n; xi++) {
      const h = hAt(xi, zi);
      const slope = Math.hypot(hAt(xi + 1, zi) - hAt(xi - 1, zi), hAt(xi, zi + 1) - hAt(xi, zi - 1)) / (2 * step);
      const x = -E + xi * step;
      const z = -E + zi * step;
      positions.push(x, h, z);
      colorAt(env, x, z, h, slope, c, tmp);
      colors.push(c.r, c.g, c.b);
    }
  }
  const index: number[] = [];
  for (let zi = 0; zi + 1 < n; zi++) {
    for (let xi = 0; xi + 1 < n; xi++) {
      const a = zi * n + xi;
      const b = a + 1;
      const d = a + n;
      const e = d + 1;
      index.push(a, d, b, b, d, e);
    }
  }
  // Skirt: walls hanging from the border down, so the map edge is closed.
  const border: number[] = [];
  for (let xi = 0; xi < n; xi++) border.push(xi);
  for (let zi = 1; zi < n; zi++) border.push(zi * n + n - 1);
  for (let xi = n - 2; xi >= 0; xi--) border.push((n - 1) * n + xi);
  // Stop at zi = 1: corner 0 opened the ring and the wrap-around closes it.
  for (let zi = n - 2; zi >= 1; zi--) border.push(zi * n);
  const base = positions.length / 3;
  const rock = new THREE.Color(env.ground.rock).multiplyScalar(0.6);
  for (const v of border) {
    positions.push(positions[v * 3] ?? 0, env.seaLevel - SKIRT_DEPTH, positions[v * 3 + 2] ?? 0);
    colors.push(rock.r, rock.g, rock.b);
  }
  for (let i = 0; i < border.length; i++) {
    const top0 = border[i] as number;
    const top1 = border[(i + 1) % border.length] as number;
    const bot0 = base + i;
    const bot1 = base + ((i + 1) % border.length);
    index.push(top0, top1, bot0, top1, bot1, bot0);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * Flat strip along a polyline: two vertices per point, offset ±width/2
 * perpendicular to the local direction in the x/z plane, lifted by `lift`.
 * UVs: u across (0..1), v along the line in units of `vScale` world units, so
 * a scrolling texture flows from the first point toward the last.
 */
export function buildRibbonGeometry(points: readonly Vec3[], width: number, lift: number, vScale = 8): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const index: number[] = [];
  const half = width / 2;
  let along = 0;
  for (let i = 0; i < points.length; i++) {
    const p = points[i] as Vec3;
    const prev = points[Math.max(0, i - 1)] as Vec3;
    const next = points[Math.min(points.length - 1, i + 1)] as Vec3;
    if (i > 0) along += Math.hypot(p[0] - prev[0], p[2] - prev[2]);
    let dx = next[0] - prev[0];
    let dz = next[2] - prev[2];
    const len = Math.hypot(dx, dz) || 1;
    dx /= len;
    dz /= len;
    positions.push(p[0] - dz * half, p[1] + lift, p[2] + dx * half, p[0] + dz * half, p[1] + lift, p[2] - dx * half);
    uvs.push(0, along / vScale, 1, along / vScale);
    if (i + 1 < points.length) {
      const a = i * 2;
      index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

// ---------------------------------------------------------------------------
// Sky
// ---------------------------------------------------------------------------

const SKY_VERTEX = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const SKY_FRAGMENT = /* glsl */ `
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uGlow;
uniform vec3 uSunDir;
uniform float uCloud;
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  vec3 col = mix(uHorizon, uZenith, pow(clamp(h, 0.0, 1.0), 0.55));
  col = mix(col, uHorizon * 0.8, smoothstep(0.0, -0.3, h));
  float s = max(dot(d, normalize(uSunDir)), 0.0);
  col += uGlow * (pow(s, 5.0) * 0.32 + pow(s, 48.0) * 0.55);
  // Sun disc above the bloom threshold, so it glows; hidden when overcast.
  col += uGlow * smoothstep(0.9993, 0.99975, s) * 5.0 * (1.0 - uCloud);
  col = mix(col, mix(uHorizon, uZenith, 0.45) * 0.85, uCloud * 0.4);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

function skyDome(look: AtmosphereLook): THREE.Mesh {
  const material = new THREE.ShaderMaterial({
    vertexShader: SKY_VERTEX,
    fragmentShader: SKY_FRAGMENT,
    uniforms: {
      uZenith: { value: new THREE.Color(look.skyZenith) },
      uHorizon: { value: new THREE.Color(look.skyHorizon) },
      uGlow: { value: new THREE.Color(look.sunGlow) },
      uSunDir: { value: new THREE.Vector3(...look.sunDirection) },
      uCloud: { value: look.cloudiness },
    },
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 24), material);
  sky.name = 'worldgen-sky';
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  return sky;
}

// ---------------------------------------------------------------------------
// Ambient particles and clouds
// ---------------------------------------------------------------------------

function heightAtGrid(env: WorldgenSceneEnvironment, x: number, z: number): number {
  const n = env.resolution;
  const E = env.extent;
  const fx = THREE.MathUtils.clamp(((x + E) / (2 * E)) * (n - 1), 0, n - 1);
  const fz = THREE.MathUtils.clamp(((z + E) / (2 * E)) * (n - 1), 0, n - 1);
  const x0 = Math.floor(fx);
  const z0 = Math.floor(fz);
  const x1 = Math.min(n - 1, x0 + 1);
  const z1 = Math.min(n - 1, z0 + 1);
  const tx = fx - x0;
  const tz = fz - z0;
  const h = (xi: number, zi: number) => env.heights[zi * n + xi] ?? 0;
  return THREE.MathUtils.lerp(THREE.MathUtils.lerp(h(x0, z0), h(x1, z0), tx), THREE.MathUtils.lerp(h(x0, z1), h(x1, z1), tx), tz);
}

/** Deterministic pseudo-random sequence (no dependency on world RNG state). */
function seq(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Particles {
  readonly points: THREE.Points;
  update(time: number, dt: number): void;
}

function ambientParticles(env: WorldgenSceneEnvironment, dot: THREE.Texture): Particles | null {
  const kind = env.atmosphere.particles;
  if (kind === 'none') return null;
  const rnd = seq(0x5eed + env.resolution);
  const count = kind === 'rain' ? 900 : kind === 'snow' ? 700 : 420;
  const spread = env.extent * (kind === 'rain' || kind === 'snow' ? 0.85 : 0.6);
  const FALL_SPAN = 60;
  const base = new Float32Array(count * 3);
  const groundY = new Float32Array(count);
  const phase = new Float32Array(count);
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const x = (rnd() * 2 - 1) * spread;
    const z = (rnd() * 2 - 1) * spread;
    const ground = Math.max(heightAtGrid(env, x, z), env.seaLevel);
    const y = kind === 'rain' || kind === 'snow' ? ground + rnd() * FALL_SPAN : ground + 1 + rnd() * 7;
    base.set([x, y, z], i * 3);
    positions.set([x, y, z], i * 3);
    groundY[i] = ground;
    phase[i] = rnd() * Math.PI * 2;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const color = new THREE.Color(kind === 'fireflies' ? '#d9ff8a' : kind === 'pollen' ? '#ffe7a6' : '#e8f2ff');
  // Fireflies are pushed above the bloom threshold so they glow.
  if (kind === 'fireflies') color.multiplyScalar(2.6);
  const material = new THREE.PointsMaterial({
    color,
    size: kind === 'rain' ? 0.18 : kind === 'snow' ? 0.5 : kind === 'fireflies' ? 0.55 : 0.32,
    map: dot,
    transparent: true,
    opacity: kind === 'pollen' ? 0.75 : 0.9,
    depthWrite: false,
    blending: kind === 'fireflies' || kind === 'pollen' ? THREE.AdditiveBlending : THREE.NormalBlending,
    sizeAttenuation: true,
  });
  const points = new THREE.Points(geometry, material);
  points.name = 'worldgen-particles';
  points.frustumCulled = false;
  const attr = geometry.getAttribute('position') as THREE.BufferAttribute;
  const fall = kind === 'rain' ? 28 : kind === 'snow' ? 2.2 : 0;
  let drop = 0;
  return {
    points,
    update(time, dt) {
      drop += dt * fall;
      for (let i = 0; i < count; i++) {
        const k = i * 3;
        const ph = phase[i] ?? 0;
        const bx = base[k] ?? 0;
        const by = base[k + 1] ?? 0;
        const bz = base[k + 2] ?? 0;
        if (fall > 0) {
          // Falls from FALL_SPAN above its own ground down to the ground, then wraps.
          const ground = groundY[i] ?? 0;
          const fallen = (by - ground + FALL_SPAN - ((drop + ph * 10) % FALL_SPAN)) % FALL_SPAN;
          positions[k] = bx + (kind === 'snow' ? Math.sin(time * 0.7 + ph) * 0.8 : 0);
          positions[k + 1] = ground + fallen;
          positions[k + 2] = bz;
        } else {
          positions[k] = bx + Math.sin(time * 0.35 + ph) * 1.2;
          positions[k + 1] = by + Math.sin(time * 0.8 + ph * 1.7) * 0.6;
          positions[k + 2] = bz + Math.cos(time * 0.3 + ph) * 1.2;
        }
      }
      attr.needsUpdate = true;
    },
  };
}

function cloudLayer(env: WorldgenSceneEnvironment, dot: THREE.Texture): THREE.Group {
  const look = env.atmosphere;
  const group = new THREE.Group();
  group.name = 'worldgen-clouds';
  const rnd = seq(0xc10d + Math.round(look.cloudiness * 100));
  const clouds = Math.round(6 + look.cloudiness * 12);
  for (let c = 0; c < clouds; c++) {
    const a = rnd() * Math.PI * 2;
    const r = 220 + rnd() * 260;
    const y = env.seaLevel + 70 + rnd() * 50;
    const puffs = 4 + Math.floor(rnd() * 4);
    for (let p = 0; p < puffs; p++) {
      const material = new THREE.SpriteMaterial({ map: dot, color: look.cloudTint, transparent: true, opacity: 0.22 + look.cloudiness * 0.3, depthWrite: false, fog: false });
      const sprite = new THREE.Sprite(material);
      const s = 50 + rnd() * 70;
      sprite.scale.set(s * 1.8, s * 0.6, 1);
      sprite.position.set(Math.cos(a) * r + (rnd() - 0.5) * 70, y + (rnd() - 0.5) * 12, Math.sin(a) * r + (rnd() - 0.5) * 70);
      group.add(sprite);
    }
  }
  return group;
}

// ---------------------------------------------------------------------------
// Layer
// ---------------------------------------------------------------------------

export function createWorldgenLayer(env: WorldgenSceneEnvironment): WorldgenLayer {
  const look = env.atmosphere;
  const group = new THREE.Group();
  group.name = 'worldgen-layer';
  group.position.y = env.yOffset;
  group.userData.noPick = true;

  const sky = skyDome(look);
  group.add(sky);

  const terrain = new THREE.Mesh(
    buildTerrainGeometry(env),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94, metalness: 0, flatShading: false }),
  );
  terrain.name = 'worldgen-terrain';
  terrain.receiveShadow = true;
  group.add(terrain);

  // Water: one ripple normal map, two scroll states (rivers flow; lakes drift).
  const riverNormal = waterNormalTexture();
  const lakeNormal = riverNormal.clone();
  lakeNormal.needsUpdate = true;
  const skyTint = new THREE.Color(look.skyHorizon).multiplyScalar(0.16);
  const waterMaterial = (normalMap: THREE.Texture) =>
    new THREE.MeshStandardMaterial({
      color: env.water,
      emissive: skyTint,
      roughness: 0.12,
      metalness: 0.08,
      normalMap,
      normalScale: new THREE.Vector2(0.55, 0.55),
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
  const lakeMaterial = waterMaterial(lakeNormal);
  const riverMaterial = waterMaterial(riverNormal);
  // Shared texture: one ripple scale for all lakes, from the largest.
  const maxLake = env.lakes.reduce((m, l) => Math.max(m, l.radius), 10);
  lakeNormal.repeat.set(maxLake / 5, maxLake / 5);
  for (const lake of env.lakes) {
    const disc = new THREE.Mesh(new THREE.CircleGeometry(lake.radius, 48).rotateX(-Math.PI / 2), lakeMaterial);
    disc.position.set(lake.x, lake.surfaceY + 0.03, lake.z);
    disc.name = 'worldgen-lake';
    disc.receiveShadow = true;
    group.add(disc);
  }
  for (const river of env.rivers) {
    if (river.points.length < 2) continue;
    const ribbon = new THREE.Mesh(buildRibbonGeometry(river.points, river.width, 0.06, 6), riverMaterial);
    ribbon.name = 'worldgen-river';
    ribbon.receiveShadow = true;
    group.add(ribbon);
  }

  // Waterfalls: falling streaks plus a pulsing foam ring where they land.
  const streaks = streakTexture();
  const fallMaterial = new THREE.MeshStandardMaterial({ color: '#e8f7ff', emissive: '#bfe8ff', emissiveIntensity: 0.3, map: streaks, transparent: true, opacity: 0.92, side: THREE.DoubleSide, roughness: 0.3, depthWrite: false });
  const dot = softDotTexture();
  const foamMaterial = new THREE.MeshBasicMaterial({ color: '#f4fbff', map: dot, transparent: true, opacity: 0.75, depthWrite: false });
  const foams: THREE.Mesh[] = [];
  // Shared texture: streak density from the tallest fall.
  const tallest = env.waterfalls.reduce((m, f) => Math.max(m, f.top[1] - f.bottom[1], 0), 6);
  streaks.repeat.set(1, Math.max(1, tallest / 6));
  for (const fall of env.waterfalls) {
    const drop = fall.top[1] - fall.bottom[1];
    if (!(drop > 0)) continue;
    const dx = fall.bottom[0] - fall.top[0];
    const dz = fall.bottom[2] - fall.top[2];
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(fall.width, drop), fallMaterial);
    sheet.position.set((fall.top[0] + fall.bottom[0]) / 2, (fall.top[1] + fall.bottom[1]) / 2, (fall.top[2] + fall.bottom[2]) / 2);
    // Face downstream: the sheet's normal points along the flow direction.
    sheet.rotation.y = Math.atan2(dx, dz);
    sheet.name = 'worldgen-waterfall';
    group.add(sheet);
    const foam = new THREE.Mesh(new THREE.CircleGeometry(fall.width * 1.3, 24).rotateX(-Math.PI / 2), foamMaterial);
    foam.position.set(fall.bottom[0], fall.bottom[1] + 0.12, fall.bottom[2]);
    foam.name = 'worldgen-foam';
    foams.push(foam);
    group.add(foam);
  }

  const pathMaterial = new THREE.MeshStandardMaterial({ color: env.path, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  for (const path of env.paths) {
    if (path.points.length < 2) continue;
    const ribbon = new THREE.Mesh(buildRibbonGeometry(path.points, path.width, 0.05), pathMaterial);
    ribbon.name = 'worldgen-path';
    ribbon.receiveShadow = true;
    group.add(ribbon);
  }

  const clouds = cloudLayer(env, dot);
  group.add(clouds);
  const particles = ambientParticles(env, dot);
  if (particles) group.add(particles.points);

  return {
    group,
    blueprintId: env.blueprintId,
    occluder: terrain,
    setShadows(enabled) {
      terrain.receiveShadow = enabled;
    },
    update(time, dt, camera) {
      // The dome follows the camera (it lives in the lifted group).
      sky.position.set(camera.position.x, camera.position.y - env.yOffset, camera.position.z);
      riverNormal.offset.y -= dt * 0.22;
      lakeNormal.offset.x += dt * 0.012;
      lakeNormal.offset.y += dt * 0.008;
      streaks.offset.y += dt * 1.4;
      const pulse = 1 + Math.sin(time * 3.1) * 0.08;
      for (const f of foams) f.scale.set(pulse, 1, pulse);
      clouds.rotation.y = time * 0.0025;
      particles?.update(time, dt);
    },
    dispose() {
      group.traverse(disposeObject);
      group.removeFromParent();
    },
  };
}
