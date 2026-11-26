/**
 * Read-only spatial queries over a built engine world (pure; works on any `World`, including a restored save).
 *
 * The engine writes its architecture into ordinary entities:
 *   - `arch.slab`  one per room: position = room centre, tag `wg-dims:w,d`, tag `rm:<type>`, name = room label
 *   - `arch.pwall` one per wall segment: position = centre, yaw, tags `o:<kind>:<at>:<width>:<height>:<sill>`, `ext:f|b|fb`
 *   - `arch.opening-marker` one per window and doorway: an invisible handle so a sentence like "plants near the windows" has
 *     something to point at
 * Everything here is derived from those entities, so editing needs no hidden state and works after save and restore.
 */
import type { Entity, EntityId, World } from '../core/types';
import { ASSET_BY_ARCHETYPE } from '../scenekit/catalog';

export interface RoomRect {
  readonly id: EntityId;
  readonly label: string;
  readonly type: string;
  readonly cx: number;
  readonly cz: number;
  readonly w: number;
  readonly d: number;
  readonly y: number;
  /** Interior bounds inside the wall faces. */
  readonly x0: number;
  readonly x1: number;
  readonly z0: number;
  readonly z1: number;
}

const WALL_T = 0.15;
export const isSlab = (e: Entity): boolean => e.components.visual?.archetype === 'arch.slab';
export const isWall = (e: Entity): boolean => e.components.visual?.archetype === 'arch.pwall';
export const isMarker = (e: Entity): boolean => e.components.visual?.archetype === 'arch.opening-marker';
/** Architecture the Director never edits and the model does not need to see. */
export const isArchitecture = (e: Entity): boolean => isSlab(e) || isWall(e);

function dimsOf(e: Entity): [number, number] | null {
  const tag = e.tags.find((t) => t.startsWith('wg-dims:'));
  if (!tag) return null;
  const [w, d] = tag.slice(8).split(',').map(Number);
  return Number.isFinite(w) && Number.isFinite(d) ? [w as number, d as number] : null;
}

export function roomsOf(world: World): RoomRect[] {
  const out: RoomRect[] = [];
  for (const id of world.order) {
    const e = world.entities[id];
    if (!e || !isSlab(e)) continue;
    const dims = dimsOf(e);
    if (!dims) continue;
    const [px, py, pz] = e.components.transform.position;
    const type = e.tags.find((t) => t.startsWith('rm:'))?.slice(3) ?? 'room';
    out.push({ id, label: e.name, type, cx: px, cz: pz, w: dims[0], d: dims[1], y: py, x0: px - dims[0] / 2 + WALL_T / 2, x1: px + dims[0] / 2 - WALL_T / 2, z0: pz - dims[1] / 2 + WALL_T / 2, z1: pz + dims[1] / 2 - WALL_T / 2 });
  }
  return out;
}

export const isEngineWorld = (world: World): boolean => world.order.some((id) => {
  const e = world.entities[id];
  return !!e && isSlab(e);
});

export function roomAt(rooms: readonly RoomRect[], x: number, z: number): RoomRect | null {
  let best: RoomRect | null = null;
  for (const r of rooms) {
    if (x >= r.cx - r.w / 2 && x <= r.cx + r.w / 2 && z >= r.cz - r.d / 2 && z <= r.cz + r.d / 2) {
      if (!best || r.w * r.d < best.w * best.d) best = r;
    }
  }
  return best;
}

export interface OpeningPoint {
  readonly kind: string;
  /** World position of the opening centre on the wall's centre line. */
  readonly x: number;
  readonly z: number;
  readonly width: number;
  /** Unit vector pointing from the wall into the room (the interior side). */
  readonly nx: number;
  readonly nz: number;
  readonly wallId: EntityId;
}

/** Every door, archway and window, with the side that faces a room. For a wall between two rooms both sides are returned. */
export function openingsOf(world: World): OpeningPoint[] {
  const out: OpeningPoint[] = [];
  for (const id of world.order) {
    const w = world.entities[id];
    if (!w || !isWall(w)) continue;
    const [px, , pz] = w.components.transform.position;
    const yaw = w.components.transform.rotation[1];
    const ax = Math.cos(yaw);
    const az = -Math.sin(yaw);
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    const ext = w.tags.find((t) => t.startsWith('ext:'))?.slice(4) ?? '';
    for (const t of w.tags) {
      const p = t.split(':');
      if (p[0] !== 'o' || p.length !== 6) continue;
      const at = Number(p[2]);
      const width = Number(p[3]);
      if (!Number.isFinite(at) || !Number.isFinite(width)) continue;
      const x = px + ax * at;
      const z = pz + az * at;
      const sides: number[] = ext === 'f' ? [-1] : ext === 'b' ? [1] : ext === 'fb' ? [] : [1, -1];
      for (const s of sides) out.push({ kind: p[1] as string, x, z, width, nx: fx * s, nz: fz * s, wallId: id });
    }
  }
  return out;
}

export interface Footprint {
  readonly id: EntityId;
  readonly x0: number;
  readonly z0: number;
  readonly x1: number;
  readonly z1: number;
  readonly y0: number;
  readonly y1: number;
}

/** Axis-aligned footprints of every furnishing, for collision-aware placement. */
export function footprintsOf(world: World): Footprint[] {
  const out: Footprint[] = [];
  for (const id of world.order) {
    const e = world.entities[id];
    if (!e || isArchitecture(e) || isMarker(e)) continue;
    const arch = e.components.visual?.archetype;
    const asset = arch ? ASSET_BY_ARCHETYPE.get(arch) : undefined;
    if (!asset || asset.category === 'surface' || asset.environments.every((env) => env !== 'interior')) continue;
    const [px, py, pz] = e.components.transform.position;
    const s = e.components.transform.scale[0];
    const yaw = e.components.transform.rotation[1];
    const w = asset.footprint[0] * s;
    const d = asset.footprint[1] * s;
    const c = Math.abs(Math.cos(yaw));
    const sn = Math.abs(Math.sin(yaw));
    const hx = (w * c + d * sn) / 2;
    const hz = (w * sn + d * c) / 2;
    out.push({ id, x0: px - hx, x1: px + hx, z0: pz - hz, z1: pz + hz, y0: py, y1: py + asset.height * s });
  }
  return out;
}
