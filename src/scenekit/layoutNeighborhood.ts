/**
 * Deterministic exterior layout: a street grid of blocks. Buildings stand on
 * plots facing the street; trees, lamps, hydrants and parked cars follow the
 * curb; public gardens fill whole blocks; spare blocks become pocket parks, so
 * no part of the built area is left as empty terrain.
 *
 * Same plan + same seed => identical layout. All distances are metres.
 */
import { createRng, type Rng } from '../core/random';
import { ASSET_BY_ID } from './catalog';
import type { PlanGarden, PlanItem, ScenePlan } from './plan';
import { assetOf, BRICK_COLORS, FACADE_COLORS, jitter, Occupancy, round2, shuffled, spread, yawFacing, type Placed, type SceneLayout } from './layoutCommon';

export const ROAD = 8;
export const SIDEWALK = 2.6;
export const BLOCK_W = 58;
export const BLOCK_D = 46;
const FRONT = 5.5;
const GAP = 3;
const MARGIN = 26;
export const PITCH_X = BLOCK_W + 2 * SIDEWALK + ROAD;
export const PITCH_Z = BLOCK_D + 2 * SIDEWALK + ROAD;
const MAX_ITEMS = 340;

interface Cell {
  readonly i: number;
  readonly j: number;
  readonly cx: number;
  readonly cz: number;
}

export function layoutNeighborhood(plan: ScenePlan, seed: number): SceneLayout {
  const rng = createRng(seed ^ 0x9e3779b9);
  const out: Placed[] = [];
  const warnings: string[] = [];
  const counters = new Map<string, number>();
  const requested: Record<string, number> = {};
  const placed: Record<string, number> = {};
  const occ = new Occupancy();

  const add = (assetId: string, x: number, z: number, yaw: number, group: string, o: { scale?: number; y?: number; dims?: readonly [number, number]; color?: string; tags?: string[]; name?: string; count?: boolean } = {}): void => {
    // Guard: a non-finite position/rotation would create an entity the renderer
    // cannot place (NaN). Skip it and say so instead of emitting a broken object.
    if (!Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(yaw) || (o.y !== undefined && !Number.isFinite(o.y))) {
      warnings.push(`${assetOf(assetId).label}: skipped a non-finite position.`);
      return;
    }
    const asset = assetOf(assetId);
    const n = (counters.get(assetId) ?? 0) + 1;
    counters.set(assetId, n);
    if (o.count !== false) placed[assetId] = (placed[assetId] ?? 0) + 1;
    out.push({
      assetId,
      x: round2(x),
      z: round2(z),
      y: o.y ?? 0,
      yaw: round2(yaw),
      scale: o.scale ?? 1,
      name: o.name ?? `${asset.label} ${n}`,
      group,
      ...(o.dims ? { dims: o.dims } : {}),
      tags: o.tags ?? [],
      ...(o.color ? { color: o.color } : {}),
    });
  };

  // ---- buildings -> rows -> blocks ------------------------------------
  const wanted: string[] = [];
  const queues = plan.buildings.map((b) => ({ id: b.assetId, left: b.count }));
  for (const q of queues) requested[q.id] = (requested[q.id] ?? 0) + q.left;
  while (queues.some((q) => q.left > 0) && wanted.length < 28) {
    for (const q of queues) if (q.left > 0 && wanted.length < 28) {
      wanted.push(q.id);
      q.left -= 1;
    }
  }
  const order = shuffled(wanted, rng);
  const rows: { id: string; w: number; d: number }[][] = [];
  let cur: { id: string; w: number; d: number }[] = [];
  let used = 0;
  for (const id of order) {
    const [w, d] = assetOf(id).footprint;
    const need = w + (cur.length ? GAP : 0);
    if (cur.length && used + need > BLOCK_W - 6) {
      rows.push(cur);
      cur = [];
      used = 0;
    }
    cur.push({ id, w, d });
    used += w + (cur.length > 1 ? GAP : 0);
  }
  if (cur.length) rows.push(cur);
  // Every block has a north and a south row. With an odd number of rows, split the fullest one
  // so no block is left with a single row and an empty lawn behind it.
  while (rows.length % 2 === 1) {
    let k = 0;
    rows.forEach((r, i) => {
      if (r.length > (rows[k] as unknown[]).length) k = i;
    });
    const row = rows[k] as typeof cur;
    if (row.length < 2) break;
    const half = Math.ceil(row.length / 2);
    rows.splice(k, 1, row.slice(0, half), row.slice(half));
  }

  const gardens = plan.gardens;
  const buildingBlocks = Math.ceil(rows.length / 2);
  const needed = Math.max(1, buildingBlocks + gardens.length);
  let best = { nx: needed, nz: 1, score: Infinity };
  for (let nz = 1; nz <= 4; nz++) {
    const nx = Math.ceil(needed / nz);
    const score = nx * nz * 10 + Math.abs(nx * PITCH_X - nz * PITCH_Z) / 12;
    if (score < best.score) best = { nx, nz, score };
  }
  const { nx, nz } = best;
  const cells: Cell[] = [];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) cells.push({ i, j, cx: round2((i - (nx - 1) / 2) * PITCH_X), cz: round2((j - (nz - 1) / 2) * PITCH_Z) });
  const byCentre = [...cells].sort((a, b) => Math.hypot(a.cx, a.cz) - Math.hypot(b.cx, b.cz) || a.i - b.i || a.j - b.j);
  const gardenCells = byCentre.slice(0, gardens.length);
  const buildCells = byCentre.slice(gardens.length, gardens.length + buildingBlocks);
  const pocketCells = byCentre.slice(gardens.length + buildingBlocks);

  // ---- ground surfaces ---------------------------------------------------
  const halfX = (nx * PITCH_X) / 2;
  const halfZ = (nz * PITCH_Z) / 2;
  for (let j = 0; j <= nz; j++) add('road', 0, round2(j * PITCH_Z - halfZ), 0, 'street', { dims: [nx * PITCH_X + ROAD, ROAD], name: `Street ${j + 1}`, count: false });
  for (let i = 0; i <= nx; i++) {
    for (let j = 0; j < nz; j++) add('road', round2(i * PITCH_X - halfX), round2((j - (nz - 1) / 2) * PITCH_Z), Math.PI / 2, 'street', { dims: [PITCH_Z - ROAD, ROAD], name: `Cross street ${i + 1}.${j + 1}`, count: false });
  }
  for (const c of cells) {
    add('lawn', c.cx, c.cz, 0, 'ground', { dims: [BLOCK_W, BLOCK_D], name: 'Block lawn', count: false });
    add('sidewalk', c.cx, c.cz - (BLOCK_D / 2 + SIDEWALK / 2), 0, 'ground', { dims: [BLOCK_W + 2 * SIDEWALK, SIDEWALK], name: 'Pavement', count: false });
    add('sidewalk', c.cx, c.cz + (BLOCK_D / 2 + SIDEWALK / 2), 0, 'ground', { dims: [BLOCK_W + 2 * SIDEWALK, SIDEWALK], name: 'Pavement', count: false });
    add('sidewalk', c.cx - (BLOCK_W / 2 + SIDEWALK / 2), c.cz, 0, 'ground', { dims: [SIDEWALK, BLOCK_D], name: 'Pavement', count: false });
    add('sidewalk', c.cx + (BLOCK_W / 2 + SIDEWALK / 2), c.cz, 0, 'ground', { dims: [SIDEWALK, BLOCK_D], name: 'Pavement', count: false });
  }
  const outerX = halfX + ROAD / 2;
  const outerZ = halfZ + ROAD / 2;
  const fullW = 2 * outerX + 2 * MARGIN;
  add('lawn', 0, -(outerZ + MARGIN / 2), 0, 'margin', { dims: [fullW, MARGIN], name: 'Verge lawn', count: false });
  add('lawn', 0, outerZ + MARGIN / 2, 0, 'margin', { dims: [fullW, MARGIN], name: 'Verge lawn', count: false });
  add('lawn', -(outerX + MARGIN / 2), 0, 0, 'margin', { dims: [MARGIN, 2 * outerZ], name: 'Verge lawn', count: false });
  add('lawn', outerX + MARGIN / 2, 0, 0, 'margin', { dims: [MARGIN, 2 * outerZ], name: 'Verge lawn', count: false });

  // ---- buildings -------------------------------------------------------
  const yardSpots: { x: number; z: number; r: number; s: number }[] = [];
  let colorIndex = Math.floor(rng.next() * FACADE_COLORS.length);
  buildCells.forEach((cell, k) => {
    for (const side of [0, 1] as const) {
      const row = rows[k * 2 + side];
      if (!row) continue;
      const total = row.reduce((n, b) => n + b.w, 0) + GAP * (row.length - 1);
      let x = cell.cx - total / 2;
      const s = side === 0 ? -1 : 1; // front direction in z (north row faces -z)
      for (const b of row) {
        const bx = x + b.w / 2;
        const bz = cell.cz + s * (BLOCK_D / 2 - FRONT - b.d / 2) * 1;
        const front = bz + s * (b.d / 2);
        const yaw = yawFacing(0, s);
        const brick = b.id === 'townhouse' || b.id === 'apartment-block';
        colorIndex += 1 + Math.floor(rng.next() * 3);
        const color = brick ? BRICK_COLORS[colorIndex % BRICK_COLORS.length] : FACADE_COLORS[colorIndex % FACADE_COLORS.length];
        add(b.id, bx, bz, yaw, 'plot', { color: color as string });
        occ.addRect(bx - b.w / 2 - 0.4, bx + b.w / 2 + 0.4, bz - b.d / 2 - 0.4, bz + b.d / 2 + 0.4);
        // front walk from the door to the pavement
        add('plaza', bx, front + s * (FRONT / 2 + 0.3), 0, 'plot', { dims: [1.7, FRONT + 0.6], name: 'Front path', count: false });
        occ.addRect(bx - 1.1, bx + 1.1, Math.min(front, front + s * (FRONT + 0.6)), Math.max(front, front + s * (FRONT + 0.6)));
        for (const dx of [-0.38, 0.38]) yardSpots.push({ x: bx + dx * b.w, z: front + s * 1.4, r: 1, s });
        yardSpots.push({ x: bx - 0.18 * b.w, z: front + s * 1.0, r: 0.7, s });
        yardSpots.push({ x: bx + 0.18 * b.w, z: front + s * 1.0, r: 0.7, s });
        yardSpots.push({ x: bx - b.w / 2 - 1.6, z: bz + s * 1.5, r: 1.2, s });
        yardSpots.push({ x: bx + b.w / 2 + 1.6, z: bz - s * 1.5, r: 1.2, s });
        yardSpots.push({ x: bx - 0.25 * b.w, z: bz - s * (b.d / 2 + 2.2), r: 1.4, s });
        yardSpots.push({ x: bx + 0.25 * b.w, z: bz - s * (b.d / 2 + 2.2), r: 1.4, s });
        x += b.w + GAP;
      }
    }
  });

  // ---- street furniture along the curb ---------------------------------
  const curb: { x: number; z: number; face: [number, number] }[] = [];
  const lampSpots: { x: number; z: number; face: [number, number] }[] = [];
  const cornerSpots: { x: number; z: number; face: [number, number] }[] = [];
  for (const c of cells) {
    const nEdge = c.cz - BLOCK_D / 2 - SIDEWALK + 0.9;
    const sEdge = c.cz + BLOCK_D / 2 + SIDEWALK - 0.9;
    const wEdge = c.cx - BLOCK_W / 2 - SIDEWALK + 0.9;
    const eEdge = c.cx + BLOCK_W / 2 + SIDEWALK - 0.9;
    for (let x = c.cx - BLOCK_W / 2 + 5; x <= c.cx + BLOCK_W / 2 - 4; x += 10) {
      curb.push({ x, z: nEdge, face: [0, -1] }, { x, z: sEdge, face: [0, 1] });
      lampSpots.push({ x: x + 5, z: c.cz - BLOCK_D / 2 - SIDEWALK + 0.55, face: [0, -1] }, { x: x + 5, z: c.cz + BLOCK_D / 2 + SIDEWALK - 0.55, face: [0, 1] });
    }
    for (let z = c.cz - BLOCK_D / 2 + 6; z <= c.cz + BLOCK_D / 2 - 5; z += 10) {
      curb.push({ x: wEdge, z, face: [-1, 0] }, { x: eEdge, z, face: [1, 0] });
      lampSpots.push({ x: c.cx - BLOCK_W / 2 - SIDEWALK + 0.55, z: z + 5, face: [-1, 0] }, { x: c.cx + BLOCK_W / 2 + SIDEWALK - 0.55, z: z + 5, face: [1, 0] });
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) cornerSpots.push({ x: c.cx + sx * (BLOCK_W / 2 + SIDEWALK - 0.7), z: c.cz + sz * (BLOCK_D / 2 + SIDEWALK - 2.0), face: [sx, 0] });
  }
  const parked: { x: number; z: number; yaw: number }[] = [];
  for (const c of cells) {
    for (let x = c.cx - BLOCK_W / 2 + 7; x <= c.cx + BLOCK_W / 2 - 7; x += 7.4) {
      parked.push({ x, z: c.cz - BLOCK_D / 2 - SIDEWALK - 2.7, yaw: yawFacing(1, 0) }, { x, z: c.cz + BLOCK_D / 2 + SIDEWALK + 2.7, yaw: yawFacing(-1, 0) });
    }
    for (let z = c.cz - BLOCK_D / 2 + 7; z <= c.cz + BLOCK_D / 2 - 7; z += 7.4) {
      parked.push({ x: c.cx - BLOCK_W / 2 - SIDEWALK - 2.7, z, yaw: yawFacing(0, -1) }, { x: c.cx + BLOCK_W / 2 + SIDEWALK + 2.7, z, yaw: yawFacing(0, 1) });
    }
  }

  // Remaining plan items: where each goes depends on the asset's placement kind.
  const yardItems: PlanItem[] = [];
  for (const item of plan.streetItems) {
    const asset = ASSET_BY_ID.get(item.assetId);
    if (!asset) continue;
    requested[item.assetId] = (requested[item.assetId] ?? 0) + item.count;
    if (asset.placement === 'street-tree') {
      const free = curb.filter((s) => occ.free(s.x, s.z, 2.4));
      let n = 0;
      for (const s of spread(free, item.count)) {
        add(item.assetId, s.x + rng.range(-0.8, 0.8), s.z, rng.range(0, Math.PI * 2), 'street', { scale: jitter(rng, 0.15) });
        occ.addCircle(s.x, s.z, 2.4);
        n++;
      }
      if (n < item.count) yardItems.push({ assetId: item.assetId, count: item.count - n });
    } else if (asset.placement === 'street-furniture') {
      const pool = asset.id === 'street-lamp' ? lampSpots : [...cornerSpots, ...lampSpots.filter((_, i) => i % 3 === 0)];
      const free = pool.filter((s) => occ.free(s.x, s.z, asset.footprint[0] / 2 + 0.3));
      for (const s of spread(free, item.count)) {
        add(item.assetId, s.x, s.z, yawFacing(s.face[0], s.face[1]), 'street');
        occ.addCircle(s.x, s.z, asset.footprint[0] / 2 + 0.3);
      }
    } else if (asset.placement === 'curb-parked') {
      const free = parked.filter((s) => occ.free(s.x, s.z, 2.4));
      for (const s of spread(free, item.count)) {
        add(item.assetId, s.x + rng.range(-0.4, 0.4), s.z, s.yaw, 'street');
        occ.addCircle(s.x, s.z, 2.6);
      }
    } else yardItems.push(item);
  }
  // yard planting spreads over all building plots, round robin by spot
  const spots = shuffled(yardSpots, rng);
  let cursor = 0;
  for (const item of yardItems) {
    const asset = assetOf(item.assetId);
    if (cursor === 0 && !(item.assetId in requested)) requested[item.assetId] = item.count;
    let left = item.count;
    let tries = 0;
    while (left > 0 && tries < spots.length * 2 + 10) {
      tries++;
      const base = spots[cursor % Math.max(spots.length, 1)];
      cursor++;
      if (!base) break;
      const r = Math.max(base.r, asset.footprint[0] / 2);
      const x = base.x + rng.range(-0.7, 0.7);
      const z = base.z + rng.range(-0.7, 0.7);
      if (!occ.free(x, z, r * 0.8)) continue;
      add(item.assetId, x, z, rng.range(0, Math.PI * 2), 'yard', { scale: jitter(rng, 0.2) });
      occ.addCircle(x, z, r * 0.8);
      left--;
    }
    if (left > 0) warnings.push(`${asset.label}: only ${item.count - left} of ${item.count} fitted around the buildings.`);
  }

  // ---- gardens and pocket parks ----------------------------------------
  gardenCells.forEach((cell, k) => fillGarden(cell, gardens[k] as PlanGarden, `garden:${(gardens[k] as PlanGarden).name}`, rng, occ, add, requested, warnings));
  const pocketItems: PlanItem[] = [
    { assetId: 'tree-broadleaf', count: 10 },
    { assetId: 'shrub', count: 8 },
    { assetId: 'flowers', count: 10 },
    { assetId: 'bench', count: 2 },
  ];
  pocketCells.forEach((cell, k) => fillGarden(cell, { name: `Pocket park ${k + 1}`, items: pocketItems }, 'pocket-park', rng, occ, add, null, warnings));

  // ---- margin planting (context, not counted against the plan) ----------
  const bandInner = Math.max(outerX, outerZ);
  const trees = ['tree-broadleaf'];
  let tries = 0;
  let planted = 0;
  const ringTarget = Math.round(10 + (nx + nz) * 8);
  while (planted < ringTarget && tries < ringTarget * 30) {
    tries++;
    const a = rng.range(0, Math.PI * 2);
    const rx = outerX + 7 + rng.next() * (MARGIN - 10);
    const rz = outerZ + 7 + rng.next() * (MARGIN - 10);
    const x = Math.cos(a) * rx * 1.0;
    const z = Math.sin(a) * rz * 1.0;
    // keep to the verge band: outside the road ring on at least one axis
    if (Math.abs(x) < outerX + 6 && Math.abs(z) < outerZ + 6) continue;
    if (!occ.free(x, z, 3)) continue;
    add(rng.pick(trees), x, z, rng.range(0, Math.PI * 2), 'margin', { scale: jitter(rng, 0.25), count: false });
    occ.addCircle(x, z, 3);
    planted++;
  }
  void bandInner;

  for (const [id, n] of Object.entries(requested)) if ((placed[id] ?? 0) < n && !warnings.some((w) => w.startsWith(assetOf(id).label))) warnings.push(`${assetOf(id).label}: placed ${placed[id] ?? 0} of ${n} requested.`);
  if (out.length > MAX_ITEMS) warnings.push(`The scene has ${out.length} objects; some editing tools may feel slow.`);
  const extent = Math.ceil(Math.max(outerX, outerZ) + MARGIN);
  // Eye-level start: on the first street, just inside the west end, looking east along it.
  const walk = { x: round2(-halfX + 14), z: round2(-halfZ + 2.2), lookX: round2(halfX), lookZ: round2(-halfZ + 2.2) };
  return { items: out, extent, warnings, focus: [0, 0], walk, stats: { requested, placed } };
}

type AddFn = (assetId: string, x: number, z: number, yaw: number, group: string, o?: { scale?: number; y?: number; dims?: readonly [number, number]; color?: string; tags?: string[]; name?: string; count?: boolean }) => void;

/** Fills one block as a public garden: crossing paths, seating beside them, planting between. */
function fillGarden(cell: Cell, garden: PlanGarden, group: string, rng: Rng, occ: Occupancy, add: AddFn, requested: Record<string, number> | null, warnings: string[]): void {
  const counted = requested !== null;
  const { cx, cz } = cell;
  const PATH_W = 3;
  add('plaza', cx, cz, 0, group, { dims: [BLOCK_W - 6, PATH_W], name: `${garden.name} path`, count: false });
  add('plaza', cx, cz, 0, group, { dims: [PATH_W, BLOCK_D - 6], name: `${garden.name} path`, count: false });
  add('plaza', cx, cz, 0, group, { dims: [9, 9], name: `${garden.name} plaza`, count: false });
  occ.addRect(cx - (BLOCK_W - 6) / 2, cx + (BLOCK_W - 6) / 2, cz - PATH_W / 2 - 0.3, cz + PATH_W / 2 + 0.3);
  occ.addRect(cx - PATH_W / 2 - 0.3, cx + PATH_W / 2 + 0.3, cz - (BLOCK_D - 6) / 2, cz + (BLOCK_D - 6) / 2);
  occ.addRect(cx - 4.8, cx + 4.8, cz - 4.8, cz + 4.8);

  // seating slots beside the paths, facing the path
  const slots: { x: number; z: number; yaw: number }[] = [];
  for (let d = 8; d <= BLOCK_W / 2 - 6; d += 7) for (const sx of [-1, 1]) {
    slots.push({ x: cx + sx * d, z: cz - (PATH_W / 2 + 0.7), yaw: yawFacing(0, 1) }, { x: cx + sx * (d + 3.5), z: cz + (PATH_W / 2 + 0.7), yaw: yawFacing(0, -1) });
  }
  for (let d = 8; d <= BLOCK_D / 2 - 5; d += 7) for (const sz of [-1, 1]) {
    slots.push({ x: cx + (PATH_W / 2 + 0.7), z: cz + sz * d, yaw: yawFacing(-1, 0) }, { x: cx - (PATH_W / 2 + 0.7), z: cz + sz * (d + 3.5), yaw: yawFacing(1, 0) });
  }
  const seatSlots = shuffled(slots, rng);

  const place = (id: string, x: number, z: number, yaw: number, scale = 1): void => {
    add(id, x, z, yaw, group, { scale, count: counted });
  };
  const inBlock = (x: number, z: number, r: number) => Math.abs(x - cx) < BLOCK_W / 2 - r - 1 && Math.abs(z - cz) < BLOCK_D / 2 - r - 1;
  const scatter = (id: string, r: number, scale: [number, number]): boolean => {
    for (let t = 0; t < 60; t++) {
      const x = cx + rng.range(-BLOCK_W / 2, BLOCK_W / 2);
      const z = cz + rng.range(-BLOCK_D / 2, BLOCK_D / 2);
      if (!inBlock(x, z, r) || !occ.free(x, z, r)) continue;
      place(id, x, z, rng.range(0, Math.PI * 2), rng.range(scale[0], scale[1]));
      occ.addCircle(x, z, r);
      return true;
    }
    return false;
  };

  const ordered = [...garden.items].sort((a, b) => weight(a.assetId) - weight(b.assetId));
  for (const item of ordered) {
    const asset = assetOf(item.assetId);
    if (counted) requested[item.assetId] = (requested[item.assetId] ?? 0) + item.count;
    let left = item.count;
    if (asset.placement === 'garden-feature') {
      while (left > 0) {
        place(item.assetId, cx, cz, 0);
        left--;
        break; // one focal feature per garden, at the crossing
      }
      if (item.count > 1 && counted) warnings.push(`${asset.label}: a garden holds one; ${item.count - 1} not placed.`);
      continue;
    }
    const seating = ['bench', 'street-seating', 'cafe-set', 'street-lamp', 'trash-can'].includes(asset.id) || asset.id === 'planter-box';
    if (seating) {
      while (left > 0 && seatSlots.length > 0) {
        const s = seatSlots.shift() as { x: number; z: number; yaw: number };
        if (!occ.free(s.x, s.z, asset.footprint[0] / 2 + 0.2)) continue;
        place(item.assetId, s.x, s.z, s.yaw);
        occ.addCircle(s.x, s.z, asset.footprint[0] / 2 + 0.2);
        left--;
      }
    } else if (asset.id === 'flowers' || asset.id === 'fern' || asset.id === 'grass-tuft') {
      // beds: a few clusters of 4-6 around a centre
      while (left > 0) {
        const bx = cx + rng.range(-BLOCK_W / 2 + 6, BLOCK_W / 2 - 6);
        const bz = cz + rng.range(-BLOCK_D / 2 + 6, BLOCK_D / 2 - 6);
        if (!occ.free(bx, bz, 1.8)) {
          if (rng.next() < 0.03) break;
          continue;
        }
        const n = Math.min(left, rng.int(4, 6));
        for (let q = 0; q < n; q++) {
          const a = rng.range(0, Math.PI * 2);
          const d = rng.range(0, 1.5);
          place(item.assetId, bx + Math.cos(a) * d, bz + Math.sin(a) * d, rng.range(0, Math.PI * 2), rng.range(0.8, 1.3));
        }
        occ.addCircle(bx, bz, 1.8);
        left -= n;
      }
    } else {
      const r = Math.max(asset.footprint[0] / 2, 0.8) * (asset.category === 'vegetation' ? 0.9 : 1);
      while (left > 0 && scatter(item.assetId, r, asset.category === 'vegetation' ? [0.85, 1.2] : [1, 1])) left--;
    }
    if (left > 0 && counted) warnings.push(`${asset.label} in ${garden.name}: only ${item.count - left} of ${item.count} fitted.`);
  }
}

const weight = (id: string): number => {
  const p = assetOf(id).placement;
  return p === 'garden-feature' ? 0 : ['bench', 'street-seating', 'cafe-set', 'planter-box', 'street-lamp', 'trash-can'].includes(id) ? 1 : p === 'garden' && assetOf(id).category !== 'vegetation' ? 2 : assetOf(id).id.startsWith('tree') ? 3 : 4;
};
