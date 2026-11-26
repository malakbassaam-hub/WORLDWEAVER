/**
 * Collision-aware placement for edits of a built interior ("add six indoor plants near the windows").
 *
 * The Director's older placement rings were made for the Crystal Kingdom (2 to 44 m from the origin, no collision
 * test). In an engine world an added object must stand on free floor inside a room: away from walls, doors and
 * other furniture. This module finds such spots from the entities alone (see worldQuery.ts), so it works on a
 * restored save too. It never moves existing objects. When the requested number does not fit it says so, and the
 * whole edit is rejected (the Director's proposals are all-or-nothing).
 */
import type { Entity, Vec3, World } from '../core/types';
import type { Rng } from '../core/random';
import { ASSET_BY_ARCHETYPE } from '../scenekit/catalog';
import { footprintsOf, openingsOf, roomAt, roomsOf, type Footprint, type RoomRect } from './worldQuery';

export interface Spot {
  readonly position: Vec3;
  readonly yaw: number;
}
export type SpotResult = { readonly ok: true; readonly spots: readonly Spot[] } | { readonly ok: false; readonly reason: string };

const STEP = 0.25;
const WALL_GAP = 0.06;
type Box = readonly [number, number, number, number];
const overlaps = (a: Box, b: Box): boolean => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];

/** True for assets that can be placed by this solver (interior, floor-standing). */
export function isPlaceableInterior(archetype: string): boolean {
  const a = ASSET_BY_ARCHETYPE.get(archetype);
  return !!a && a.environments.includes('interior') && a.category !== 'surface' && a.placement !== 'ceiling';
}

function doorZones(world: World, room: RoomRect): Box[] {
  const zones: Box[] = [];
  for (const o of openingsOf(world)) {
    if (o.kind === 'window') continue;
    // only the side of the wall that faces this room
    const px = o.x + o.nx * 0.5;
    const pz = o.z + o.nz * 0.5;
    if (px < room.cx - room.w / 2 || px > room.cx + room.w / 2 || pz < room.cz - room.d / 2 || pz > room.cz + room.d / 2) continue;
    const half = o.width / 2 + 0.15;
    const depth = Math.max(0.9, o.width) + 0.15;
    const x0 = o.nx === 0 ? o.x - half : Math.min(o.x, o.x + o.nx * depth);
    const x1 = o.nx === 0 ? o.x + half : Math.max(o.x, o.x + o.nx * depth);
    const z0 = o.nz === 0 ? o.z - half : Math.min(o.z, o.z + o.nz * depth);
    const z1 = o.nz === 0 ? o.z + half : Math.max(o.z, o.z + o.nz * depth);
    zones.push([x0, z0, x1, z1]);
  }
  return zones;
}

export function findSpots(
  world: World,
  archetype: string,
  count: number,
  target: Entity | undefined,
  placement: string,
  rng: Rng,
  label: string,
): SpotResult {
  const asset = ASSET_BY_ARCHETYPE.get(archetype);
  if (!asset) return { ok: false, reason: `Unknown object "${archetype}".` };
  const rooms = roomsOf(world);
  if (rooms.length === 0) return { ok: false, reason: 'This world has no rooms to place objects in.' };
  const tx = target?.components.transform.position[0];
  const tz = target?.components.transform.position[2];
  let room: RoomRect | null = tx !== undefined && tz !== undefined ? roomAt(rooms, tx, tz) : null;
  if (!room) {
    if (target) return { ok: false, reason: `"${target.name}" is not inside a room, so there is nowhere indoors to put ${label} near it.` };
    room = [...rooms].sort((a, b) => b.w * b.d - a.w * a.d)[0] as RoomRect;
  }
  const [fw, fd] = asset.footprint;
  const r = Math.max(fw, fd) / 2;
  const y = room.y;
  const y1 = y + asset.height;
  const obstacles: Box[] = [];
  const all: Footprint[] = footprintsOf(world);
  for (const f of all) {
    if (f.y0 >= y1 - 0.05 || f.y1 <= y + 0.05) continue; // wall cabinets above, rugs below
    obstacles.push([f.x0, f.z0, f.x1, f.z1]);
  }
  const doors = doorZones(world, room);

  const candidates: { x: number; z: number; score: number }[] = [];
  for (let x = room.x0 + r + WALL_GAP; x <= room.x1 - r - WALL_GAP + 1e-6; x += STEP) {
    for (let z = room.z0 + r + WALL_GAP; z <= room.z1 - r - WALL_GAP + 1e-6; z += STEP) {
      const box: Box = [x - fw / 2, z - fd / 2, x + fw / 2, z + fd / 2];
      if (doors.some((d) => overlaps(box, d))) continue;
      let score: number;
      if (tx !== undefined && tz !== undefined) score = Math.hypot(x - tx, z - tz);
      else if (placement === 'center') score = Math.hypot(x - room.cx, z - room.cz);
      else score = -Math.min(x - room.x0, room.x1 - x, z - room.z0, room.z1 - z); // along the walls
      candidates.push({ x, z, score });
    }
  }
  candidates.sort((a, b) => a.score - b.score || a.x - b.x || a.z - b.z);
  const spots: Spot[] = [];
  const taken: Box[] = [...obstacles];
  const clearance = 0.04;
  for (const c of candidates) {
    if (spots.length >= count) break;
    const box: Box = [c.x - fw / 2 - clearance, c.z - fd / 2 - clearance, c.x + fw / 2 + clearance, c.z + fd / 2 + clearance];
    if (taken.some((t) => overlaps(box, t))) continue;
    // keep a little distance between objects of the same kind so they read as placed, not piled
    if (spots.some((s) => Math.hypot(s.position[0] - c.x, s.position[2] - c.z) < Math.max(fw, fd) + 0.3)) continue;
    taken.push(box);
    // face the middle of the room
    const yaw = Math.round(Math.atan2(room.cx - c.x, room.cz - c.z) * 100) / 100 + Math.round(rng.range(-0.15, 0.15) * 100) / 100;
    spots.push({ position: [Math.round(c.x * 100) / 100, y, Math.round(c.z * 100) / 100], yaw });
  }
  if (spots.length < count) {
    const where = target ? `near "${target.name}"` : `in ${room.label}`;
    return { ok: false, reason: `Only ${spots.length} of ${count} ${label} fit ${where} without blocking a door or overlapping furniture.` };
  }
  return { ok: true, spots };
}
