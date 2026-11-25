/**
 * Environment Provider: what surrounds the building. Deterministic from the spec's seed.
 *
 *   - one lawn slightly below the floor level, so the floor, patio and path sit flush with the entrance;
 *   - a paved patio and path from the entrance;
 *   - shrubs along the outside of the walls, kept away from windows, doors and the path;
 *   - trees on a ring around the house, so every window looks onto something real.
 *
 * It only adds exterior items; walls, floors and furniture belong to the other providers.
 */
import { createRng } from '../core/random';
import { round2, type Placed } from '../scenekit/layoutCommon';
import type { ArchitectureResult, EnvironmentSpec } from './spec';

const placed = (assetId: string, x: number, z: number, y: number, yaw: number, scale: number, name: string, extra: Partial<Placed> = {}): Placed => ({
  assetId,
  x: round2(x),
  z: round2(z),
  y,
  yaw,
  scale,
  name,
  group: 'environment',
  tags: [],
  ...extra,
});

export function environmentItems(env: EnvironmentSpec, arch: ArchitectureResult, seed: number): Placed[] {
  const out: Placed[] = [];
  const rng = createRng(seed ^ 0x9e3779b1);
  const [bx0, bz0, bx1, bz1] = arch.bounds;
  const cx = (bx0 + bx1) / 2;
  const cz = (bz0 + bz1) / 2;
  const half = env.lawnHalf;
  // The lawn sits well below the floor (its surface is uneven); walls reach down to it.
  out.push(placed('lawn', cx, cz, -0.3, 0, 1, 'Lawn', { dims: [half * 2, half * 2], color: '#7fa863' }));

  const windows = arch.walls.flatMap((w) => w.openings.filter((o) => o.kind === 'window').map((o) => [o.x, o.z] as const));
  const doors = arch.walls.flatMap((w) => w.openings.filter((o) => o.kind === 'door').map((o) => [o.x, o.z] as const));

  let pathCells: [number, number, number, number] | null = null;
  if (env.entrance) {
    const { x, z, facing } = env.entrance;
    const dir: [number, number] = facing === 'n' ? [0, -1] : facing === 's' ? [0, 1] : facing === 'w' ? [-1, 0] : [1, 0];
    const patio = 2.6;
    const px = x + dir[0] * (patio / 2 + 0.1);
    const pz = z + dir[1] * (patio / 2 + 0.1);
    out.push(placed('plaza', px, pz, -0.02, 0, 1, 'Entrance patio', { dims: [patio, patio] }));
    const length = Math.min(half - 2, 14);
    const lx = x + dir[0] * (patio + length / 2);
    const lz = z + dir[1] * (patio + length / 2);
    const horizontal = dir[0] !== 0;
    out.push(placed('plaza', lx, lz, -0.02, 0, 1, 'Front path', { dims: horizontal ? [length, 1.6] : [1.6, length] }));
    pathCells = horizontal ? [Math.min(x, x + dir[0] * (patio + length)) - 0.5, z - 1.8, Math.max(x, x + dir[0] * (patio + length)) + 0.5, z + 1.8] : [x - 1.8, Math.min(z, z + dir[1] * (patio + length)) - 0.5, x + 1.8, Math.max(z, z + dir[1] * (patio + length)) + 0.5];
  }
  const inPath = (x: number, z: number, r: number) => !!pathCells && x > pathCells[0] - r && x < pathCells[2] + r && z > pathCells[1] - r && z < pathCells[3] + r;
  const nearAny = (list: readonly (readonly [number, number])[], x: number, z: number, r: number) => list.some(([a, b]) => Math.hypot(a - x, b - z) < r);

  // shrubs hugging the outside of exterior walls
  let shrubs = 0;
  for (let tries = 0; tries < 400 && shrubs < env.shrubCount; tries++) {
    const w = arch.walls[Math.floor(rng.next() * arch.walls.length)]!;
    if (w.exterior === 'none') continue;
    const side = w.exterior === 'both' ? (rng.next() < 0.5 ? 1 : -1) : w.exterior === 'front' ? 1 : -1;
    const along = (rng.next() - 0.5) * (w.length - 1);
    const off = w.thickness / 2 + 0.7;
    const horizontal = w.yaw === 0;
    const x = horizontal ? w.cx + along : w.cx + side * off * (w.yaw === 0 ? 1 : -1);
    const z = horizontal ? w.cz + side * off : w.cz + along;
    if (nearAny(windows, x, z, 1.6) || nearAny(doors, x, z, 2.4) || inPath(x, z, 0.6)) continue;
    out.push(placed('shrub', x, z, -0.25, rng.next() * Math.PI * 2, round2(0.5 + rng.next() * 0.25), 'Shrub'));
    shrubs++;
  }
  // grass tufts and a few flower beds break up the lawn near the house, where windows look out
  const reach = Math.hypot(bx1 - bx0, bz1 - bz0) / 2 + 14;
  for (let i = 0, made = 0; i < 400 && made < 70; i++) {
    const ang = rng.next() * Math.PI * 2;
    const r = Math.hypot(bx1 - bx0, bz1 - bz0) / 2 * 0.7 + rng.next() * (reach - 4);
    const x = cx + Math.cos(ang) * r * (bx1 - bx0 > bz1 - bz0 ? 1.2 : 0.9);
    const z = cz + Math.sin(ang) * r * (bx1 - bx0 > bz1 - bz0 ? 0.9 : 1.2);
    if (x > bx0 - 0.4 && x < bx1 + 0.4 && z > bz0 - 0.4 && z < bz1 + 0.4) continue;
    if (inPath(x, z, 0.8) || Math.abs(x - cx) > half - 3 || Math.abs(z - cz) > half - 3) continue;
    const flower = made % 7 === 0;
    out.push(placed(flower ? 'flowers' : 'grass-tuft', x, z, -0.25, rng.next() * Math.PI * 2, round2(0.7 + rng.next() * 0.6), flower ? 'Flowers' : 'Grass'));
    made++;
  }
  // trees on a ring
  const radius = Math.hypot(bx1 - bx0, bz1 - bz0) / 2 + 7;
  for (let i = 0; i < env.treeCount; i++) {
    const ang = (i / env.treeCount) * Math.PI * 2 + rng.next() * 0.5;
    const r = radius + rng.next() * Math.max(2, half - radius - 4);
    const x = cx + Math.cos(ang) * r;
    const z = cz + Math.sin(ang) * r;
    if (Math.abs(x - cx) > half - 3 || Math.abs(z - cz) > half - 3 || inPath(x, z, 1.5)) continue;
    out.push(placed('tree-broadleaf', x, z, -0.25, rng.next() * Math.PI * 2, round2(0.8 + rng.next() * 0.4), 'Tree'));
  }
  return out;
}
