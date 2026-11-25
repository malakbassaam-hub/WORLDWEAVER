/**
 * Deterministic interior layout: a spine plan. A corridor runs west to east;
 * rooms sit in a north row and a south row, each opening onto the corridor
 * through a door. Rooms marked open-plan share no wall with the previous room.
 * Furniture follows simple rules (wall pieces against walls clear of doors and
 * windows, tables in the middle with chairs around them, a turning space kept
 * clear in accessible plans).
 *
 * Same plan + same seed => identical layout. All distances are metres.
 */
import { createRng } from '../core/random';
import { ASSET_BY_ID } from './catalog';
import type { PlanItem, PlanRoom, ScenePlan } from './plan';
import { assetOf, jitter, Occupancy, round2, yawFacing, type Placed, type SceneLayout } from './layoutCommon';

export const WALL_T = 0.12;
export const WALL_H = 2.7;
type Side = 'n' | 's' | 'e' | 'w';

interface RoomRect {
  readonly room: PlanRoom;
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  readonly row: 'n' | 's';
  readonly doorSide: Side;
  /** Sides with no wall (open plan). */
  readonly open: Set<Side>;
  /** Sides on the outside of the building. */
  readonly exterior: Set<Side>;
  doorAlong: number;
}

const FLOOR_FOR: Record<string, 'wood' | 'tile'> = { living: 'wood', dining: 'wood', bedroom: 'wood', office: 'wood', entry: 'tile', kitchen: 'tile', bathroom: 'tile', corridor: 'tile', reception: 'tile', waiting: 'wood', exam: 'tile', play: 'wood' };

export function layoutInterior(plan: ScenePlan, seed: number): SceneLayout {
  const rng = createRng(seed ^ 0x51ed270b);
  const out: Placed[] = [];
  const warnings: string[] = [];
  const requested: Record<string, number> = {};
  const placed: Record<string, number> = {};
  const counters = new Map<string, number>();
  const acc = plan.accessible;
  const corridorW = acc ? 1.8 : 1.4;
  const doorW = acc ? 1.1 : 0.95;

  const rooms = plan.rooms.filter((r) => r.type !== 'corridor');
  if (rooms.length === 0) return { items: [], extent: 10, warnings: ['The plan has no rooms.'], focus: [0, 0], walk: { x: 0, z: 0, lookX: 1, lookZ: 0 }, stats: { requested, placed } };

  // groups of open-plan rooms stay together in one row
  const groups: PlanRoom[][] = [];
  for (const r of rooms) {
    if (r.openToPrevious && groups.length > 0) (groups[groups.length - 1] as PlanRoom[]).push(r);
    else groups.push([r]);
  }
  const rowGroups: PlanRoom[][][] = [[], []];
  const rowW = [0, 0];
  for (const g of groups) {
    const w = g.reduce((n, r) => n + r.width, 0);
    const target = rowW[0]! <= rowW[1]! ? 0 : 1;
    (rowGroups[target] as PlanRoom[][]).push(g);
    rowW[target] = (rowW[target] as number) + w;
  }
  if (rowGroups[1]!.length === 0 && rowGroups[0]!.length > 1) {
    const last = rowGroups[0]!.pop() as PlanRoom[];
    rowGroups[1]!.push(last);
    const w = last.reduce((n, r) => n + r.width, 0);
    rowW[0] = (rowW[0] as number) - w;
    rowW[1] = w;
  }
  const L = Math.max(rowW[0] as number, rowW[1] as number, 4);
  const depthOf = (gs: PlanRoom[][]) => Math.max(3.2, ...gs.flat().map((r) => r.depth));
  const dN = depthOf(rowGroups[0] as PlanRoom[][]);
  const dS = rowGroups[1]!.length ? depthOf(rowGroups[1] as PlanRoom[][]) : 0;

  const rects: RoomRect[] = [];
  const buildRow = (gs: PlanRoom[][], row: 'n' | 's', z0: number, z1: number) => {
    let x = 0;
    const flat = gs.flat();
    const total = flat.reduce((n, r) => n + r.width, 0);
    const slack = L - total;
    let idx = 0;
    for (const g of gs) {
      g.forEach((room, gi) => {
        idx++;
        const isLast = idx === flat.length;
        const w = room.width + (isLast ? slack : 0);
        const open = new Set<Side>();
        if (gi > 0) open.add('w');
        if (gi < g.length - 1) open.add('e');
        const exterior = new Set<Side>([row === 'n' ? 'n' : 's']);
        if (x === 0) exterior.add('w');
        if (isLast) exterior.add('e');
        const rect: RoomRect = { room, x0: x, x1: x + w, z0, z1, row, doorSide: row === 'n' ? 's' : 'n', open, exterior, doorAlong: x + w / 2 };
        rects.push(rect);
        x += w;
      });
    }
  };
  buildRow(rowGroups[0] as PlanRoom[][], 'n', -corridorW / 2 - dN, -corridorW / 2);
  if (dS > 0) buildRow(rowGroups[1] as PlanRoom[][], 's', corridorW / 2, corridorW / 2 + dS);
  // the door of an open-plan group is on its first room; later rooms open onto it
  for (const r of rects) if (r.open.has('w')) r.doorAlong = Number.NaN;

  const totalDepth = dN + corridorW + dS;
  const ox = -L / 2;
  const oz = -(-dN - corridorW / 2 + totalDepth / 2); // centre the plan on z = 0
  const shiftX = (x: number) => round2(x + ox);
  const shiftZ = (z: number) => round2(z + oz);

  const name = (id: string, label?: string) => {
    const n = (counters.get(id) ?? 0) + 1;
    counters.set(id, n);
    return label ?? `${assetOf(id).label} ${n}`;
  };
  const emit = (assetId: string, x: number, z: number, yaw: number, group: string, o: { y?: number; scale?: number; dims?: readonly [number, number]; tags?: string[]; label?: string; color?: string; counted?: boolean } = {}) => {
    if (o.counted !== false) placed[assetId] = (placed[assetId] ?? 0) + 1;
    out.push({
      assetId,
      x: shiftX(x),
      z: shiftZ(z),
      y: o.y ?? 0,
      yaw: round2(yaw),
      scale: o.scale ?? 1,
      name: name(assetId, o.label),
      group,
      ...(o.dims ? { dims: o.dims } : {}),
      tags: o.tags ?? [],
      ...(o.color ? { color: o.color } : {}),
    });
  };

  // ---- shells --------------------------------------------------------------
  const along = (side: Side, r: RoomRect, a: number) => (side === 'n' || side === 's' ? a - r.x0 : a - r.z0);
  const wallLen = (side: Side, r: RoomRect) => (side === 'n' || side === 's' ? r.x1 - r.x0 : r.z1 - r.z0);
  for (const r of rects) {
    const w = r.x1 - r.x0;
    const d = r.z1 - r.z0;
    const walls = (['n', 's', 'e', 'w'] as Side[]).filter((s) => !r.open.has(s));
    const tags = [`room:${r.room.type}`, `floor:${FLOOR_FOR[r.room.type] ?? 'wood'}`, `walls:${walls.join('')}`];
    if (Number.isFinite(r.doorAlong)) tags.push(`open:${r.doorSide}:door:${round2(along(r.doorSide, r, r.doorAlong))}:${doorW}`);
    for (const side of r.exterior) {
      if (r.open.has(side)) continue;
      const len = wallLen(side, r);
      const n = len > 8 ? 3 : len > 4.8 ? 2 : 1;
      const ww = acc ? 2.2 : 1.7;
      for (let k = 0; k < n; k++) tags.push(`open:${side}:window:${round2(((k + 0.5) * len) / n)}:${Math.min(ww, len / n - 0.7)}`);
    }
    emit('room', r.x0 + w / 2, r.z0 + d / 2, 0, `room:${r.room.label}`, { dims: [round2(w), round2(d)], tags, label: r.room.label, counted: false });
  }
  // the corridor: floor, entrance door in its west end, a wide window in the east end
  emit('room', L / 2, 0, 0, 'room:Corridor', { dims: [round2(L), corridorW], tags: ['room:corridor', 'floor:tile', 'walls:we', `open:w:door:${round2(corridorW / 2)}:${doorW + 0.2}`, `open:e:window:${round2(corridorW / 2)}:1.3`], label: 'Corridor', counted: false });

  // ---- furniture -----------------------------------------------------------
  for (const r of rects) furnish(r);
  // exterior context: lawn and a few shrubs so the house sits in a garden
  const pad = 9;
  const padW = L + 2 * pad;
  const padD = totalDepth + 2 * pad;
  emit('lawn', L / 2, (-dN - corridorW / 2 + totalDepth / 2) - 0 + 0, 0, 'ground', { dims: [round2(padW), round2(padD)], label: 'Garden lawn', counted: false, y: -0.01 });
  for (let k = 0; k < 14; k++) {
    const side = k % 4;
    const t = rng.next();
    const x = side < 2 ? -pad + 1 + t * (L + 2 * pad - 2) : side === 2 ? -pad + 1.5 : L + pad - 1.5;
    const z = side === 0 ? -dN - corridorW / 2 - pad + 1.5 : side === 1 ? dS + corridorW / 2 + pad - 1.5 : -dN - corridorW / 2 + t * totalDepth;
    // no trees on the south side: that is where the opening camera looks from
    const id = k % 5 === 0 && side !== 1 ? 'tree-broadleaf' : k % 3 === 0 ? 'flowers' : 'shrub';
    emit(id, x, z, rng.range(0, Math.PI * 2), 'ground', { scale: jitter(rng, 0.2), counted: false });
  }

  const extent = Math.ceil(Math.max(L, totalDepth) / 2 + pad + 22);
  // Eye-level start: in the first living room (else the first room), facing the far end of the plan.
  const start = rects.find((q) => q.room.type === 'living') ?? (rects[0] as RoomRect);
  // Stand just inside the west wall of the room and look east along its length (through an open-plan seam when there is one).
  const walk = {
    x: shiftX(start.x0 + 0.9),
    z: shiftZ(start.z0 + (start.z1 - start.z0) / 2),
    lookX: shiftX(start.x1 + (start.open.has('e') ? 4 : -0.3)),
    lookZ: shiftZ(start.z0 + (start.z1 - start.z0) / 2),
  };
  return { items: out, extent, warnings, focus: [0, 0], walk, stats: { requested, placed } };

  // ======================================================================
  function furnish(r: RoomRect): void {
    const group = `room:${r.room.label}`;
    const T = WALL_T;
    const x0 = r.x0 + T;
    const x1 = r.x1 - T;
    const z0 = r.z0 + T;
    const z1 = r.z1 - T;
    const cx = (x0 + x1) / 2;
    const cz = (z0 + z1) / 2;
    const occ = new Occupancy();
    const doorX = Number.isFinite(r.doorAlong) ? r.doorAlong : cx;
    // keep the doorway and a landing in front of it clear (deeper when accessible)
    const landing = acc ? 1.7 : 1.2;
    if (r.doorSide === 's') occ.addRect(doorX - doorW / 2 - 0.35, doorX + doorW / 2 + 0.35, z1 - landing, z1);
    else occ.addRect(doorX - doorW / 2 - 0.35, doorX + doorW / 2 + 0.35, z0, z0 + landing);
    if (r.open.has('w') || r.open.has('e')) {
      // open-plan seam: leave a walkway
      const sx = r.open.has('w') ? x0 : x1;
      occ.addRect(sx - 0.7, sx + 0.7, z0, z1);
    }

    const items = new Map<string, number>();
    for (const it of r.room.items) {
      items.set(it.assetId, (items.get(it.assetId) ?? 0) + it.count);
      requested[it.assetId] = (requested[it.assetId] ?? 0) + it.count;
    }
    const take = (id: string): number => {
      const n = items.get(id) ?? 0;
      items.delete(id);
      return n;
    };

    const windowsOn = (s: Side) => r.exterior.has(s) && !r.open.has(s);
    const wallBlocked = (s: Side): [number, number][] => {
      const len = wallLen(s, r);
      const base = s === 'n' || s === 's' ? r.x0 : r.z0;
      const spans: [number, number][] = [];
      if (s === r.doorSide && Number.isFinite(r.doorAlong)) spans.push([r.doorAlong - doorW / 2 - 0.45, r.doorAlong + doorW / 2 + 0.45]);
      if (r.open.has(s)) spans.push([base, base + len]);
      return spans;
    };
    const windowSpans = (s: Side): [number, number][] => {
      if (!windowsOn(s)) return [];
      const len = wallLen(s, r);
      const base = s === 'n' || s === 's' ? r.x0 : r.z0;
      const n = len > 8 ? 3 : len > 4.8 ? 2 : 1;
      const ww = Math.min(acc ? 2.2 : 1.7, len / n - 0.7);
      return Array.from({ length: n }, (_, k) => [base + ((k + 0.5) * len) / n - ww / 2 - 0.1, base + ((k + 0.5) * len) / n + ww / 2 + 0.1] as [number, number]);
    };
    const used: Record<Side, [number, number][]> = { n: [], s: [], e: [], w: [] };

    const wallPos = (s: Side, depth: number): { z?: number; x?: number; yaw: number } => {
      if (s === 'n') return { z: z0 + depth / 2 + 0.02, yaw: yawFacing(0, 1) };
      if (s === 's') return { z: z1 - depth / 2 - 0.02, yaw: yawFacing(0, -1) };
      if (s === 'w') return { x: x0 + depth / 2 + 0.02, yaw: yawFacing(1, 0) };
      return { x: x1 - depth / 2 - 0.02, yaw: yawFacing(-1, 0) };
    };
    const lo = (s: Side) => (s === 'n' || s === 's' ? x0 : z0);
    const hi = (s: Side) => (s === 'n' || s === 's' ? x1 : z1);

    /** Finds the first free stretch of `width` metres along a wall; returns the centre coordinate. */
    const slotOn = (s: Side, width: number, tall: boolean, prefer: 'start' | 'end' | 'mid' = 'start'): number | null => {
      const blocked = [...wallBlocked(s), ...used[s], ...(tall ? windowSpans(s) : [])];
      const a = lo(s) + 0.15;
      const b = hi(s) - 0.15;
      const candidates: number[] = [];
      for (let c = a + width / 2; c <= b - width / 2 + 1e-6; c += 0.1) candidates.push(round2(c));
      if (prefer === 'end') candidates.reverse();
      if (prefer === 'mid') candidates.sort((p, q) => Math.abs(p - (a + b) / 2) - Math.abs(q - (a + b) / 2));
      for (const c of candidates) {
        const s0 = c - width / 2 - 0.05;
        const s1 = c + width / 2 + 0.05;
        if (blocked.every(([p, q]) => s1 <= p || s0 >= q)) return c;
      }
      return null;
    };
    const onWall = (id: string, sides: Side[], prefer: 'start' | 'end' | 'mid' = 'start', label?: string): boolean => {
      const asset = assetOf(id);
      const [fw, fd] = asset.footprint;
      const tall = asset.height > 1.1;
      for (const s of sides) {
        if (r.open.has(s)) continue;
        const c = slotOn(s, fw, tall, prefer);
        if (c === null) continue;
        const wp = wallPos(s, fd);
        const x = s === 'n' || s === 's' ? c : (wp.x as number);
        const z = s === 'n' || s === 's' ? (wp.z as number) : c;
        used[s].push([c - fw / 2, c + fw / 2]);
        occ.addCircle(x, z, Math.max(fw, fd) / 2 * 0.75);
        emit(id, x, z, wp.yaw, group, { scale: 1, ...(label ? { label } : {}) });
        return true;
      }
      return false;
    };
    const free = (x: number, z: number, rad: number) => x - rad >= x0 && x + rad <= x1 && z - rad >= z0 && z + rad <= z1 && occ.free(x, z, rad);
    const onFloor = (id: string, x: number, z: number, yaw: number, o: { y?: number; scale?: number } = {}): boolean => {
      const [fw, fd] = assetOf(id).footprint;
      const rad = Math.max(fw, fd) / 2;
      if (!free(x, z, rad * 0.7)) return false;
      occ.addCircle(x, z, rad * 0.8);
      emit(id, x, z, yaw, group, o);
      return true;
    };
    const wallOrder: Side[] = (() => {
      const sides: Side[] = ['n', 's', 'w', 'e'];
      const length = (s: Side) => wallLen(s, r);
      return sides.filter((s) => s !== r.doorSide).sort((p, q) => length(q) - length(p)).concat([r.doorSide]);
    })();
    const closedSides = (['w', 'e'] as Side[]).filter((s) => !r.open.has(s) && !r.exterior.has(s));
    const focusSides: Side[] = [...closedSides, ...wallOrder.filter((s) => !closedSides.includes(s))];

    const tableCenter = (offsetX = 0, offsetZ = 0): [number, number] => [cx + offsetX, cz + offsetZ];

    // ---- type-specific anchors -------------------------------------------
    const type = r.room.type;
    if (take('rug')) {
      const rw = Math.min(2.8, (x1 - x0) * 0.6);
      emit('rug', cx, cz, 0, group, { y: 0.01, dims: [round2(rw), round2(Math.min(2, (z1 - z0) * 0.6))], counted: true });
    }
    const mats = take('play-mat');
    for (let k = 0; k < mats; k++) {
      const mx = cx + (k % 2 === 0 ? -1 : 1) * (k === 0 ? 0 : (x1 - x0) * 0.22);
      const mz = cz + (k > 1 ? 1.6 : -0.4);
      if (onFloor('play-mat', mx, mz, 0, { y: 0.01 })) continue;
    }
    if (type === 'living' || type === 'waiting') {
      const tv = take('television');
      const focus = focusSides[0] as Side;
      let tvPlaced = false;
      if (tv > 0) {
        const cab = take('cabinet');
        tvPlaced = onWall('television', [focus, ...wallOrder], 'mid');
        if (cab > 0) onWall('cabinet', [focus, ...wallOrder], 'start');
      }
      const sofas = take('sofa');
      for (let k = 0; k < sofas; k++) {
        const horizontal = focus === 'w' || focus === 'e';
        const dist = Math.min(2.7, (horizontal ? x1 - x0 : z1 - z0) / 2 - 0.6);
        const fx = focus === 'w' ? x0 + dist + 0.4 : focus === 'e' ? x1 - dist - 0.4 : cx;
        const fz = focus === 'n' ? z0 + dist + 0.4 : focus === 's' ? z1 - dist - 0.4 : cz;
        const ox = horizontal ? 0 : (k % 2 === 0 ? 1 : -1) * Math.ceil(k / 2) * 2.2;
        const oz = horizontal ? (k % 2 === 0 ? 1 : -1) * Math.ceil(k / 2) * 2.2 : 0;
        // the sofa sits opposite the focus wall and faces it
        const away = focus === 'w' ? [1, 0] : focus === 'e' ? [-1, 0] : focus === 'n' ? [0, 1] : [0, -1];
        const sx = fx + (away[0] as number) * dist * 0.9 + ox;
        const sz = fz + (away[1] as number) * dist * 0.9 + oz;
        const yaw = yawFacing(-(away[0] as number), -(away[1] as number));
        if (!onFloor('sofa', sx, sz, yaw)) onWall('sofa', wallOrder, 'mid');
        void tvPlaced;
      }
      const ct = take('coffee-table');
      for (let k = 0; k < ct; k++) onFloor('coffee-table', cx + (k % 2) * 1.2, cz + Math.floor(k / 2) * 1.2, focus === 'n' || focus === 's' ? Math.PI / 2 : 0);
    }
    if (type === 'kitchen' || type === 'dining') {
      const counters = take('kitchen-counter');
      const fridge = take('refrigerator');
      const stove = take('stove');
      const cabinets = take('cabinet');
      // work wall: the longest wall without a door that is not open
      const workWalls = wallOrder.filter((s) => s !== r.doorSide && !r.open.has(s));
      const ws = workWalls.find((s) => !r.exterior.has(s)) ?? workWalls[0] ?? 'n';
      if (fridge) onWall('refrigerator', [ws, ...workWalls], 'start');
      for (let k = 0; k < counters; k++) onWall('kitchen-counter', [ws, ...workWalls], 'start');
      if (stove) onWall('stove', [ws, ...workWalls], 'start');
      for (let k = 0; k < cabinets; k++) onWall('cabinet', [...workWalls, r.doorSide], 'end');
      const islands = take('kitchen-island');
      const side = ws === 'n' || ws === 's';
      const gap = acc ? 1.5 : 1.15;
      for (let k = 0; k < islands; k++) {
        const dir = ws === 'n' ? 1 : ws === 's' ? -1 : 0;
        const dirx = ws === 'w' ? 1 : ws === 'e' ? -1 : 0;
        const ix = side ? cx : (ws === 'w' ? x0 : x1) + dirx * (0.65 + gap + 0.5);
        const iz = side ? (ws === 'n' ? z0 : z1) + dir * (0.65 + gap + 0.5) : cz;
        onFloor('kitchen-island', ix, iz, side ? 0 : Math.PI / 2);
      }
      const dt = take('dining-table');
      if (dt > 0) {
        const away = side ? 0 : 1;
        const tx = cx;
        const tz = side ? (ws === 'n' ? z1 - 1.9 : z0 + 1.9) : cz;
        const t = side ? [tx, tz] : [ws === 'w' ? x1 - 1.9 : x0 + 1.9, cz];
        void away;
        onFloor('dining-table', t[0] as number, t[1] as number, side ? 0 : Math.PI / 2);
      }
    }
    if (type === 'bedroom') {
      const beds = take('bed');
      for (let k = 0; k < beds; k++) {
        // headboard against the wall opposite the door, bed on the room's axis
        const head = wallOrder.find((s) => s !== r.doorSide && !windowsOn(s)) ?? wallOrder[0] ?? 'n';
        if (!onWall('bed', [head, ...wallOrder], 'mid')) onFloor('bed', cx, cz, 0);
      }
      const nightstands = take('side-table');
      const bedItem = out.filter((p) => p.assetId === 'bed' && p.group === group).pop();
      for (let k = 0; k < nightstands; k++) {
        if (bedItem) {
          const sgn = k % 2 === 0 ? -1 : 1;
          const bx = bedItem.x - shiftX(0);
          const bz = bedItem.z - shiftZ(0);
          const horizontal = Math.abs(Math.sin(bedItem.yaw)) > 0.5;
          const px = horizontal ? bx : bx + sgn * 0.85;
          const pz = horizontal ? bz + sgn * 0.85 : bz - 0.85 * Math.cos(bedItem.yaw);
          if (onFloor('side-table', px, pz, bedItem.yaw)) continue;
        }
        onWall('side-table', wallOrder, 'end');
      }
    }
    if (type === 'reception' || type === 'entry') {
      const counter = take('reception-counter');
      for (let k = 0; k < counter; k++) {
        const hz = r.doorSide === 's' ? z0 + 1.8 : z1 - 1.8;
        const hy = r.doorSide === 's' ? 0 : Math.PI;
        if (!onFloor('reception-counter', cx, hz, hy)) onWall('reception-counter', wallOrder, 'mid');
      }
      const desks = take('office-desk');
      for (let k = 0; k < desks; k++) {
        const hz = r.doorSide === 's' ? z0 + 0.7 : z1 - 0.7;
        if (!onFloor('office-desk', cx + 3.2 * (k % 2 === 0 ? 1 : -1) * 0.5, hz, r.doorSide === 's' ? 0 : Math.PI)) onWall('office-desk', wallOrder, 'end');
      }
    }
    if (type === 'exam') {
      const beds = take('exam-bed');
      for (let k = 0; k < beds; k++) onWall('exam-bed', wallOrder.filter((s) => s !== r.doorSide), 'mid');
      const desks = take('office-desk');
      for (let k = 0; k < desks; k++) {
        if (!onWall('office-desk', wallOrder, 'end')) onFloor('office-desk', cx, cz, 0);
        const d = out[out.length - 1];
        if (d) {
          
        }
      }
    }
    if (type === 'play') {
      const ds = take('child-desk');
      for (let k = 0; k < ds; k++) {
        const tx = cx + (k % 2 === 0 ? -1 : 1) * Math.min(1.6 + Math.floor(k / 2) * 1.8, (x1 - x0) / 2 - 0.9);
        const tz = cz + (k < 2 ? -0.9 : 1.2);
        onFloor('child-desk', tx, tz, 0);
      }
    }
    if (type === 'bathroom') {
      const fx = take('bathroom-fixtures');
      for (let k = 0; k < fx; k++) onWall('bathroom-fixtures', wallOrder.filter((s) => s !== r.doorSide), 'mid');
    }

    // ---- chairs around the table (dining / desk / child tables) ----------
    const chairId = items.has('dining-chair') ? 'dining-chair' : items.has('child-chair') ? 'child-chair' : null;
    if (chairId) {
      let n = take(chairId);
      const tables = out.filter((p) => p.group === group && ['dining-table', 'child-desk', 'office-desk'].includes(p.assetId)).map((p) => ({ x: p.x - ox, z: p.z - oz, id: p.assetId, yaw: p.yaw }));
      for (let k = 0; n > 0 && tables.length > 0 && k < 8; k++) {
        for (const t of tables) {
          if (n <= 0) break;
          const [fw, fd] = assetOf(t.id).footprint;
          const h = fd / 2 + 0.3;
          const hw = fw / 2 + 0.3;
          const local: [number, number][] =
            t.id === 'dining-table' ? [[-0.55, h], [0.55, h], [-0.55, -h], [0.55, -h], [hw, 0], [-hw, 0]] : t.id === 'office-desk' ? [[0, h]] : [[-0.2, h], [0.2, h], [-0.2, -h], [0.2, -h]];
          const slot = local[k];
          if (!slot) continue;
          const c = Math.cos(t.yaw);
          const s = Math.sin(t.yaw);
          const px = t.x + slot[0] * c + slot[1] * s;
          const pz = t.z - slot[0] * s + slot[1] * c;
          const dx = t.x - px;
          const dz = t.z - pz;
          const len = Math.hypot(dx, dz) || 1;
          if (onFloor(chairId, px, pz, yawFacing(dx / len, dz / len))) n--;
        }
      }
      if (n > 0) items.set(chairId, n);
    }

    // ---- ceiling lamps: a regular grid over the room -------------------------
    const lamps = take('ceiling-lamp');
    if (lamps > 0) {
      const cols = Math.ceil(Math.sqrt((lamps * (x1 - x0)) / (z1 - z0)));
      const rowsN = Math.ceil(lamps / cols);
      let k = 0;
      for (let a = 0; a < rowsN && k < lamps; a++) for (let b = 0; b < cols && k < lamps; b++, k++) {
        const lx = x0 + ((b + 0.5) * (x1 - x0)) / cols;
        const lz = z0 + ((a + 0.5) * (z1 - z0)) / rowsN;
        emit('ceiling-lamp', lx, lz, 0, group, { y: round2(WALL_H - assetOf('ceiling-lamp').height * 0.6), scale: 0.6 });
      }
    }

    // ---- everything else: by placement kind ----------------------------------
    for (const [id, count] of [...items]) {
      const asset = ASSET_BY_ID.get(id);
      if (!asset) continue;
      let left = count;
      for (let k = 0; k < count; k++) {
        let ok = false;
        if (asset.placement === 'wall') ok = onWall(id, wallOrder, k % 2 === 0 ? 'start' : 'end');
        if (!ok) {
          // free floor: try wall-near spots first for storage, anywhere otherwise
          for (let t = 0; t < 40 && !ok; t++) {
            const px = rng.range(x0 + 0.6, x1 - 0.6);
            const pz = rng.range(z0 + 0.6, z1 - 0.6);
            const clear = acc && asset.category !== 'toy' && asset.height > 0.3 ? Math.hypot(px - cx, pz - cz) > 1.0 : true;
            if (clear) ok = onFloor(id, px, pz, rng.range(0, Math.PI * 2), asset.category === 'toy' ? {} : {});
          }
        }
        if (ok) left--;
      }
      if (left > 0) warnings.push(`${r.room.label}: ${asset.label} ${count - left} of ${count} fitted.`);
    }
    void tableCenter;
  }
}

export type { PlanItem };
