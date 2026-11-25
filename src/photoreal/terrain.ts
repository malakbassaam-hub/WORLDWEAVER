/**
 * Alpine valley terrain: a river channel through a gently terraced village
 * floor, meadows rising to forested slopes, and rock and snow mountains.
 * Surface: meadow, rock and snow PBR textures blended by slope and height in
 * a patched MeshStandardMaterial (keeps PBR lighting, shadows and fog).
 */
import * as THREE from 'three';
import { texture } from './pbr';

// ---------------------------------------------------------------- noise

function hash(x: number, y: number): number {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
function valueNoise(x: number, y: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi);
  const b = hash(xi + 1, yi);
  const c = hash(xi, yi + 1);
  const d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x: number, y: number, octaves = 5): number {
  let s = 0;
  let amp = 0.5;
  let f = 1;
  for (let i = 0; i < octaves; i++) {
    s += amp * valueNoise(x * f, y * f);
    f *= 2.03;
    amp *= 0.5;
  }
  return s;
}
function ridged(x: number, y: number, octaves = 6): number {
  let s = 0;
  let amp = 0.5;
  let f = 1;
  let prev = 1;
  for (let i = 0; i < octaves; i++) {
    const n = 1 - Math.abs(valueNoise(x * f, y * f) * 2 - 1);
    const r = n * n * prev;
    s += amp * r;
    prev = r;
    f *= 2.1;
    amp *= 0.5;
  }
  return s;
}
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// ---------------------------------------------------------------- shape

/** River centre line: z as a function of x (gentle meander). */
export function riverZ(x: number): number {
  return 6 * Math.sin(x / 38) + 3 * Math.sin(x / 17 + 1.3);
}
export const RIVER_HALF_WIDTH = 6.5;
export const WATER_LEVEL = -0.55;

/**
 * Waterfall cirque: two curved rock steps upstream of the village. The cliff
 * line bows upstream away from the river (an amphitheatre), so the falls sit
 * in a natural rock bowl instead of on a straight wall.
 */
export const FALL_TIERS = [
  { x: -116, drop: 15 },
  { x: -140, drop: 17 },
] as const;
function cliffX(tierX: number, z: number): number {
  return tierX - (z * z) / 700 + (fbm(z / 35 + tierX, 1.7, 3) - 0.5) * 10;
}
/** Height of the rock plateau steps at (x, z), 0 downstream of the first cliff. */
function plateau(x: number, z: number): number {
  let h = 0;
  for (const t of FALL_TIERS) h += t.drop * smooth(cliffX(t.x, z) + 1.5, cliffX(t.x, z) - 3.5, x);
  // The cirque only spans the valley; it fades out far to the sides.
  return h * (1 - smooth(170, 260, Math.abs(z)));
}
/** Plunge pool below the lowest fall. */
export const POOL = { x: -110, radius: 10 } as const;

/** Ground height (m) at world (x, z). */
export function heightAt(x: number, z: number): number {
  const d = Math.abs(z - riverZ(x));
  // River bed and banks.
  // Shallow mountain stream: about 0.4 m of water over a stony bed, so stones
  // break the surface (WATER_LEVEL is -0.55).
  const bed = d < RIVER_HALF_WIDTH ? -0.95 * (1 - (d / RIVER_HALF_WIDTH) ** 2) : 0;
  const bank = smooth(RIVER_HALF_WIDTH - 0.5, RIVER_HALF_WIDTH + 3.5, d) * 1.3;
  // Village floor, then meadows rising gently toward the hills. Far away the ground
  // stays low so the photographic mountains of the HDRI horizon remain visible.
  const floor = smooth(14, 70, d) * 2.2 + smooth(90, 460, d) ** 1.3 * 20 * (1 - smooth(900, 1600, Math.hypot(x, z)));
  const pool = Math.exp(-((x - POOL.x) ** 2 + (z - riverZ(POOL.x)) ** 2) / (POOL.radius * POOL.radius)) * -1.8;
  // Rocky detail grows on the cliffs and hills; the village floor stays smooth.
  const p = plateau(x, z);
  const rough = 0.5 + smooth(60, 300, d) * 4 + Math.min(1, p / 4) * 2.5;
  // Ridged noise breaks the cliff faces and plateau into buttresses and ledges.
  const detail = (fbm(x / 24, z / 24, 5) - 0.5) * rough + (ridged(x / 11, z / 11, 4) - 0.3) * Math.min(1, p / 3) * 4.5;
  return bed + bank + floor + p + pool + detail;
}

// ---------------------------------------------------------------- mesh

/**
 * Grid coordinate warp: dense near the village (about 1.6 m cells at the
 * centre) and coarse toward the 2 km edge, in one mesh with no seams.
 */
function warp(u: number, radius: number): number {
  const a = 0.25;
  return radius * (a * u + (1 - a) * Math.sign(u) * Math.abs(u) ** 2.6);
}

export function buildTerrain(radius = 2000, segments = 600): THREE.Mesh {
  const g = new THREE.PlaneGeometry(2, 2, segments, segments);
  g.rotateX(-Math.PI / 2);
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = warp(pos.getX(i), radius);
    const z = warp(pos.getZ(i), radius);
    pos.setXYZ(i, x, heightAt(x, z), z);
  }
  g.computeVertexNormals();
  g.computeBoundingSphere();

  const mat = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, color: 0xffffff });
  const grass = texture('aerial_grass_rock', 'diff', 7, true);
  const grassN = texture('aerial_grass_rock', 'nor', 7);
  const rock = texture('aerial_rocks_02', 'diff', 24, true);
  const rockN = texture('aerial_rocks_02', 'nor', 24);
  const snow = texture('snow_02', 'diff', 10, true);
  const bed = texture('coast_sand_rocks_02', 'diff', 4, true);
  const forest = texture('forest_ground_04', 'diff', 5, true);
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      tGrass: { value: grass }, tGrassN: { value: grassN }, tRock: { value: rock }, tRockN: { value: rockN },
      tSnow: { value: snow }, tBed: { value: bed }, tForest: { value: forest },
    });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;\nvarying vec3 vWNormal;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvWNormal = normalize(mat3(modelMatrix) * objectNormal);');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vWPos;
varying vec3 vWNormal;
uniform sampler2D tGrass, tGrassN, tRock, tRockN, tSnow, tBed, tForest;
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.-2.*f);
  return mix(mix(hash12(i),hash12(i+vec2(1,0)),u.x), mix(hash12(i+vec2(0,1)),hash12(i+vec2(1,1)),u.x), u.y); }
vec3 triRock(vec3 p, vec3 n){ vec3 w = pow(abs(n), vec3(4.)); w /= (w.x+w.y+w.z);
  return texture2D(tRock, p.zy/9.).rgb*w.x + texture2D(tRock, p.xz/9.).rgb*w.y + texture2D(tRock, p.xy/9.).rgb*w.z; }
vec3 splatWeights(out float wSnow, out float wBed, out float wForest){
  float slope = 1.0 - clamp(vWNormal.y, 0.0, 1.0);
  float n = vnoise(vWPos.xz / 18.0);
  // Rock only on genuinely steep ground: the cirque cliffs and steep banks.
  float rockW = smoothstep(0.30, 0.50, slope + (n - 0.5) * 0.18);
  wSnow = 0.0; // snow is on the distant (HDRI) peaks, not in the valley
  // Pebbles at and just above the waterline, river stones below it.
  wBed = 1.0 - smoothstep(-0.15, 0.3 + (n - 0.5) * 0.3, vWPos.y);
  wForest = smoothstep(0.52, 0.66, n) * smoothstep(4.0, 12.0, vWPos.y);
  return vec3(1.0 - clamp(rockW, 0.0, 1.0), clamp(rockW, 0.0, 1.0), 0.0);
}`,
      )
      .replace(
        '#include <map_fragment>',
        `float wSnow, wBed, wForest;
vec3 sw = splatWeights(wSnow, wBed, wForest);
// Two scales of the meadow texture break up visible tiling.
vec3 g1 = texture2D(tGrass, vWPos.xz / 7.0).rgb;
vec3 g2 = texture2D(tGrass, vWPos.xz / 31.0 + 0.37).rgb;
vec3 gRaw = mix(g1, g2, 0.45);
// Colour grade the (dry, aerial) CC0 grass toward a watered alpine meadow: keep
// its luminance detail, replace the hue; large-scale patches vary the green.
float gl = dot(gRaw, vec3(0.299, 0.587, 0.114));
float patchN = vnoise(vWPos.xz / 45.0);
// Darker, less saturated base with strong luminance detail (a flat lime green reads as cartoon).
float patchF = vnoise(vWPos.xz / 9.0);
vec3 meadow = mix(vec3(0.11, 0.19, 0.045), vec3(0.17, 0.25, 0.06), patchN);
meadow = mix(meadow, vec3(0.19, 0.20, 0.08), smoothstep(0.62, 0.9, patchF) * 0.6); // drier tufts
vec3 grassC = meadow * (0.30 + gl * 2.1);
grassC = mix(grassC, gRaw * vec3(0.6, 0.66, 0.5), 0.22);
grassC = mix(grassC, texture2D(tForest, vWPos.xz / 5.0).rgb, wForest * 0.7);
// Alpine limestone: the CC0 rock texture desaturated toward grey, two scales mixed
// (breaks the visible tiling on large cliff faces), darker in crevices.
vec3 r1 = triRock(vWPos, vWNormal);
vec3 r2 = triRock(vWPos * 0.31 + 17.0, vWNormal);
vec3 rockC = mix(r1, r2, 0.5);
rockC = mix(vec3(dot(rockC, vec3(0.333))), rockC, 0.35) * vec3(0.78, 0.78, 0.8) * (0.75 + vnoise(vWPos.xy / 6.0) * 0.5);
vec3 col = grassC * sw.x + rockC * sw.y;
col = mix(col, texture2D(tSnow, vWPos.xz / 10.0).rgb * 1.05, wSnow);
vec3 bedC = texture2D(tBed, vWPos.xz / 4.0).rgb;
// Under water the bed darkens and turns green-brown with depth (algae, absorption).
float depth = clamp((-0.55 - vWPos.y) / 1.1, 0.0, 1.0);
bedC = mix(bedC * vec3(0.9, 0.88, 0.82), bedC * vec3(0.55, 0.62, 0.6), depth);
col = mix(col, bedC, wBed);
diffuseColor.rgb *= col;`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `{
  float wSnow2, wBed2, wForest2;
  vec3 sw2 = splatWeights(wSnow2, wBed2, wForest2);
  vec3 nG = texture2D(tGrassN, vWPos.xz / 7.0).xyz * 2.0 - 1.0;
  vec3 nR = texture2D(tRockN, vWPos.xz / 24.0).xyz * 2.0 - 1.0;
  vec3 tn = normalize(mix(nG, nR, sw2.y) * vec3(1.0, 1.0, 1.6));
  // Perturb the view-space normal with the tangent-space detail (world-aligned approximation).
  vec3 t = normalize(cross(vec3(0.0, 0.0, 1.0), normal));
  vec3 b = normalize(cross(normal, t));
  normal = normalize(mat3(t, b, normal) * tn);
}`,
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness;');
  };
  const mesh = new THREE.Mesh(g, mat);
  mesh.receiveShadow = true;
  mesh.name = 'terrain';
  return mesh;
}
