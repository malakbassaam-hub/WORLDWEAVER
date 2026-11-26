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
  'possibility-lab': 'polished',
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

/** How room `i` joins the one before it: 'none' means no wall at all (true open-plan, same space). */
function joinKind(r: PlanRoom): 'none' | 'open' | 'door' {
  if (r.connection) return r.connection === 'none' ? 'none' : r.connection === 'open' ? 'open' : 'door';
  return r.openToPrevious ? 'open' : 'door';
}

/** Maps each `PlanRoom` index to the id of the `RoomSpec` it ends up sharing (its merge group's first member). */
export type RoomGroupMap = ReadonlyMap<number, string>;

function floorplan(plan: ScenePlan, door: number, hallWidth: number): { placement: Placement; groupOf: RoomGroupMap } {
  const src = plan.rooms;
  const rooms: RoomSpec[] = [];
  const openings: OpeningSpec[] = [];
  const glassWalls = plan.style?.glazing === 'glass-walls';
  const groupOf = new Map<number, string>();
  // groups[j] = plan-room indices sharing one RoomSpec (consecutive rooms joined by 'none')
  const groups: number[][] = [];
  src.forEach((r, i) => {
    if (i > 0 && joinKind(r) === 'none') groups[groups.length - 1]!.push(i);
    else groups.push([i]);
  });
  const mk = (i: number, r: PlanRoom, x0: number, z0: number, x1: number, z1: number) =>
    rooms.push({
      id: `r${i}`,
      type: r.type,
      label: r.label,
      x0: r2(x0),
      z0: r2(z0),
      x1: r2(x1),
      z1: r2(z1),
      floor: r.floor ?? plan.style?.floor ?? FLOOR[r.type],
      ...((r.wallColor ?? plan.style?.wallColor) ? { wallColor: r.wallColor ?? plan.style?.wallColor } : {}),
      ...(glassWalls ? { glassWalls: true } : {}),
    });
  /** Places one merge group as a single RoomSpec spanning all its members' widths; registers groupOf. */
  const mkGroup = (group: readonly number[], x0: number, z0: number, x1: number, z1: number) => {
    const first = src[group[0]!]!;
    mk(group[0]!, first, x0, z0, x1, z1);
    const specId = `r${group[0]}`;
    for (const idx of group) groupOf.set(idx, specId);
  };

  if (src.length <= 3) {
    const depth = r1(Math.max(...src.map((r) => r.depth)));
    let x = 0;
    for (const group of groups) {
      const groupWidth = group.reduce((n, idx) => n + src[idx]!.width, 0);
      const first = group[0]!;
      mkGroup(group, x, 0, x + groupWidth, depth);
      if (first > 0) {
        const kind = joinKind(src[first]!);
        const wide = kind === 'open';
        openings.push({ kind: wide ? 'archway' : 'door', x: r2(x), z: r2(depth / 2), width: wide ? Math.min(2.2, depth - 1) : door });
      }
      x += groupWidth;
    }
    const width = r1(x);
    openings.push({ kind: 'door', x: 0, z: r2(depth / 2), width: door });
    addWindows(rooms, openings, width, depth, [], { x: 0, z: depth / 2 });
    return { placement: { rooms, openings, entrance: { x: 0, z: r2(depth / 2) }, hall: false, width, depth }, groupOf };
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
    let j = 0;
    while (j < row.length) {
      const group: number[] = [offset + j];
      let w = (row[j]!.width / total) * L;
      while (j + 1 < row.length && joinKind(row[j + 1]!) === 'none') {
        j++;
        group.push(offset + j);
        w += (row[j]!.width / total) * L;
      }
      const first = group[0]!;
      const x1 = j === row.length - 1 ? L : x + w;
      mkGroup(group, x, z0, x1, z1);
      if (first > offset) {
        const kind = joinKind(src[first]!);
        if (kind === 'open') openings.push({ kind: 'archway', x: r2(x), z: r2((z0 + z1) / 2), width: Math.min(2.2, z1 - z0 - 1) });
      }
      openings.push({ kind: 'door', x: r2((x + x1) / 2), z: doorZ, width: door });
      x = x1;
      j++;
    }
  };
  place(north, 0, 0, hz0, hz0);
  rooms.push({ id: 'hall', type: 'corridor', label: 'Hall', x0: 0, z0: hz0, x1: L, z1: hz1, floor: 'oak' });
  place(south, k, hz1, r2(hz1 + Ds), hz1);
  const entranceZ = r2((hz0 + hz1) / 2);
  openings.push({ kind: 'door', x: 0, z: entranceZ, width: door });
  const depth = r2(hz1 + Ds);
  addWindows(rooms, openings, L, depth, ['hall'], { x: 0, z: entranceZ });
  return { placement: { rooms, openings, entrance: { x: 0, z: entranceZ }, hall: true, width: L, depth }, groupOf };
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
  // 1.0 m clears the validator's 0.8 m-wide route check (ROUTE_RADIUS erosion) with margin at a
  // T-junction. 0.9 m was found, while investigating this sprint, to fail that check for some
  // multi-room layouts (an 8-room home: every room reported unreachable) even though a person
  // obviously fits through a 0.9 m opening: the erosion disc's own footprint, not the door, was the
  // tight dimension at exactly 0.9 m with zero rounding margin. Accessible plans still use the same
  // width; there is nothing wider to apply for them under the current scheme.
  const door = 1.0;
  const { placement: fp, groupOf } = floorplan(plan, door, plan.accessible ? 1.8 : 1.4);
  const furniture: FurnitureRequest[] = [];
  const runs: RunRequest[] = [];
  const partial = { rooms: fp.rooms, openings: fp.openings };

  // Open-plan members share one RoomSpec. Each plan room still gets its own x-slice of that shared
  // rectangle (in plan order, proportional to its own width) so its items land in its own part of the
  // merged space instead of piling into the shared rectangle's centre.
  const sharedWidth = new Map<string, number>();
  for (let i = 0; i < plan.rooms.length; i++) sharedWidth.set(groupOf.get(i)!, (sharedWidth.get(groupOf.get(i)!) ?? 0) + plan.rooms[i]!.width);
  const sliceCursor = new Map<string, number>();
  const planRooms: { room: PlanRoom; spec: RoomSpec }[] = plan.rooms.map((room, i) => {
    const specId = groupOf.get(i)!;
    const shared = fp.rooms.find((r) => r.id === specId)!;
    const members = [...groupOf.entries()].filter(([, g]) => g === specId).length;
    if (members === 1) return { room, spec: shared };
    const total = sharedWidth.get(specId)!;
    const used = sliceCursor.get(specId) ?? 0;
    const frac0 = used / total;
    const frac1 = (used + room.width) / total;
    sliceCursor.set(specId, used + room.width);
    const fullW = shared.x1 - shared.x0;
    const slice: RoomSpec = { ...shared, id: `${specId}#${i}`, label: room.label, x0: r2(shared.x0 + frac0 * fullW), x1: r2(shared.x0 + frac1 * fullW) };
    return { room, spec: slice };
  });
  for (const { room, spec: rs } of planRooms) {
    // A sliced sub-room (one member of an open-plan merge group) has no walls of its own: it is a
    // zone within the shared room. Its items are centred inside its own slice of the shared
    // rectangle, biased toward the real walls only when the slice happens to touch them, instead of
    // being anchored to walls that may belong to a different zone of the same open space.
    const sliced = rs.id.includes('#');
    const specId = sliced ? rs.id.split('#')[0]! : rs.id;
    const shared = fp.rooms.find((r) => r.id === specId)!;
    const sliceCx = sliced ? (rs.x0 + rs.x1) / 2 - (shared.x0 + shared.x1) / 2 : 0;
    const w = rs.x1 - rs.x0 - T;
    const d = rs.z1 - rs.z0 - T;
    const list = program(plan, room, notes);
    const walls = (['n', 's', 'e', 'w'] as WallSide[]).sort((a, b) => countOn(partial, shared, a) - countOn(partial, shared, b) || Number(b === 'n') - Number(a === 'n'));
    const wallLen = (s: WallSide) => (s === 'n' || s === 's' ? w : d);
    const expanded: { asset: SceneAsset; n: number }[] = [];
    for (const it of list) {
      const asset = ASSET_BY_ID.get(it.id)!;
      for (let n = 0; n < Math.min(it.count, 12); n++) expanded.push({ asset, n });
    }
    const id = (a: SceneAsset, n: number) => `${rs.id}-${a.id}-${n}`;
    const kitchen = expanded.filter((e) => isKitchenUnit(e.asset)).sort((a, b) => (KITCHEN_RANK[a.asset.id] ?? 9) - (KITCHEN_RANK[b.asset.id] ?? 9));
    const rest = expanded.filter((e) => !isKitchenUnit(e.asset));
    // How deep the zone's own wall-like or kitchenette items reach into the room from its "back"
    // edge, so the floor-item grid below can start past them instead of guessing and colliding.
    let wallZoneDepth = 0;

    if (kitchen.length && !sliced) {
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
      if (modules.length) runs.push({ id: `${rs.id}-run`, room: specId, wall: walls[0]!, from: r2(0.2), modules });
    } else if (kitchen.length) {
      // A kitchenette zone inside an open-plan room: no run, each unit lined up along the zone's
      // own back edge (one row, like a real kitchenette against a wall) instead of a 3-wide grid
      // that could reach past the zone into the room's open floor.
      const kRow = -d / 2 + 0.9;
      wallZoneDepth = Math.max(wallZoneDepth, 0.9 + 0.5);
      const kGap = 0.04;
      let kCursor = -(kitchen.reduce((n, e) => n + e.asset.footprint[0], 0) + kGap * (kitchen.length - 1)) / 2;
      kitchen.forEach((e) => {
        const wdt = e.asset.footprint[0];
        furniture.push({ id: id(e.asset, e.n), concept: e.asset.id, room: specId, anchor: { kind: 'center', dx: r2(sliceCx + kCursor + wdt / 2), dz: r2(kRow) } });
        kCursor += wdt + kGap;
      });
    }

    if (!sliced) {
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
            room: specId,
            anchor: { kind: 'wall', wall: side, at: r2(((j + 1) / (list2.length + 1)) * len) },
            clearFront: e.asset.accessible ? 0.9 : 0.5,
            ...(e.asset.id === 'kitchen-upper' ? { elevation: 1.45 } : {}),
            ...(e.asset.id === 'television' ? { elevation: 0.9 } : {}),
          });
        });
      }
    }
    if (sliced) {
      // Zone furniture that would normally hang on a wall instead sits against the zone's own edge
      // of the shared room, so a "wall" item (a bookshelf, a sensory panel) still reads as belonging
      // to its zone rather than drifting to the room's real perimeter.
      const wallLike = rest.filter((e) => e.asset.placement === 'wall');
      wallLike.forEach((e, j) => {
        const n = wallLike.length;
        const spread = n > 1 ? (j - (n - 1) / 2) * 0.9 : 0;
        const inset = Math.max(0.9, e.asset.footprint[1] / 2 + 0.5);
        wallZoneDepth = Math.max(wallZoneDepth, inset + e.asset.footprint[1] / 2 + 0.4);
        furniture.push({ id: id(e.asset, e.n), concept: e.asset.id, room: specId, anchor: { kind: 'center', dx: r2(sliceCx + spread), dz: r2(-d / 2 + inset) }, clearFront: e.asset.accessible ? 0.9 : 0.5 });
      });
    }

    const floorItems = rest.filter((e) => e.asset.placement === 'floor' || (sliced && e.asset.placement === 'wall'));
    const flat = floorItems.filter((e) => e.asset.height < 0.05);
    const solid = floorItems.filter((e) => e.asset.height >= 0.05 && !(sliced && e.asset.placement === 'wall'));
    // For a sliced zone, the grid starts just past the zone's own wall-like items instead of at the
    // slice's true centre, so a floor item (an armchair, a kitchen island) is never offered a slot
    // that the wall-like pass already claimed.
    const wallZoneLine = -d / 2 + wallZoneDepth;
    const gridZOffset = sliced && wallZoneDepth > 0 ? Math.min(d / 2 - 0.6, wallZoneLine + 0.9) : 0;
    const rawGrid = slots(w, d).map(([gx, gz]) => [gx, r2(gz + gridZOffset)] as [number, number]);
    // Never offer a slot that falls back behind the zone's own wall-like items: shifting the whole
    // grid forward is not enough on its own because slots() re-sorts by distance from the room
    // centre, which can still surface a slot nearer the wall line than the shift intended.
    const grid = sliced && wallZoneDepth > 0 ? rawGrid.filter(([, gz]) => gz > wallZoneLine + 0.3) : rawGrid;
    // Dining chairs belong beside a dining table specifically; if there is also a kitchen island or
    // desk in the same room, a chair must not bind to that instead, or four chairs placed "beside"
    // a short island (its depth, not its width) can overlap each other.
    const tableLike = solid.filter((e) => /table|desk|counter|island/.test(e.asset.id));
    const diningTable = tableLike.find((e) => e.asset.id === 'dining-table');
    const tables = diningTable ? [diningTable, ...tableLike.filter((e) => e !== diningTable)] : tableLike;
    // A long item (its footprint's longer side over half the room's matching dimension: a reception
    // counter, a long desk) goes against the least-obstructed wall (same ranking the wall-item pass
    // uses) rather than the room's open-floor grid, so its length cannot land across a door's own
    // clearance the way a central placement risked.
    const wallSide = walls[0]!;
    const alongWall = wallSide === 'n' || wallSide === 's';
    solid.forEach((e, k) => {
      const long = Math.max(e.asset.footprint[0], e.asset.footprint[1]);
      const matchDim = alongWall ? w : d;
      if (!sliced && long > matchDim * 0.45) {
        const depthIn = Math.min(e.asset.footprint[1], e.asset.footprint[0]) / 2 + 0.5;
        const dx = alongWall ? 0 : wallSide === 'w' ? -w / 2 + depthIn : w / 2 - depthIn;
        const dz = alongWall ? (wallSide === 'n' ? -d / 2 + depthIn : d / 2 - depthIn) : 0;
        furniture.push({ id: id(e.asset, e.n), concept: e.asset.id, room: specId, anchor: { kind: 'center', dx: r2(sliceCx + dx), dz: r2(dz) }, turn: alongWall ? 0 : Math.PI / 2 });
        return;
      }
      const [gx, gz] = grid[(k + 1) % Math.max(1, grid.length)] ?? [0, 0];
      furniture.push({ id: id(e.asset, e.n), concept: e.asset.id, room: specId, anchor: { kind: 'center', dx: r2(sliceCx + gx), dz: gz } });
    });
    flat.forEach((e) => furniture.push({ id: id(e.asset, e.n), concept: e.asset.id, room: specId, anchor: { kind: 'center', dx: r2(sliceCx), dz: gridZOffset } }));

    const chairs = rest.filter((e) => e.asset.placement === 'table-set');
    // In a sliced zone (an open-plan room's own slim portion), only the table's front and back have
    // real clearance: its left and right usually run straight into the next zone within the same
    // narrow slice, which is what put chairs through a neighbouring kitchen island.
    const chairSides = sliced ? SIDES.filter((s) => s.side === 'front' || s.side === 'back') : SIDES;
    chairs.forEach((e, k) => {
      const table = tables[0];
      if (!table) {
        const [gx, gz] = grid[(k + 3) % Math.max(1, grid.length)] ?? [0, 0];
        furniture.push({ id: id(e.asset, e.n), concept: e.asset.id, room: specId, anchor: { kind: 'center', dx: r2(sliceCx + gx), dz: gz } });
        return;
      }
      const s = chairSides[k % chairSides.length]!;
      furniture.push({ id: id(e.asset, e.n), concept: e.asset.id, room: specId, anchor: { kind: 'beside', target: id(table.asset, table.n), side: s.side, gap: 0.03 + Math.floor(k / chairSides.length) * 0.5 }, turn: s.turn });
    });

    const lamps = rest.filter((e) => e.asset.placement === 'ceiling');
    lamps.forEach((e, k) => {
      const n = lamps.length;
      const [dx, dz] = n === 1 ? [0, 0] : [(k - (n - 1) / 2) * Math.min(2.5, w / n), 0];
      furniture.push({ id: id(e.asset, e.n), concept: e.asset.id, room: specId, anchor: { kind: 'center', dx: r2(sliceCx + dx), dz } });
    });

    // Zones: functional areas inside this one room (a play corner in an exam room). Each zone's
    // items cluster in one corner of the room, in the order the plan listed the zones, so they read
    // as a distinct area without needing a wall. Up to four zones use the four corners; a fifth and
    // beyond fall back to the room's own grid.
    const ALL_CORNERS: readonly [number, number][] = [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ];
    // Corners ranked by distance from the nearest door or archway on the real room, farthest first,
    // so a zone (a sleeping area, a play corner) never lands in the one spot a doorway's own
    // clearance already claims.
    const roomDoors = partial.openings.filter((o) => (o.kind === 'door' || o.kind === 'archway') && o.x >= shared.x0 - 0.1 && o.x <= shared.x1 + 0.1 && o.z >= shared.z0 - 0.1 && o.z <= shared.z1 + 0.1);
    const cornerWorld = (c: readonly [number, number]): [number, number] => [(shared.x0 + shared.x1) / 2 + sliceCx + (c[0] * w) / 2, (shared.z0 + shared.z1) / 2 + (c[1] * d) / 2];
    const cornerDoorDistance = (c: readonly [number, number]): number => {
      if (roomDoors.length === 0) return 0;
      const [cx, cz] = cornerWorld(c);
      return Math.min(...roomDoors.map((o) => Math.hypot(o.x - cx, o.z - cz)));
    };
    // A corner on the same side as the zone's own wall-like items (a sofa already pinned to one
    // edge of this slice) is penalised too, so a zone does not land on top of furniture the wall-item
    // pass above has already placed along that edge.
    const wallZoneSide = sliced && wallZoneDepth > 0 ? (-1 as const) : (0 as const);
    const cornerScore = (c: readonly [number, number]): number => cornerDoorDistance(c) - (wallZoneSide !== 0 && c[1] === wallZoneSide ? 100 : 0);
    const ZONE_CORNERS = roomDoors.length > 0 || wallZoneSide !== 0 ? [...ALL_CORNERS].sort((a, b) => cornerScore(b) - cornerScore(a)) : ALL_CORNERS;
    (room.zones ?? []).forEach((zone, zi) => {
      const corner = ZONE_CORNERS[zi % 4]!;
      const zoneItems = zone.items.flatMap((i) => {
        const asset = ASSET_BY_ID.get(i.assetId);
        return asset ? Array.from({ length: Math.min(i.count, 8) }, (_, n) => ({ asset, n })) : [];
      });
      // Margin from the room edge big enough for the largest item in the zone, so a corner bias
      // never pushes a chunky item (a play structure) through the wall it is meant to sit near.
      const margin = Math.max(1.1, ...zoneItems.map((e) => Math.max(e.asset.footprint[0], e.asset.footprint[1]) / 2 + 0.5));
      const cornerDx = corner[0] * Math.max(0, w / 2 - margin);
      const cornerDz = corner[1] * Math.max(0, d / 2 - margin);
      zoneItems.forEach((e, k) => {
        // The zone's first (usually largest) item anchors the corner itself; later items step
        // outward from it towards the room centre, never further from centre than the anchor.
        const spread = Math.max(0.7, e.asset.footprint[0] + 0.2);
        const stepX = corner[0] < 0 ? 1 : -1;
        const stepZ = corner[1] < 0 ? 1 : -1;
        const jx = k === 0 ? 0 : stepX * spread * Math.ceil(k / 2);
        const jz = k === 0 ? 0 : k % 2 === 1 ? 0 : stepZ * spread * Math.ceil(k / 2);
        const zoneId = `${rs.id}-z${zi}-${e.asset.id}-${e.n}`;
        furniture.push({ id: zoneId, concept: e.asset.id, room: specId, anchor: { kind: 'center', dx: r2(sliceCx + cornerDx + jx), dz: r2(cornerDz + jz) }, name: zone.label });
      });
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
    architecture: { wallHeight: plan.style?.ceilingHeight ?? 2.7, wallThickness: T, interiorColor: plan.style?.wallColor ?? '#f4f1ea', exteriorColor: '#e3d9c8', rooms: fp.rooms, openings: fp.openings },
    furniture: fixed,
    runs,
    environment: { lawnHalf: Math.max(30, Math.ceil(Math.max(fp.width, fp.depth) * 1.6)), treeCount: 12, shrubCount: 12, entrance: { x: fp.entrance.x, z: fp.entrance.z, facing: 'w' }, timeOfDay: plan.timeOfDay, ...(plan.style?.lighting ? { lighting: plan.style.lighting } : {}) },
    walk: { x: 1.0, z: fp.entrance.z, lookX: fp.hall ? fp.width / 2 : (first.x0 + first.x1) / 2, lookZ: fp.hall ? fp.entrance.z : (first.z0 + first.z1) / 2 },
  };
  return { spec, notes };
}
