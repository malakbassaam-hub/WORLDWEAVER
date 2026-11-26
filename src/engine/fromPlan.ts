/**
 * ScenePlan (Gemini's structured output, or the labelled offline keyword plan) -> WorldSpec.
 *
 * The plan names rooms (type, size, whether it opens onto the previous room) and catalog items per room.
 * This module is the deterministic bridge to the shared engine: it derives a floor plan, doorways and windows,
 * then turns each room's items into furniture requests with anchors. It contains no authored floor plan:
 *   - up to three rooms form a single row (adjoining rooms, doors or open archways between them);
 *   - four or more form two rows on either side of a hall, with the entrance at the hall's west end.
 * Every number comes from the plan (room sizes) or from the room program rules below.
 *
 * Items the plan did not ask for are added only as a room's minimum program (a bed in a bedroom, a toilet and a
 * basin in a bathroom, kitchen units in a kitchen, one light per room); each addition is reported in `notes`.
 */
import { ASSET_BY_ID, type RoomType, type SceneAsset } from '../scenekit/catalog';
import type { PlanRoom, ScenePlan } from '../scenekit/plan';
import type { FloorKind, FurnitureRequest, OpeningSpec, RoomSpec, RunRequest, WallSide, WorldSpec } from './spec';

const T = 0.15;
const r1 = (n: number) => Math.round(n * 10) / 10;
const r2 = (n: number) => Math.round(n * 100) / 100;

const FLOOR: Record<RoomType, FloorKind> = {
  living: 'oak',
  dining: 'oak',
  bedroom: 'oak',
  office: 'oak',
  entry: 'tile',
  kitchen: 'tile',
  bathroom: 'tile',
  corridor: 'oak',
  reception: 'tile',
  waiting: 'oak',
  exam: 'tile',
  play: 'softmat',
  gallery: 'polished',
  lobby: 'polished',
};

export interface PlanSpec {
  readonly spec: WorldSpec;
  /** Plain-language notes: what the engine added or could not do. Shown to the user. */
  readonly notes: readonly string[];
}

interface Placement {
  readonly rooms: RoomSpec[];
  readonly openings: OpeningSpec[];
  readonly entrance: { x: number; z: number };
  readonly hall: boolean;
  readonly width: number;
  readonly depth: number;
}

function floorplan(plan: ScenePlan, door: number, hallWidth: number): Placement {
  const src = plan.rooms;
  const rooms: RoomSpec[] = [];
  const openings: OpeningSpec[] = [];
  const mk = (i: number, r: PlanRoom, x0: number, z0: number, x1: number, z1: number) =>
    rooms.push({ id: `r${i}`, type: r.type, label: r.label, x0: r2(x0), z0: r2(z0), x1: r2(x1), z1: r2(z1), floor: r.floor ?? plan.style?.floor ?? FLOOR[r.type] });

  if (src.length <= 3) {
    const depth = r1(Math.max(...src.map((r) => r.depth)));
    let x = 0;
    src.forEach((r, i) => {
      mk(i, r, x, 0, x + r.width, depth);
      if (i > 0) {
        const wide = r.openToPrevious;
        openings.push({ kind: wide ? 'archway' : 'door', x: r2(x), z: r2(depth / 2), width: wide ? Math.min(2.2, depth - 1) : door });
      }
      x += r.width;
    });
    const width = r1(x);
    openings.push({ kind: 'door', x: 0, z: r2(depth / 2), width: door });
    addWindows(rooms, openings, width, depth, [], { x: 0, z: depth / 2 });
    return { rooms, openings, entrance: { x: 0, z: r2(depth / 2) }, hall: false, width, depth };
  }

  const k = Math.ceil(src.length / 2);
  const north = src.slice(0, k);
  const south = src.slice(k);
  const rowWidth = (row: readonly PlanRoom[]) => row.reduce((n, r) => n + r.width, 0);
  const L = r1(Math.max(rowWidth(north), rowWidth(south)));
  const Dn = r1(Math.max(...north.map((r) => r.depth)));
  const Ds = r1(Math.max(...south.map((r) => r.depth)));
  const hz0 = Dn;
  const hz1 = r2(Dn + hallWidth);
  const place = (row: readonly PlanRoom[], offset: number, z0: number, z1: number, doorZ: number) => {
    const total = rowWidth(row);
    let x = 0;
    row.forEach((r, j) => {
      const w = (r.width / total) * L;
      const x1 = j === row.length - 1 ? L : x + w;
      mk(offset + j, r, x, z0, x1, z1);
      if (j > 0 && r.openToPrevious) openings.push({ kind: 'archway', x: r2(x), z: r2((z0 + z1) / 2), width: Math.min(2.2, z1 - z0 - 1) });
      openings.push({ kind: 'door', x: r2((x + x1) / 2), z: doorZ, width: door });
      x = x1;
    });
  };
  place(north, 0, 0, hz0, hz0);
  rooms.push({ id: 'hall', type: 'corridor', label: 'Hall', x0: 0, z0: hz0, x1: L, z1: hz1, floor: 'oak' });
  place(south, k, hz1, r2(hz1 + Ds), hz1);
  const entranceZ = r2((hz0 + hz1) / 2);
  openings.push({ kind: 'door', x: 0, z: entranceZ, width: door });
  const depth = r2(hz1 + Ds);
  addWindows(rooms, openings, L, depth, ['hall'], { x: 0, z: entranceZ });
  return { rooms, openings, entrance: { x: 0, z: entranceZ }, hall: true, width: L, depth };
}

/** One window per ~3.2 m of exterior wall (a small high one in a bathroom); nothing beside the entrance. */
function addWindows(rooms: readonly RoomSpec[], openings: OpeningSpec[], width: number, depth: number, skipIds: readonly string[], entrance: { x: number; z: number }): void {
  const eps = 0.01;
  for (const r of rooms) {
    if (skipIds.includes(r.id)) continue;
    const sides: { side: WallSide; len: number; fixed: number; from: number }[] = [];
    if (Math.abs(r.z0) < eps) sides.push({ side: 'n', len: r.x1 - r.x0, fixed: r.z0, from: r.x0 });
    if (Math.abs(r.z1 - depth) < eps) sides.push({ side: 's', len: r.x1 - r.x0, fixed: r.z1, from: r.x0 });
    if (Math.abs(r.x1 - width) < eps) sides.push({ side: 'e', len: r.z1 - r.z0, fixed: r.x1, from: r.z0 });
    if (Math.abs(r.x0) < eps && !(entrance.z > r.z0 && entrance.z < r.z1)) sides.push({ side: 'w', len: r.z1 - r.z0, fixed: r.x0, from: r.z0 });
    for (const s of sides) {
      const bath = r.type === 'bathroom';
      const n = bath ? 1 : Math.max(1, Math.floor(s.len / 3.2));
      const w = bath ? 0.8 : r.type === 'kitchen' ? 1.2 : 1.4;
      if (s.len < w + 1) continue;
      for (let i = 0; i < n; i++) {
        const along = r2(s.from + ((i + 0.5) * s.len) / n);
        const horizontal = s.side === 'n' || s.side === 's';
        openings.push({ kind: 'window', x: horizontal ? along : s.fixed, z: horizontal ? s.fixed : along, width: w, height: bath ? 0.6 : 1.4, sill: bath ? 1.5 : 0.95 });
      }
    }
  }
}

// ---- furniture -------------------------------------------------------------------------------

const KITCHEN_RANK: Record<string, number> = { refrigerator: 0, 'kitchen-base': 1, 'kitchen-counter': 1, 'kitchen-drawers': 2, 'kitchen-sink': 3, stove: 4 };
const isKitchenUnit = (a: SceneAsset) => a.id in KITCHEN_RANK;

function countOn(spec: { rooms: RoomSpec[]; openings: OpeningSpec[] }, r: RoomSpec, side: WallSide): number {
  // doors and archways weigh three times a window: furniture prefers walls without them
  return spec.openings.reduce((n, o) => {
    const on =
      side === 'n' ? Math.abs(o.z - r.z0) < 0.05 && o.x > r.x0 && o.x < r.x1 : side === 's' ? Math.abs(o.z - r.z1) < 0.05 && o.x > r.x0 && o.x < r.x1 : side === 'w' ? Math.abs(o.x - r.x0) < 0.05 && o.z > r.z0 && o.z < r.z1 : Math.abs(o.x - r.x1) < 0.05 && o.z > r.z0 && o.z < r.z1;
    return on ? n + (o.kind === 'window' ? 1 : 3) : n;
  }, 0);
}

/** Evenly spread grid slots inside a room, nearest the centre first. Offsets are from the room centre. */
function slots(w: number, d: number, step = 1.5): [number, number][] {
  const out: [number, number][] = [];
  const nx = Math.max(0, Math.floor((w - 2.2) / step / 2));
  const nz = Math.max(0, Math.floor((d - 2.2) / step / 2));
  for (let i = -nx; i <= nx; i++) for (let j = -nz; j <= nz; j++) out.push([r2(i * step), r2(j * step)]);
  return out.sort((a, b) => Math.hypot(a[0], a[1]) - Math.hypot(b[0], b[1]));
}

const SIDES: { side: 'back' | 'front' | 'left' | 'right'; turn: number }[] = [
  { side: 'back', turn: 0 },
  { side: 'front', turn: Math.PI },
  { side: 'left', turn: Math.PI / 2 },
  { side: 'right', turn: -Math.PI / 2 },
];

function program(plan: ScenePlan, room: PlanRoom, notes: string[]): { id: string; count: number }[] {
  const items = room.items.map((i) => ({ id: i.assetId, count: i.count }));
  const has = (pred: (id: string) => boolean) => items.some((i) => pred(i.id));
  const add = (id: string, count = 1) => {
    const found = items.find((i) => i.id === id);
    if (found) found.count += count;
    else items.push({ id, count });
  };
  const note = (what: string) => notes.push(`${room.label}: added ${what} (the plan had none).`);
  if (room.type === 'bedroom' && !has((id) => ['bed', 'bed-double', 'bed-single'].includes(id))) {
    add('bed-double');
    note('a bed');
  }
  if (room.type === 'bathroom' && !has((id) => id === 'bathroom-fixtures' || id === 'toilet')) {
    add('toilet');
    add('wall-basin');
    add('roll-in-shower');
    note('a toilet, wall-hung basin and level-access shower');
  }
  if (plan.accessible && room.type === 'bathroom' && !has((id) => id === 'grab-bar')) {
    add('grab-bar', 2);
    note('two grab bars');
  }
  if (room.type === 'kitchen' && !has((id) => id in KITCHEN_RANK || id === 'kitchen-island')) {
    for (const id of ['refrigerator', 'kitchen-base', 'kitchen-sink', 'stove', 'kitchen-base']) add(id);
    note('a kitchen run (fridge, units, sink, cooker)');
  }
  if (!has((id) => id === 'ceiling-lamp')) add('ceiling-lamp', room.width * room.depth > 20 ? 2 : 1);
  return items.filter((i) => ASSET_BY_ID.has(i.id));
}

export function specFromPlan(plan: ScenePlan, seed: number): PlanSpec {
  const notes: string[] = [];
  const door = plan.accessible ? 1.0 : 0.9;
  const fp = floorplan(plan, door, plan.accessible ? 1.8 : 1.4);
  const furniture: FurnitureRequest[] = [];
  const runs: RunRequest[] = [];
  const partial = { rooms: fp.rooms, openings: fp.openings };

  const planRooms: { room: PlanRoom; spec: RoomSpec }[] = plan.rooms.map((room, i) => ({ room, spec: fp.rooms.find((r) => r.id === `r${i}`)! }));
  for (const { room, spec: rs } of planRooms) {
    const w = rs.x1 - rs.x0 - T;
    const d = rs.z1 - rs.z0 - T;
    const list = program(plan, room, notes);
    const walls = (['n', 's', 'e', 'w'] as WallSide[]).sort((a, b) => countOn(partial, rs, a) - countOn(partial, rs, b) || Number(b === 'n') - Number(a === 'n'));
    const wallLen = (s: WallSide) => (s === 'n' || s === 's' ? w : d);
    const expanded: { asset: SceneAsset; n: number }[] = [];
    for (const it of list) {
      const asset = ASSET_BY_ID.get(it.id)!;
      for (let n = 0; n < Math.min(it.count, 12); n++) expanded.push({ asset, n });
    }
    const id = (a: SceneAsset, n: number) => `${rs.id}-${a.id}-${n}`;
    const kitchen = expanded.filter((e) => isKitchenUnit(e.asset)).sort((a, b) => (KITCHEN_RANK[a.asset.id] ?? 9) - (KITCHEN_RANK[b.asset.id] ?? 9));
    const rest = expanded.filter((e) => !isKitchenUnit(e.asset));

    if (kitchen.length) {
      let total = 0;
      const modules: RunRequest['modules'][number][] = [];
      for (const e of kitchen) {
        const wdt = e.asset.footprint[0];
        if (total + wdt > wallLen(walls[0]!) - 0.4) {
          notes.push(`${room.label}: the ${e.asset.label.toLowerCase()} did not fit along the kitchen wall and was left out.`);
          continue;
        }
        total += wdt;
        modules.push({ concept: e.asset.id, ...(e.asset.id === 'kitchen-sink' ? { clearFront: 1.0 } : {}) });
      }
      if (modules.length) runs.push({ id: `${rs.id}-run`, room: rs.id, wall: walls[0]!, from: r2(0.2), modules });
    }

    const wallItems = rest.filter((e) => e.asset.placement === 'wall' && e.asset.rooms !== undefined);
    const wallItemsAny = rest.filter((e) => e.asset.placement === 'wall' && e.asset.rooms === undefined);
    const bySide = new Map<WallSide, typeof wallItems>();
    [...wallItems, ...wallItemsAny].forEach((e, k) => {
      const side = walls[(k + (kitchen.length ? 1 : 0)) % 4]!;
      bySide.set(side, [...(bySide.get(side) ?? []), e]);
    });
    for (const [side, list2] of bySide) {
      list2.forEach((e, j) => {
        const len = wallLen(side);
        furniture.push({
          id: id(e.asset, e.n),
          concept: e.asset.id,
          room: rs.id,
          anchor: { kind: 'wall', wall: side, at: r2(((j + 1) / (list2.length + 1)) * len) },
          clearFront: e.asset.accessible ? 0.9 : 0.5,
          ...(e.asset.id === 'kitchen-upper' ? { elevation: 1.45 } : {}),
          ...(e.asset.id === 'television' ? { elevation: 0.9 } : {}),
        });
      });
    }

    const floorItems = rest.filter((e) => e.asset.placement === 'floor');
    const flat = floorItems.filter((e) => e.asset.height < 0.05);
    const solid = floorItems.filter((e) => e.asset.height >= 0.05);
    const grid = slots(w, d);
    const tables = solid.filter((e) => /table|desk|counter|island/.test(e.asset.id));
    solid.forEach((e, k) => {
      const [dx, dz] = grid[(k + 1) % Math.max(1, grid.length)] ?? [0, 0];
      furniture.push({ id: id(e.asset, e.n), concept: e.asset.id, room: rs.id, anchor: { kind: 'center', dx, dz } });
    });
    flat.forEach((e) => furniture.push({ id: id(e.asset, e.n), concept: e.asset.id, room: rs.id, anchor: { kind: 'center', dx: 0, dz: 0 } }));

    const chairs = rest.filter((e) => e.asset.placement === 'table-set');
    chairs.forEach((e, k) => {
      const table = tables[0];
      if (!table) {
        const [dx, dz] = grid[(k + 3) % Math.max(1, grid.length)] ?? [0, 0];
        furniture.push({ id: id(e.asset, e.n), concept: e.asset.id, room: rs.id, anchor: { kind: 'center', dx, dz } });
        return;
      }
      const s = SIDES[k % 4]!;
      furniture.push({ id: id(e.asset, e.n), concept: e.asset.id, room: rs.id, anchor: { kind: 'beside', target: id(table.asset, table.n), side: s.side, gap: 0.03 + Math.floor(k / 4) * 0.5 }, turn: s.turn });
    });

    const lamps = rest.filter((e) => e.asset.placement === 'ceiling');
    lamps.forEach((e, k) => {
      const n = lamps.length;
      const [dx, dz] = n === 1 ? [0, 0] : [(k - (n - 1) / 2) * Math.min(2.5, w / n), 0];
      furniture.push({ id: id(e.asset, e.n), concept: e.asset.id, room: rs.id, anchor: { kind: 'center', dx: r2(dx), dz } });
    });
  }

  // grab bars, wall elevation
  const fixed = furniture.map((f) => (f.concept === 'grab-bar' ? { ...f, elevation: 0.85 } : f));

  const first = fp.rooms.find((r) => r.id === 'r0') ?? fp.rooms[0]!;
  const spec: WorldSpec = {
    id: `engine-${seed.toString(36)}`,
    title: plan.title,
    summary: plan.summary || plan.title,
    seed,
    architecture: { wallHeight: 2.7, wallThickness: T, interiorColor: '#f4f1ea', exteriorColor: '#e3d9c8', rooms: fp.rooms, openings: fp.openings },
    furniture: fixed,
    runs,
    environment: { lawnHalf: Math.max(30, Math.ceil(Math.max(fp.width, fp.depth) * 1.6)), treeCount: 12, shrubCount: 12, entrance: { x: fp.entrance.x, z: fp.entrance.z, facing: 'w' }, timeOfDay: plan.timeOfDay },
    walk: { x: 1.0, z: fp.entrance.z, lookX: fp.hall ? fp.width / 2 : (first.x0 + first.x1) / 2, lookZ: fp.hall ? fp.entrance.z : (first.z0 + first.z1) / 2 },
  };
  return { spec, notes };
}
