/**
 * Architecture providers.
 *
 *   primary   `pascalProvider`: wall centre lines derived from the room rectangles, then Pascal Editor's
 *             wall mitering and footprint code (vendored, MIT, src/vendor/pascal-wall) resolves the corners
 *             and T-junctions. Openings are placed on the resulting wall segments.
 *   fallback  `boxProvider`: the same wall segments, ends extended by half a thickness (a plain butt joint).
 *
 * Failure condition for the primary: it throws, or any wall comes back with a non-finite or zero-length
 * footprint. The orchestrator then runs the fallback and records that it did.
 */
import { calculateLevelMiters, getWallPlanFootprint } from '../vendor/pascal-wall/wall-footprint.js';
import type { ArchitectureProvider, ArchitectureResult, ArchitectureSpec, RoomGeom, RoomSpec, WallGeom, WallOpening } from './spec';

const r3 = (n: number) => Math.round(n * 1000) / 1000;

interface Segment {
  readonly id: string;
  readonly horizontal: boolean;
  /** The fixed coordinate (z for horizontal walls, x for vertical ones). */
  readonly c: number;
  readonly a: number;
  readonly b: number;
}

interface Line {
  readonly horizontal: boolean;
  readonly c: number;
  readonly spans: [number, number][];
}

/** Unique wall segments from room rectangles: shared edges become one wall, T-junctions split walls. */
export function deriveSegments(rooms: readonly RoomSpec[]): Segment[] {
  const edges: { horizontal: boolean; c: number; a: number; b: number }[] = [];
  for (const r of rooms) {
    edges.push({ horizontal: true, c: r3(r.z0), a: r3(r.x0), b: r3(r.x1) }, { horizontal: true, c: r3(r.z1), a: r3(r.x0), b: r3(r.x1) });
    edges.push({ horizontal: false, c: r3(r.x0), a: r3(r.z0), b: r3(r.z1) }, { horizontal: false, c: r3(r.x1), a: r3(r.z0), b: r3(r.z1) });
  }
  const lines = new Map<string, Line>();
  for (const e of edges) {
    const key = `${e.horizontal ? 'h' : 'v'}${e.c}`;
    const line = lines.get(key) ?? { horizontal: e.horizontal, c: e.c, spans: [] };
    line.spans.push([Math.min(e.a, e.b), Math.max(e.a, e.b)]);
    lines.set(key, line);
  }
  const out: Segment[] = [];
  let n = 0;
  for (const line of [...lines.values()].sort((p, q) => Number(q.horizontal) - Number(p.horizontal) || p.c - q.c)) {
    const spans = line.spans.sort((p, q) => p[0] - q[0]);
    const merged: [number, number][] = [];
    for (const s of spans) {
      const last = merged[merged.length - 1];
      if (last && s[0] <= last[1] + 1e-6) last[1] = Math.max(last[1], s[1]);
      else merged.push([s[0], s[1]]);
    }
    for (const [lo, hi] of merged) {
      const cuts = new Set<number>([lo, hi]);
      // perpendicular edges that touch this line inside the span split it
      for (const e of edges) {
        if (e.horizontal === line.horizontal) continue;
        const touches = line.c >= Math.min(e.a, e.b) - 1e-6 && line.c <= Math.max(e.a, e.b) + 1e-6;
        if (touches && e.c > lo + 1e-6 && e.c < hi - 1e-6) cuts.add(e.c);
      }
      const pts = [...cuts].sort((p, q) => p - q);
      for (let i = 0; i + 1 < pts.length; i++) {
        out.push({ id: `${line.horizontal ? 'wz' : 'wx'}${String(n++).padStart(2, '0')}`, horizontal: line.horizontal, c: line.c, a: pts[i]!, b: pts[i + 1]! });
      }
    }
  }
  return out;
}

const inside = (r: RoomSpec, x: number, z: number) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1;

function roomGeoms(spec: ArchitectureSpec): RoomGeom[] {
  const h = spec.wallThickness / 2;
  return spec.rooms.map((r) => ({ spec: r, ix0: r3(r.x0 + h), iz0: r3(r.z0 + h), ix1: r3(r.x1 - h), iz1: r3(r.z1 - h) }));
}

type Extent = (seg: Segment, thickness: number) => [number, number] | null;

function assemble(provider: string, spec: ArchitectureSpec, extent: Extent): ArchitectureResult {
  const segs = deriveSegments(spec.rooms);
  const t = spec.wallThickness;
  const warnings: string[] = [];
  const walls: WallGeom[] = [];
  const openingsLeft = [...spec.openings];
  for (const seg of segs) {
    const ext = extent(seg, t);
    if (!ext || !Number.isFinite(ext[0]) || !Number.isFinite(ext[1]) || ext[1] - ext[0] < 0.05) throw new Error(`${provider}: degenerate wall ${seg.id}`);
    const length = r3(ext[1] - ext[0]);
    const mid = (ext[0] + ext[1]) / 2;
    const cx = seg.horizontal ? mid : seg.c;
    const cz = seg.horizontal ? seg.c : mid;
    const yaw = seg.horizontal ? 0 : -Math.PI / 2;
    // local +z (the wall's front) in world coordinates
    const nx = Math.sin(yaw);
    const nz = Math.cos(yaw);
    const probe = 0.3;
    const frontRoom = spec.rooms.find((r) => inside(r, cx + nx * probe, cz + nz * probe));
    const backRoom = spec.rooms.find((r) => inside(r, cx - nx * probe, cz - nz * probe));
    const front = frontRoom !== undefined;
    const back = backRoom !== undefined;
    const exterior = !front && !back ? 'both' : !front ? 'front' : !back ? 'back' : 'none';
    // An exterior wall takes its colour and glazing from the one room it borders; an interior
    // partition between two rooms with different wall colours keeps the building default (no
    // single room owns it) so a repainted room never bleeds colour into its neighbour's wall.
    const ownerRoom = exterior !== 'none' ? (frontRoom ?? backRoom) : front && back && frontRoom === backRoom ? frontRoom : undefined;
    const roomColor = ownerRoom?.wallColor;
    const glass = exterior !== 'none' && ownerRoom?.glassWalls === true;
    const openings: WallOpening[] = [];
    for (let i = openingsLeft.length - 1; i >= 0; i--) {
      const o = openingsLeft[i]!;
      const along = seg.horizontal ? o.x : o.z;
      const across = seg.horizontal ? o.z : o.x;
      if (Math.abs(across - seg.c) > t) continue;
      const lo = along - o.width / 2;
      const hi = along + o.width / 2;
      if (lo < seg.a + 0.08 || hi > seg.b - 0.08) continue;
      const height = o.height ?? (o.kind === 'window' ? 1.3 : o.kind === 'door' ? 2.1 : 2.2);
      const sill = o.sill ?? (o.kind === 'window' ? 0.9 : 0);
      if (sill + height > spec.wallHeight - 0.1) {
        warnings.push(`Opening at (${o.x}, ${o.z}) is taller than the wall and was skipped.`);
        openingsLeft.splice(i, 1);
        continue;
      }
      openings.push({ kind: o.kind, at: r3(along - mid), width: o.width, height, sill, x: o.x, z: o.z });
      openingsLeft.splice(i, 1);
    }
    openings.sort((p, q) => p.at - q.at);
    for (let i = 1; i < openings.length; i++) {
      const p = openings[i - 1]!;
      const q = openings[i]!;
      if (q.at - q.width / 2 < p.at + p.width / 2 + 0.1) throw new Error(`${provider}: openings overlap on ${seg.id}`);
    }
    const a: [number, number] = seg.horizontal ? [seg.a, seg.c] : [seg.c, seg.a];
    const b: [number, number] = seg.horizontal ? [seg.b, seg.c] : [seg.c, seg.b];
    walls.push({ id: seg.id, cx: r3(cx), cz: r3(cz), yaw, length, thickness: t, height: spec.wallHeight, exterior, openings, a, b, ...(roomColor ? { roomColor } : {}), ...(glass ? { glass: true } : {}) });
  }
  for (const o of openingsLeft) warnings.push(`No wall segment holds the ${o.kind} at (${o.x}, ${o.z}); it was not built.`);
  const xs = spec.rooms.flatMap((r) => [r.x0, r.x1]);
  const zs = spec.rooms.flatMap((r) => [r.z0, r.z1]);
  return { provider, walls, rooms: roomGeoms(spec), warnings, bounds: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)] };
}

export const pascalProvider: ArchitectureProvider = {
  id: 'pascal-wall-miter',
  build(spec) {
    const segs = deriveSegments(spec.rooms);
    const nodes = segs.map((s) => ({
      id: s.id,
      type: 'wall',
      start: (s.horizontal ? [s.a, s.c] : [s.c, s.a]) as [number, number],
      end: (s.horizontal ? [s.b, s.c] : [s.c, s.b]) as [number, number],
      thickness: spec.wallThickness,
      height: spec.wallHeight,
      children: [],
    }));
    const miters = calculateLevelMiters(nodes as never);
    const extents = new Map<string, [number, number]>();
    for (const node of nodes) {
      const seg = segs.find((s) => s.id === node.id)!;
      const poly = getWallPlanFootprint(node as never, miters);
      if (poly.length < 3) throw new Error(`pascal: no footprint for ${node.id}`);
      const vals = poly.map((p: { x: number; y: number }) => (seg.horizontal ? p.x : p.y));
      extents.set(node.id, [Math.min(...vals), Math.max(...vals)]);
    }
    return assemble(this.id, spec, (seg) => extents.get(seg.id) ?? null);
  },
};

export const boxProvider: ArchitectureProvider = {
  id: 'box-butt-joint',
  build(spec) {
    return assemble(this.id, spec, (seg, t) => [seg.a - t / 2, seg.b + t / 2]);
  },
};
