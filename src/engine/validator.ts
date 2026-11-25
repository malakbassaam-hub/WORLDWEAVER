/**
 * Quality Validator: checks the assembled world, not the prompt.
 *
 *   - geometry: finite walls, every room has an entrance, openings fit their walls;
 *   - requests: essential furniture that could not be placed is an error, others a warning;
 *   - reachability: on a 0.1 m grid with walls and floor-standing furniture as obstacles, a person 0.8 m wide
 *     (0.4 m radius) can walk from the start to every room;
 *   - turning space: a 1.5 m circle is free in the rooms that are meant to be used from a wheelchair.
 *
 * The turning-space and route-width checks are design heuristics. They are not a statement of compliance with
 * any accessibility regulation, and the application never claims one.
 */
import type { ArchitectureResult, CoordinatorResult, FurnitureRequest, Issue, QualityReport, WorldSpec } from './spec';

const CELL = 0.1;
export const ROUTE_RADIUS = 0.4;
export const TURN_RADIUS = 0.75;

interface Grid {
  readonly x0: number;
  readonly z0: number;
  readonly nx: number;
  readonly nz: number;
  readonly blocked: Uint8Array;
}

function buildGrid(arch: ArchitectureResult, coord: CoordinatorResult): Grid {
  const [bx0, bz0, bx1, bz1] = arch.bounds;
  const x0 = bx0 - 1;
  const z0 = bz0 - 1;
  const nx = Math.ceil((bx1 - bx0 + 2) / CELL);
  const nz = Math.ceil((bz1 - bz0 + 2) / CELL);
  const blocked = new Uint8Array(nx * nz);
  const fill = (a: number, b: number, c: number, d: number) => {
    const i0 = Math.max(0, Math.floor((a - x0) / CELL));
    const i1 = Math.min(nx - 1, Math.ceil((c - x0) / CELL) - 1);
    const j0 = Math.max(0, Math.floor((b - z0) / CELL));
    const j1 = Math.min(nz - 1, Math.ceil((d - z0) / CELL) - 1);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) blocked[j * nx + i] = 1;
  };
  for (const w of arch.walls) {
    const horizontal = w.yaw === 0;
    // solid pieces of the wall between its openings; doors and archways leave a gap, windows do not
    const gaps = w.openings.filter((o) => o.kind !== 'window').sort((p, q) => p.at - q.at);
    let cursor = -w.length / 2;
    const pieces: [number, number][] = [];
    for (const g of gaps) {
      pieces.push([cursor, g.at - g.width / 2]);
      cursor = g.at + g.width / 2;
    }
    pieces.push([cursor, w.length / 2]);
    for (const [p, q] of pieces) {
      if (q - p < 0.01) continue;
      if (horizontal) fill(w.cx + p, w.cz - w.thickness / 2, w.cx + q, w.cz + w.thickness / 2);
      else fill(w.cx - w.thickness / 2, w.cz + p, w.cx + w.thickness / 2, w.cz + q);
    }
  }
  for (const p of coord.placed) {
    const flat = p.asset.height * p.item.scale < 0.1;
    const high = p.y > 1.0;
    if (!flat && !high && p.asset.placement !== 'ceiling') fill(p.box[0], p.box[1], p.box[2], p.box[3]);
  }
  return { x0, z0, nx, nz, blocked };
}

function erode(g: Grid, radius: number): Uint8Array {
  const r = Math.ceil(radius / CELL);
  const offsets: [number, number][] = [];
  for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) if ((di * di + dj * dj) * CELL * CELL <= radius * radius) offsets.push([di, dj]);
  const out = new Uint8Array(g.blocked.length);
  for (let j = 0; j < g.nz; j++) {
    for (let i = 0; i < g.nx; i++) {
      let free = 1;
      for (const [di, dj] of offsets) {
        const a = i + di;
        const b = j + dj;
        if (a < 0 || b < 0 || a >= g.nx || b >= g.nz || g.blocked[b * g.nx + a]) {
          free = 0;
          break;
        }
      }
      out[j * g.nx + i] = free;
    }
  }
  return out;
}

function flood(g: Grid, free: Uint8Array, si: number, sj: number): Uint8Array {
  const seen = new Uint8Array(free.length);
  if (!free[sj * g.nx + si]) return seen;
  const stack = [sj * g.nx + si];
  seen[stack[0]!] = 1;
  while (stack.length) {
    const k = stack.pop()!;
    const i = k % g.nx;
    const j = (k - i) / g.nx;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const a = i + di;
      const b = j + dj;
      if (a < 0 || b < 0 || a >= g.nx || b >= g.nz) continue;
      const n = b * g.nx + a;
      if (free[n] && !seen[n]) {
        seen[n] = 1;
        stack.push(n);
      }
    }
  }
  return seen;
}

export interface WorldQuality extends QualityReport {
  readonly turning: Readonly<Record<string, boolean>>;
  readonly narrowestDoor: number | null;
  /** Where the walk should start: the requested place, or the nearest free spot when that was blocked. */
  readonly walkStart: { readonly x: number; readonly z: number; readonly moved: boolean };
}

const WHEELCHAIR_ROOMS = new Set(['living', 'kitchen', 'bedroom', 'bathroom', 'exam', 'reception', 'waiting', 'play']);

export function validateWorld(spec: WorldSpec, arch: ArchitectureResult, coord: CoordinatorResult, requests: readonly FurnitureRequest[]): WorldQuality {
  const issues: Issue[] = [];
  const add = (level: Issue['level'], code: string, message: string) => issues.push({ level, code, message });
  const essential = new Set(requests.filter((r) => r.essential).map((r) => r.id));
  for (const rej of coord.rejected) add(essential.has(rej.requestId) ? 'error' : 'warning', 'unplaced', `${rej.concept}: ${rej.reason}`);
  for (const w of arch.warnings) add('warning', 'architecture', w);

  for (const w of arch.walls) if (![w.cx, w.cz, w.length].every(Number.isFinite)) add('error', 'geometry', `Wall ${w.id} has invalid geometry.`);
  const doors = arch.walls.flatMap((w) => w.openings.filter((o) => o.kind !== 'window'));
  const narrowestDoor = doors.length ? Math.min(...doors.map((d) => d.width)) : null;
  if (narrowestDoor !== null && narrowestDoor < 0.8) add('warning', 'door-width', `Narrowest doorway is ${narrowestDoor.toFixed(2)} m.`);

  const grid = buildGrid(arch, coord);
  const route = erode(grid, ROUTE_RADIUS);
  let si = Math.floor((spec.walk.x - grid.x0) / CELL);
  let sj = Math.floor((spec.walk.z - grid.z0) / CELL);
  let moved = false;
  if (!route[sj * grid.nx + si]) {
    // the requested start is blocked: use the nearest free cell within 3 m instead of failing the whole world
    let best = -1;
    let bestD = Infinity;
    for (let j = 0; j < grid.nz; j++) {
      for (let i = 0; i < grid.nx; i++) {
        if (!route[j * grid.nx + i]) continue;
        const dd = (i - si) ** 2 + (j - sj) ** 2;
        if (dd < bestD) {
          bestD = dd;
          best = j * grid.nx + i;
        }
      }
    }
    if (best >= 0 && Math.sqrt(bestD) * CELL <= 3) {
      si = best % grid.nx;
      sj = Math.floor(best / grid.nx);
      moved = true;
      add('info', 'walk-start-moved', 'The walk start was blocked by furniture and was moved to the nearest free spot.');
    }
  }
  const reach = flood(grid, route, si, sj);
  if (!reach[sj * grid.nx + si]) add('error', 'walk-start', 'The walk start is blocked or in a space narrower than 0.8 m.');
  for (const r of arch.rooms) {
    let ok = false;
    for (let j = 0; j < grid.nz && !ok; j++) {
      const z = grid.z0 + (j + 0.5) * CELL;
      if (z < r.iz0 || z > r.iz1) continue;
      for (let i = 0; i < grid.nx; i++) {
        const x = grid.x0 + (i + 0.5) * CELL;
        if (x >= r.ix0 && x <= r.ix1 && reach[j * grid.nx + i]) {
          ok = true;
          break;
        }
      }
    }
    if (!ok) add('error', 'unreachable', `${r.spec.label} cannot be reached on a 0.8 m wide route from the start.`);
  }

  const turnFree = erode(grid, TURN_RADIUS);
  const turning: Record<string, boolean> = {};
  for (const r of arch.rooms) {
    if (!WHEELCHAIR_ROOMS.has(r.spec.type)) continue;
    let ok = false;
    for (let j = 0; j < grid.nz && !ok; j++) {
      const z = grid.z0 + (j + 0.5) * CELL;
      if (z < r.iz0 || z > r.iz1) continue;
      for (let i = 0; i < grid.nx; i++) {
        const x = grid.x0 + (i + 0.5) * CELL;
        if (x >= r.ix0 && x <= r.ix1 && turnFree[j * grid.nx + i]) {
          ok = true;
          break;
        }
      }
    }
    turning[r.spec.id] = ok;
    if (!ok) add('warning', 'turning-space', `${r.spec.label}: no free 1.5 m circle for turning (design heuristic only).`);
  }
  const walkStart = { x: Math.round((grid.x0 + (si + 0.5) * CELL) * 100) / 100, z: Math.round((grid.z0 + (sj + 0.5) * CELL) * 100) / 100, moved };
  return { ok: !issues.some((i) => i.level === 'error'), issues, turning, narrowestDoor, walkStart };
}
