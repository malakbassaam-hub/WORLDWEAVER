/**
 * Real-time meadow grass: instanced, tapered, curved blades around the camera.
 *
 * - World-anchored tiles (TILE m) repeat a fixed blade pattern, so blades stay
 *   put while the camera moves (no swimming); the tile grid follows the camera.
 * - A height/mask texture baked from the terrain function places each blade on
 *   the ground and removes it from the river, steep rock and building plots.
 * - Density and blade size fall off with distance; beyond RADIUS blades collapse.
 * - Lit by MeshStandardMaterial (sun, IBL, shadows received, fog); wind sway.
 */
import * as THREE from 'three';

const TILE = 6; // m
const GRID = 19; // tiles per side around the camera (114 m)
const PER_TILE = 750; // blades per tile (about 21 per square metre)
const RADIUS = 56; // m, outer fade
const MAP_SIZE = 512; // texels
const MAP_EXTENT = 512; // m, centred on the origin

export interface GrassField {
  readonly mesh: THREE.Mesh;
  update(camera: THREE.Camera, time: number): void;
}

export function buildGrass(heightAt: (x: number, z: number) => number, allowed: (x: number, z: number) => number): GrassField {
  // Height (R) and placement mask (G) for the central area.
  const data = new Float32Array(MAP_SIZE * MAP_SIZE * 4);
  for (let j = 0; j < MAP_SIZE; j++) {
    for (let i = 0; i < MAP_SIZE; i++) {
      const x = ((i + 0.5) / MAP_SIZE - 0.5) * MAP_EXTENT;
      const z = ((j + 0.5) / MAP_SIZE - 0.5) * MAP_EXTENT;
      const k = (j * MAP_SIZE + i) * 4;
      data[k] = heightAt(x, z);
      data[k + 1] = allowed(x, z);
    }
  }
  const map = new THREE.DataTexture(data, MAP_SIZE, MAP_SIZE, THREE.RGBAFormat, THREE.FloatType);
  // Linear filtering softens the mask edge (blades shrink toward it instead of a hard line).
  map.minFilter = map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;

  // One blade: 3 segments, tapered to a point, in local (x across, y up).
  const seg = 3;
  const pos: number[] = [];
  const idx: number[] = [];
  for (let s = 0; s <= seg; s++) {
    const t = s / seg;
    const w = 0.5 * (1 - t) ** 0.9;
    pos.push(-w, t, 0, w, t, 0);
    if (s < seg) {
      const a = s * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const blade = new THREE.InstancedBufferGeometry();
  blade.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  blade.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 2 ? 1 : 0)), 3));
  blade.setIndex(idx);

  // Per-blade: tile index (ix, iz) and in-tile position + random.
  let seed = 98765;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const local: number[] = [];
  for (let b = 0; b < PER_TILE; b++) local.push(rnd() * TILE, rnd() * TILE, rnd(), rnd());
  const count = GRID * GRID * PER_TILE;
  const tile = new Float32Array(count * 2);
  const inst = new Float32Array(count * 4);
  let n = 0;
  for (let iz = 0; iz < GRID; iz++) {
    for (let ix = 0; ix < GRID; ix++) {
      for (let b = 0; b < PER_TILE; b++, n++) {
        tile[n * 2] = ix - (GRID - 1) / 2;
        tile[n * 2 + 1] = iz - (GRID - 1) / 2;
        inst.set(local.slice(b * 4, b * 4 + 4), n * 4);
      }
    }
  }
  blade.setAttribute('aTile', new THREE.InstancedBufferAttribute(tile, 2));
  blade.setAttribute('aBlade', new THREE.InstancedBufferAttribute(inst, 4));
  blade.instanceCount = count;
  blade.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6); // positioned in the shader

  const uniforms = {
    uOrigin: { value: new THREE.Vector2() },
    uCam: { value: new THREE.Vector3() },
    uTime: { value: 0 },
    uMap: { value: map },
  };
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 0.7 });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute vec2 aTile;
attribute vec4 aBlade;
uniform vec2 uOrigin;
uniform vec3 uCam;
uniform float uTime;
uniform sampler2D uMap;
varying float vT;
varying vec3 vTint;
float gh(float x){ return fract(sin(x * 91.7) * 43758.5453); }`,
      )
      .replace(
        '#include <begin_vertex>',
        `vec2 wp = uOrigin + (aTile + aBlade.xy / ${TILE.toFixed(1)}) * ${TILE.toFixed(1)};
vec2 muv = wp / ${MAP_EXTENT.toFixed(1)} + 0.5;
vec4 m = texture2D(uMap, muv);
float dist = length(wp - uCam.xz);
// Density falls off with distance: far blades are dropped by their random key.
float keep = step(aBlade.z, 1.0 - smoothstep(18.0, ${RADIUS.toFixed(1)}, dist) * 0.8);
float inside = step(0.0, muv.x) * step(muv.x, 1.0) * step(0.0, muv.y) * step(muv.y, 1.0);
float alive = keep * inside * step(0.3, m.g) * (1.0 - smoothstep(${(RADIUS - 6).toFixed(1)}, ${RADIUS.toFixed(1)}, dist));
// Short grazed meadow (12 to 38 cm), thinner near edges of the placement mask.
float h = mix(0.12, 0.38, aBlade.w * aBlade.w) * smoothstep(0.5, 1.0, m.g) * alive;
// Fine blades; wider in the distance so the field keeps its coverage.
float w = mix(0.022, 0.042, gh(aBlade.z * 7.0)) * (1.0 + smoothstep(6.0, 40.0, dist) * 2.5);
float ang = aBlade.z * 6.2831;
float t = position.y;
vT = t;
// Lean and wind: quadratic bend toward a per-blade direction plus a travelling gust.
float gust = sin(wp.x * 0.35 + uTime * 1.7) * 0.5 + sin(wp.y * 0.21 + uTime * 1.1) * 0.5;
vec2 lean = vec2(cos(ang * 1.7), sin(ang * 1.7)) * (0.12 + 0.18 * aBlade.w) + vec2(0.18, 0.06) * gust;
vec3 transformed = vec3(position.x * w, t * h, 0.0);
float ca = cos(ang), sa = sin(ang);
transformed.xz = vec2(transformed.x * ca, transformed.x * sa);
transformed.xz += lean * t * t * h;
transformed += vec3(wp.x, m.r - 0.03, wp.y);
// Colour: darker at the root, warm green to yellow-green at the tip, per-blade variation.
vTint = mix(vec3(0.11, 0.18, 0.035), vec3(0.27, 0.37, 0.09), gh(aBlade.x * 13.1 + aBlade.y));
vTint = mix(vTint, vec3(0.34, 0.33, 0.13), step(0.95, gh(aBlade.w * 31.0)) * 0.6); // a few dry stems`,
      )
      .replace('#include <beginnormal_vertex>', `vec3 objectNormal = normalize(vec3(cos(aBlade.z * 6.2831 + 1.5708), 1.4, sin(aBlade.z * 6.2831 + 1.5708)));`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vT;\nvarying vec3 vTint;')
      .replace('#include <map_fragment>', 'diffuseColor.rgb *= vTint * mix(0.45, 1.15, vT);');
  };
  const mesh = new THREE.Mesh(blade, mat);
  mesh.name = 'grass-field';
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  return {
    mesh,
    update(camera, time) {
      const c = camera.position;
      uniforms.uOrigin.value.set(Math.floor(c.x / TILE) * TILE, Math.floor(c.z / TILE) * TILE);
      uniforms.uCam.value.copy(c);
      uniforms.uTime.value = time;
    },
  };
}
