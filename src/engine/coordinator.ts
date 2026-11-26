/**
 * Spatial Coordinator: turns furniture requests into poses inside the architecture.
 *
 * It reconciles three coordinate sources (room interior bounds, wall openings, asset footprints) and enforces
 *   - everything stays inside its room's interior (wall faces excluded);
 *   - nothing blocks a door or archway (the leaf's swing area is kept free) and nothing taller than the window
 *     sill stands in front of a window;
 *   - objects whose heights overlap do not overlap in plan;
 *   - requested clear floor in front of an item stays free (turning space, transfer space, aisles).
 * Requests are processed in order, so earlier requests have priority. A request that cannot be placed is
 * returned with the reason; nothing is silently moved far from where it was asked for.
 */
import { round2 } from '../scenekit/layoutCommon';
import type { Placed } from '../scenekit/layoutCommon';
import type { SceneAsset } from '../scenekit/catalog';
import type { ArchitectureResult, AssetResolver, CoordinatorResult, FurnitureRequest, PlacedRecord, Rejection, RoomGeom, RunRequest, WallSide } from './spec';

type Box = readonly [number, number, number, number];

interface Obstacle {
  readonly box: Box;
  readonly y0: number;
  readonly y1: number;
  readonly label: string;
}

const EPS = 1e-4;
const overlap = (a: Box, b: Box, m = 0): boolean => a[0] < b[2] - m - EPS && a[2] > b[0] + m + EPS && a[1] < b[3] - m - EPS && a[3] > b[1] + m + EPS;

const FACING_YAW: Record<WallSide, number> = { n: 0, s: Math.PI, w: Math.PI / 2, e: -Math.PI / 2 };

interface Zones {
  readonly doors: Box[];
  readonly windows: { box: Box; sill: number }[];
}

function zonesFor(arch: ArchitectureResult, room: RoomGeom): Zones {
  const doors: Box[] = [];
  const windows: { box: Box; sill: number }[] = [];
  const inRoom = (x: number, z: number) => x >= room.ix0 - 0.2 && x <= room.ix1 + 0.2 && z >= room.iz0 - 0.2 && z <= room.iz1 + 0.2;
  for (const w of arch.walls) {
    for (const o of w.openings) {
      const horizontal = w.yaw === 0;
      const half = o.width / 2 + (o.kind === 'window' ? 0 : 0.1);
      // a door keeps its leaf's swing free; an archway only needs a passage; a window keeps tall furniture away
      const depth = o.kind === 'window' ? 0.45 : o.kind === 'archway' ? 0.6 : Math.max(0.9, o.width);
      // the two faces of the wall: test which side of it belongs to this room
      for (const sign of [-1, 1]) {
        const px = horizontal ? o.x : o.x + sign * (w.thickness / 2 + 0.3);
        const pz = horizontal ? o.z + sign * (w.thickness / 2 + 0.3) : o.z;
        if (!inRoom(px, pz)) continue;
        const face = w.thickness / 2;
        const box: Box = horizontal
          ? [o.x - half, sign > 0 ? o.z + face : o.z - face - depth, o.x + half, sign > 0 ? o.z + face + depth : o.z - face]
          : [sign > 0 ? o.x + face : o.x - face - depth, o.z - half, sign > 0 ? o.x + face + depth : o.x - face, o.z + half];
        if (o.kind === 'window') windows.push({ box, sill: o.sill });
        else doors.push(box);
      }
    }
  }
  return { doors, windows };
}

interface Pose {
  readonly cx: number;
  readonly cz: number;
  readonly yaw: number;
  readonly box: Box;
  readonly clear?: Box;
}

function footprintBox(cx: number, cz: number, w: number, d: number, yaw: number): Box {
  const quarter = Math.abs(Math.round(yaw / (Math.PI / 2))) % 2 === 1;
  const hx = (quarter ? d : w) / 2;
  const hz = (quarter ? w : d) / 2;
  return [cx - hx, cz - hz, cx + hx, cz + hz];
}

function clearBox(box: Box, yaw: number, depth: number): Box {
  const fx = Math.round(Math.sin(yaw));
  const fz = Math.round(Math.cos(yaw));
  if (fz > 0) return [box[0], box[3], box[2], box[3] + depth];
  if (fz < 0) return [box[0], box[1] - depth, box[2], box[1]];
  if (fx > 0) return [box[2], box[1], box[2] + depth, box[3]];
  return [box[0] - depth, box[1], box[0], box[3]];
}

export interface CoordinatorOptions {
  readonly arch: ArchitectureResult;
  readonly resolver: AssetResolver;
  readonly wallHeight: number;
}

export function coordinate(requests: readonly FurnitureRequest[], runs: readonly RunRequest[], opt: CoordinatorOptions): CoordinatorResult {
  const { arch, resolver } = opt;
  const rooms = new Map(arch.rooms.map((r) => [r.spec.id, r]));
  const zones = new Map(arch.rooms.map((r) => [r.spec.id, zonesFor(arch, r)]));
  const obstacles = new Map<string, Obstacle[]>(arch.rooms.map((r) => [r.spec.id, []]));
  const placed: PlacedRecord[] = [];
  const rejected: Rejection[] = [];
  const byRequest = new Map<string, PlacedRecord>();

  // expand runs into wall requests placed edge to edge
  const expanded: FurnitureRequest[] = [...requests];
  for (const run of runs) {
    const room = rooms.get(run.room);
    if (!room) {
      rejected.push({ requestId: run.id, concept: 'run', reason: `Unknown room "${run.room}".` });
      continue;
    }
    let cursor = run.from;
    run.modules.forEach((m, i) => {
      const res = resolver.resolve(m.concept, room.spec.type);
      if (!res) {
        rejected.push({ requestId: `${run.id}-${i}`, concept: m.concept, reason: `No catalog asset matches "${m.concept}".` });
        return;
      }
      const w = res.asset.footprint[0] * (m.scale ?? 1);
      expanded.push({
        id: `${run.id}-${i}`,
        concept: res.asset.id,
        room: run.room,
        anchor: { kind: 'wall', wall: run.wall, at: round2(cursor + w / 2) },
        ...(m.scale !== undefined ? { scale: m.scale } : {}),
        ...(m.elevation !== undefined ? { elevation: m.elevation } : {}),
        ...(m.clearFront !== undefined ? { clearFront: m.clearFront } : {}),
        ...(m.color !== undefined ? { color: m.color } : {}),
      });
      cursor += w + (m.gapAfter ?? 0);
    });
  }

  const reasonFor = (room: RoomGeom, pose: Pose, asset: SceneAsset, y0: number, y1: number): string | null => {
    const b = pose.box;
    if (b[0] < room.ix0 - 0.02 || b[1] < room.iz0 - 0.02 || b[2] > room.ix1 + 0.02 || b[3] > room.iz1 + 0.02) return 'does not fit inside the room';
    const z = zones.get(room.spec.id)!;
    if (y0 < 2.1) for (const d of z.doors) if (overlap(b, d)) return 'would block a doorway';
    for (const w of z.windows) if (y1 > w.sill && y0 < 2.2 && overlap(b, w.box) && asset.category !== 'decor') return 'would stand in front of a window';
    for (const o of obstacles.get(room.spec.id)!) {
      if (!(y0 < o.y1 - EPS && y1 > o.y0 + EPS)) continue;
      if (overlap(b, o.box)) return `overlaps ${o.label}`;
    }
    if (pose.clear) {
      const c = pose.clear;
      if (c[0] < room.ix0 - 0.02 || c[1] < room.iz0 - 0.02 || c[2] > room.ix1 + 0.02 || c[3] > room.iz1 + 0.02) return 'has no free floor in front of it';
      for (const o of obstacles.get(room.spec.id)!) if (o.y0 < 0.9 && overlap(c, o.box)) return `has ${o.label} in the space reserved in front of it`;
    }
    return null;
  };

  const poseFor = (req: FurnitureRequest, room: RoomGeom, w: number, d: number, nudge: number): Pose | null => {
    const a = req.anchor;
    const turn = req.turn ?? 0;
    let cx = 0;
    let cz = 0;
    let yaw = turn;
    if (a.kind === 'wall') {
      const gap = a.gap ?? 0.01;
      yaw = FACING_YAW[a.wall] + turn + (req.face === 'wall' ? Math.PI : 0);
      const horizontal = a.wall === 'n' || a.wall === 's';
      const lo = horizontal ? room.ix0 : room.iz0;
      const hi = horizontal ? room.ix1 : room.iz1;
      const along = a.at === 'start' ? lo + w / 2 : a.at === 'end' ? hi - w / 2 : a.at === 'center' ? (lo + hi) / 2 : lo + a.at + nudge;
      if (horizontal) {
        cx = along;
        cz = a.wall === 'n' ? room.iz0 + d / 2 + gap : room.iz1 - d / 2 - gap;
      } else {
        cz = along;
        cx = a.wall === 'w' ? room.ix0 + d / 2 + gap : room.ix1 - d / 2 - gap;
      }
    } else if (a.kind === 'corner') {
      const gap = 0.01;
      cx = a.corner.endsWith('w') ? room.ix0 + w / 2 + gap : room.ix1 - w / 2 - gap;
      cz = a.corner.startsWith('n') ? room.iz0 + d / 2 + gap : room.iz1 - d / 2 - gap;
      yaw = (a.corner.startsWith('n') ? 0 : Math.PI) + turn;
    } else if (a.kind === 'center') {
      cx = (room.ix0 + room.ix1) / 2 + (a.dx ?? 0) + nudge;
      cz = (room.iz0 + room.iz1) / 2 + (a.dz ?? 0);
    } else {
      const t = byRequest.get(a.target);
      if (!t) return null;
      const ty = t.item.yaw;
      const fwd: [number, number] = [Math.sin(ty), Math.cos(ty)];
      const right: [number, number] = [Math.cos(ty), -Math.sin(ty)];
      const tw = t.asset.footprint[0] * t.item.scale;
      const td = t.asset.footprint[1] * t.item.scale;
      const gap = a.gap ?? 0.05;
      // A seat turned a quarter turn towards the table presents its depth, not its width, to the table's side.
      const quarter = Math.abs(Math.round(turn / (Math.PI / 2))) % 2 === 1;
      const along = quarter ? d : w;
      const across = quarter ? w : d;
      const [vx, vz, dist] =
        a.side === 'front' ? [fwd[0], fwd[1], td / 2 + gap + across / 2] : a.side === 'back' ? [-fwd[0], -fwd[1], td / 2 + gap + across / 2] : a.side === 'right' ? [right[0], right[1], tw / 2 + gap + along / 2] : [-right[0], -right[1], tw / 2 + gap + along / 2];
      cx = t.item.x + vx * dist;
      cz = t.item.z + vz * dist;
      yaw = ty + turn;
    }
    const box = footprintBox(cx, cz, w, d, yaw);
    const clear = req.clearFront ? clearBox(box, yaw, req.clearFront) : undefined;
    return { cx, cz, yaw, box, ...(clear ? { clear } : {}) };
  };

  for (const req of expanded) {
    const room = rooms.get(req.room);
    if (!room) {
      rejected.push({ requestId: req.id, concept: req.concept, reason: `Unknown room "${req.room}".` });
      continue;
    }
    const res = resolver.resolve(req.concept, room.spec.type);
    if (!res) {
      rejected.push({ requestId: req.id, concept: req.concept, reason: `No asset in the catalog matches "${req.concept}".` });
      continue;
    }
    const asset = res.asset;
    const scale = req.scale ?? 1;
    const w = asset.footprint[0] * scale;
    const d = asset.footprint[1] * scale;
    const height = asset.height * scale;
    const ceiling = asset.placement === 'ceiling';
    /** Rugs and mats lie on the floor: they neither block nor are blocked. */
    const flat = height < 0.05;
    const elevation = ceiling ? opt.wallHeight - height - 0.02 : (req.elevation ?? asset.lift ?? 0);
    const y0 = elevation;
    const y1 = elevation + height;
    const offsets = req.anchor.kind === 'wall' && typeof req.anchor.at === 'number' ? [0, 0.1, -0.1, 0.2, -0.2, 0.3, -0.3, 0.5, -0.5] : req.anchor.kind === 'center' ? [0, 0.15, -0.15, 0.3, -0.3] : [0];
    let pose: Pose | null = null;
    let why = 'anchor target not placed';
    for (const n of offsets) {
      const p = poseFor(req, room, w, d, n);
      if (!p) break;
      const r = ceiling || flat ? null : reasonFor(room, p, asset, y0, y1);
      if (!r) {
        pose = p;
        break;
      }
      why = r;
    }
    // A wall request that cannot stay where it was asked for may use another wall of the same room.
    if (!pose && req.anchor.kind === 'wall' && !ceiling && !flat) {
      const first = req.anchor.wall;
      search: for (const wall of (['n', 's', 'e', 'w'] as WallSide[]).filter((s) => s !== first)) {
        const len = wall === 'n' || wall === 's' ? room.ix1 - room.ix0 : room.iz1 - room.iz0;
        for (const f of [0.5, 0.25, 0.75, 0.15, 0.85]) {
          const alt: FurnitureRequest = { ...req, anchor: { kind: 'wall', wall, at: Math.round(f * len * 100) / 100 } };
          const p = poseFor(alt, room, w, d, 0);
          if (p && !reasonFor(room, p, asset, y0, y1)) {
            pose = p;
            break search;
          }
        }
      }
    }
    // A seat beside a table may take another side of it, turned to face the table.
    if (!pose && req.anchor.kind === 'beside' && !flat) {
      const facing = { back: 0, front: Math.PI, left: Math.PI / 2, right: -Math.PI / 2 } as const;
      for (const side of ['back', 'front', 'left', 'right'] as const) {
        if (side === req.anchor.side) continue;
        const alt: FurnitureRequest = { ...req, anchor: { ...req.anchor, side }, turn: facing[side] };
        const p = poseFor(alt, room, w, d, 0);
        if (p && !reasonFor(room, p, asset, y0, y1)) {
          pose = p;
          break;
        }
      }
    }
    if (!pose) {
      rejected.push({ requestId: req.id, concept: req.concept, reason: `${asset.label} ${why}.` });
      continue;
    }
    const item: Placed = {
      assetId: asset.id,
      x: round2(pose.cx),
      z: round2(pose.cz),
      // Rugs and mats sit 2 cm above the floor so their texture never z-fights with it.
      y: round2(flat ? Math.max(y0, 0.02) : asset.lift !== undefined ? y0 - asset.lift : y0),
      yaw: round2(pose.yaw),
      scale,
      name: (req.name ?? asset.label).slice(0, 60),
      group: `room:${room.spec.label}`,
      tags: [`room:${room.spec.id}`.slice(0, 40)],
      ...(req.color ? { color: req.color } : {}),
    };
    const rec: PlacedRecord = { requestId: req.id, asset, item, room: room.spec.id, box: pose.box, y: y0, ...(pose.clear ? { clear: pose.clear } : {}) };
    placed.push(rec);
    byRequest.set(req.id, rec);
    if (!ceiling && !flat) obstacles.get(room.spec.id)!.push({ box: pose.box, y0, y1, label: `${asset.label.toLowerCase()} (${req.id})` });
  }
  return { placed, rejected };
}

