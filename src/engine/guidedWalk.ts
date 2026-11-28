/**
 * Guided Walk Experience: derives an automatic exploration route from a world's ACTUAL spatial
 * layout (rooms, openings, scene bounds) — never a hand-authored path for one specific world. The
 * route is a plain, serializable array of waypoints; playback is driven entirely through the
 * SceneRenderer's existing public walk primitives (`walkPlace`, `canWalk`/`enterWalk`/`exitWalk`),
 * so this module never touches `src/render/**` (Kilo's ownership) and introduces no second
 * rendering/camera system.
 *
 * Route generation, in order:
 *   1. `roomsOf(world)` — every room the engine actually built (see src/engine/worldQuery.ts).
 *      Works for ANY engine world: a generated home, museum, clinic or lab, not just HUMANOVA.
 *   2. Order rooms by door/archway adjacency, starting from whichever room contains the world's
 *      own walk-start point (or the first room in `world.order` if that is not inside any room —
 *      an isolated or unreachable room is still visited, just later, and is never silently
 *      dropped: see `unreachableRooms` below).
 *   3. Per room, 1-2 viewpoints: the room centre, and (for a larger room) a second point offset
 *      toward the room's longest open side, so a big room is not seen from one corner only.
 *   4. Each viewpoint's look target faces the room's centre (a natural viewing direction), with a
 *      slight bias toward the next room's doorway on the final viewpoint of a room, so the camera
 *      reads as "heading somewhere" rather than idly spinning in place.
 *
 * Collision-awareness: every candidate viewpoint is checked against `footprintsOf(world)` (the
 * same read-only furniture-footprint query `revalidateLive` already reuses) and nudged away from
 * any overlap; a viewpoint that cannot be placed without overlapping furniture falls back to the
 * room centre, which is itself re-checked and, if still blocked, that room is marked unreachable
 * rather than silently placing the camera inside a sofa.
 */
import type { World } from '../core/types';
import type { Footprint, RoomRect } from './worldQuery';
import { footprintsOf, openingsOf, roomsOf } from './worldQuery';

export interface GuidedWaypoint {
  readonly roomId: string;
  readonly roomLabel: string;
  readonly roomType: string;
  /** Eye position (x, z); y/eye-height is the renderer's concern (EYE_HEIGHT in walk.ts). */
  readonly x: number;
  readonly z: number;
  /** Look-at target (x, z), for a natural viewing direction. */
  readonly lookX: number;
  readonly lookZ: number;
  /** Seconds to linger at this waypoint before moving to the next. */
  readonly dwellSeconds: number;
}

export interface GuidedRoute {
  readonly waypoints: readonly GuidedWaypoint[];
  /** Rooms that exist in the world but could not be fitted into the route (no door path found from the start, or no collision-free viewpoint). Reported, never silently dropped. */
  readonly unreachableRooms: readonly string[];
}

const MIN_FURNITURE_CLEARANCE = 0.5;
const LARGE_ROOM_AREA = 18; // m^2: above this, a room gets a second viewpoint

function clearOfFurniture(x: number, z: number, footprints: readonly Footprint[]): boolean {
  for (const f of footprints) {
    if (f.y0 > 1.3) continue; // wall-mounted/ceiling items do not block a walking path
    if (x > f.x0 - MIN_FURNITURE_CLEARANCE && x < f.x1 + MIN_FURNITURE_CLEARANCE && z > f.z0 - MIN_FURNITURE_CLEARANCE && z < f.z1 + MIN_FURNITURE_CLEARANCE) return false;
  }
  return true;
}

/** Nudges (x, z) toward the room centre in small steps until it clears furniture, or gives up. */
function findClearPoint(x: number, z: number, room: RoomRect, footprints: readonly Footprint[]): { x: number; z: number } | null {
  if (clearOfFurniture(x, z, footprints)) return { x, z };
  const steps = 6;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const nx = x + (room.cx - x) * t;
    const nz = z + (room.cz - z) * t;
    if (clearOfFurniture(nx, nz, footprints)) return { x: nx, z: nz };
  }
  return clearOfFurniture(room.cx, room.cz, footprints) ? { x: room.cx, z: room.cz } : null;
}

/**
 * Doors/archways (not windows) connecting room A to room B, used to build the adjacency graph and
 * to order rooms so the tour visits one connected area at a time rather than teleporting around.
 *
 * `openingsOf` returns ONE entry per interior-facing side of a door (two entries for a door
 * between two rooms, sharing the same (x, z) on the wall centre line but opposite normals `nx`/
 * `nz`). Matching each entry by its normal-direction offset point (a few cm past the opening, in
 * the direction that side's normal actually points) rather than by the opening's own (x, z) is
 * what correctly tells the two sides apart: matching by (x, z) alone, when both rooms' bounding
 * boxes legitimately contain that same point (true for any door strictly between two rooms), can
 * resolve both sides to whichever room a plain array search happens to find first, collapsing a
 * real two-room edge into a self-loop that the adjacency graph then cannot traverse.
 */
function roomAdjacency(rooms: readonly RoomRect[], world: World): Map<string, Set<string>> {
  const adjacency = new Map<string, Set<string>>();
  for (const r of rooms) adjacency.set(String(r.id), new Set());
  const openings = openingsOf(world).filter((o) => o.kind === 'door' || o.kind === 'archway');
  const byLocation = new Map<string, string[]>();
  const probe = 0.25; // metres past the opening, into the room that side's normal faces
  for (const o of openings) {
    const px = o.x + o.nx * probe;
    const pz = o.z + o.nz * probe;
    const room = rooms.find((r) => px >= r.x0 - 0.05 && px <= r.x1 + 0.05 && pz >= r.z0 - 0.05 && pz <= r.z1 + 0.05);
    if (!room) continue;
    const key = `${o.x.toFixed(1)},${o.z.toFixed(1)}`;
    const list = byLocation.get(key) ?? [];
    list.push(String(room.id));
    byLocation.set(key, list);
  }
  for (const roomIds of byLocation.values()) {
    const unique = [...new Set(roomIds)];
    for (const a of unique) for (const b of unique) if (a !== b) adjacency.get(a)?.add(b);
  }
  return adjacency;
}

/** Breadth-first room order from `startId`, so the tour moves through connected spaces in a sensible sequence instead of an arbitrary list order. Rooms with no door path from the start are appended at the end (not dropped) and also reported in `unreachableRooms`. */
function orderRooms(rooms: readonly RoomRect[], adjacency: Map<string, Set<string>>, startId: string): { ordered: RoomRect[]; unreachable: string[] } {
  const byId = new Map(rooms.map((r) => [String(r.id), r]));
  const visited = new Set<string>();
  const ordered: RoomRect[] = [];
  const queue: string[] = byId.has(startId) ? [startId] : [];
  while (queue.length) {
    const id = queue.shift()!;
    if (visited.has(id)) continue;
    visited.add(id);
    const room = byId.get(id);
    if (room) ordered.push(room);
    for (const next of adjacency.get(id) ?? []) if (!visited.has(next)) queue.push(next);
  }
  const unreachable = rooms.filter((r) => !visited.has(String(r.id)));
  for (const r of unreachable) ordered.push(r); // still visited, just last, and still reported below
  return { ordered, unreachable: unreachable.map((r) => r.label) };
}

/**
 * Builds a guided route for `world`. `startX`/`startZ` should be the world's own entrance/walk
 * point (so the tour begins near where a visitor would actually enter), falling back to the first
 * room's centre if not given or not inside any room.
 */
export function buildGuidedRoute(world: World, startX?: number, startZ?: number): GuidedRoute {
  const rooms = roomsOf(world);
  if (rooms.length === 0) return { waypoints: [], unreachableRooms: [] };
  const footprints = footprintsOf(world);
  const adjacency = roomAdjacency(rooms, world);

  const startRoom =
    startX !== undefined && startZ !== undefined
      ? (rooms.find((r) => startX >= r.x0 && startX <= r.x1 && startZ >= r.z0 && startZ <= r.z1) ?? rooms[0]!)
      : rooms[0]!;
  const { ordered, unreachable } = orderRooms(rooms, adjacency, String(startRoom.id));

  const waypoints: GuidedWaypoint[] = [];
  const stillUnreachable: string[] = [];
  ordered.forEach((room, i) => {
    const area = room.w * room.d;
    const candidates: { x: number; z: number }[] = [{ x: room.cx, z: room.cz }];
    if (area > LARGE_ROOM_AREA) {
      // A second viewpoint offset toward the room's longer open side, so a large room reads as
      // more than one static frame — still derived from the room's own measured dimensions, not
      // a fixed offset that would misplace it in a smaller or differently-shaped room.
      const towardX = room.w >= room.d ? room.cx + (room.w / 2 - 1.2) * 0.6 : room.cx;
      const towardZ = room.w >= room.d ? room.cz : room.cz + (room.d / 2 - 1.2) * 0.6;
      candidates.push({ x: towardX, z: towardZ });
    }
    const placed: { x: number; z: number }[] = [];
    for (const c of candidates) {
      const clear = findClearPoint(c.x, c.z, room, footprints);
      if (clear) placed.push(clear);
    }
    if (placed.length === 0) {
      stillUnreachable.push(room.label);
      return;
    }
    const next = ordered[i + 1];
    placed.forEach((p, pi) => {
      // Last viewpoint in the room looks toward the next room's door, if there is one; every
      // other viewpoint looks toward the room's own centre (a natural, settled viewing angle,
      // not pointed at a wall).
      const isLast = pi === placed.length - 1;
      const lookTarget = isLast && next ? { x: next.cx, z: next.cz } : { x: room.cx, z: room.cz };
      waypoints.push({
        roomId: String(room.id),
        roomLabel: room.label,
        roomType: room.type,
        x: p.x,
        z: p.z,
        lookX: lookTarget.x,
        lookZ: lookTarget.z,
        dwellSeconds: placed.length > 1 && !isLast ? 3.5 : 5,
      });
    });
  });

  return { waypoints, unreachableRooms: [...new Set([...unreachable, ...stillUnreachable])] };
}
