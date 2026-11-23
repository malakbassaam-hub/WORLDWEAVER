import * as THREE from 'three';
import type { Vec3 } from '../core/types';
import type { WorldgenSceneEnvironment } from '../worldgen/sceneEnvironment';
import { disposeObject } from './environment';

/**
 * Static WorldGen environment: terrain, lakes, rivers, waterfalls and paths.
 *
 * Presentation only, built from a `WorldgenSceneEnvironment` (plain data from
 * src/worldgen). It is never pickable and never changes world state. Editable
 * objects are core entities rendered by archetypes like any other entity.
 * The whole layer is lifted by `env.yOffset`, so the blueprint's sea level
 * meets the studio's existing sea plane.
 */
export interface WorldgenLayer {
  readonly group: THREE.Group;
  readonly blueprintId: string;
  setShadows(enabled: boolean): void;
  dispose(): void;
}

const SKIRT_DEPTH = 40;

function colorAt(env: WorldgenSceneEnvironment, h: number, slope: number, out: THREE.Color, tmp: THREE.Color): THREE.Color {
  const g = env.ground;
  const above = h - env.seaLevel;
  if (above < 0.8) return out.set(g.shore);
  out.set(g.low).lerp(tmp.set(g.high), THREE.MathUtils.clamp(above / 26, 0, 1));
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
      positions.push(-E + xi * step, h, -E + zi * step);
      colorAt(env, h, slope, c, tmp);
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
 */
export function buildRibbonGeometry(points: readonly Vec3[], width: number, lift: number): THREE.BufferGeometry {
  const positions: number[] = [];
  const index: number[] = [];
  const half = width / 2;
  for (let i = 0; i < points.length; i++) {
    const p = points[i] as Vec3;
    const prev = points[Math.max(0, i - 1)] as Vec3;
    const next = points[Math.min(points.length - 1, i + 1)] as Vec3;
    let dx = next[0] - prev[0];
    let dz = next[2] - prev[2];
    const len = Math.hypot(dx, dz) || 1;
    dx /= len;
    dz /= len;
    positions.push(p[0] - dz * half, p[1] + lift, p[2] + dx * half, p[0] + dz * half, p[1] + lift, p[2] - dx * half);
    if (i + 1 < points.length) {
      const a = i * 2;
      index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

export function createWorldgenLayer(env: WorldgenSceneEnvironment): WorldgenLayer {
  const group = new THREE.Group();
  group.name = 'worldgen-layer';
  group.position.y = env.yOffset;
  group.userData.noPick = true;

  const terrain = new THREE.Mesh(
    buildTerrainGeometry(env),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, flatShading: false }),
  );
  terrain.name = 'worldgen-terrain';
  terrain.receiveShadow = true;
  group.add(terrain);

  const waterMaterial = new THREE.MeshStandardMaterial({
    color: env.water,
    emissive: env.water,
    emissiveIntensity: 0.12,
    roughness: 0.12,
    metalness: 0.25,
    transparent: true,
    opacity: 0.88,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  for (const lake of env.lakes) {
    const disc = new THREE.Mesh(new THREE.CircleGeometry(lake.radius, 40).rotateX(-Math.PI / 2), waterMaterial);
    disc.position.set(lake.x, lake.surfaceY + 0.03, lake.z);
    disc.name = 'worldgen-lake';
    disc.receiveShadow = true;
    group.add(disc);
  }
  for (const river of env.rivers) {
    if (river.points.length < 2) continue;
    const ribbon = new THREE.Mesh(buildRibbonGeometry(river.points, river.width, 0.06), waterMaterial);
    ribbon.name = 'worldgen-river';
    ribbon.receiveShadow = true;
    group.add(ribbon);
  }
  const fallMaterial = new THREE.MeshStandardMaterial({ color: '#dff4ff', emissive: '#bfe8ff', emissiveIntensity: 0.35, transparent: true, opacity: 0.8, side: THREE.DoubleSide, roughness: 0.3 });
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
  }
  const pathMaterial = new THREE.MeshStandardMaterial({ color: env.path, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  for (const path of env.paths) {
    if (path.points.length < 2) continue;
    const ribbon = new THREE.Mesh(buildRibbonGeometry(path.points, path.width, 0.04), pathMaterial);
    ribbon.name = 'worldgen-path';
    ribbon.receiveShadow = true;
    group.add(ribbon);
  }

  return {
    group,
    blueprintId: env.blueprintId,
    setShadows(enabled) {
      terrain.receiveShadow = enabled;
    },
    dispose() {
      group.traverse(disposeObject);
      group.removeFromParent();
    },
  };
}
