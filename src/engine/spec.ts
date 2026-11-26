/**
 * WORLDWEAVER engine contracts: one world specification, one interface per specialist.
 *
 * The same specification is produced two ways and consumed by the same code:
 *   - developer side: HUMANOVA worlds are written as precise specs (src/engine/worlds/*),
 *     no model call needed;
 *   - user side: a Gemini plan is turned into the same spec (src/engine/fromPlan.ts).
 *
 * Specialists (each has a primary and a lightweight fallback, see architecture.ts):
 *   Architecture Provider  spec.architecture -> walls, slabs, openings, room bounds, anchors
 *   Asset Resolver         concept -> catalog asset (the one list the renderer can draw)
 *   Spatial Coordinator    furniture requests + anchors -> poses; clearances and collisions
 *   Environment Provider   exterior ground, paths, planting, views
 *   Quality Validator      geometry, reachability and accessibility checks
 *
 * Pure TypeScript: no three.js, no DOM, no network (src/core layering rules apply).
 */
import type { RoomType, SceneAsset } from '../scenekit/catalog';
import type { Placed } from '../scenekit/layoutCommon';

export type FloorKind = 'oak' | 'tile' | 'concrete' | 'softmat' | 'polished' | 'stone' | 'carpet';
export type WallSide = 'n' | 's' | 'e' | 'w';

/** Axis-aligned rectangular room; x grows east, z grows south, metres. */
export interface RoomSpec {
  readonly id: string;
  readonly type: RoomType;
  readonly label: string;
  readonly x0: number;
  readonly z0: number;
  readonly x1: number;
  readonly z1: number;
  readonly floor: FloorKind;
  /** `#rrggbb` paint colour for this room's walls; absent = the building's interior colour. */
  readonly wallColor?: string;
  /** Exterior walls of this room are floor-to-ceiling glass instead of plastered with punched windows. */
  readonly glassWalls?: boolean;
}

/** An opening is addressed by a point on the wall's centre line, so specs stay readable. */
export interface OpeningSpec {
  readonly kind: 'door' | 'window' | 'archway';
  readonly x: number;
  readonly z: number;
  readonly width: number;
  readonly height?: number;
  /** Height of the bottom edge above the floor (windows). */
  readonly sill?: number;
}

export interface ArchitectureSpec {
  readonly wallHeight: number;
  readonly wallThickness: number;
  readonly rooms: readonly RoomSpec[];
  readonly openings: readonly OpeningSpec[];
  readonly interiorColor: string;
  readonly exteriorColor: string;
}

export type Anchor =
  /** Against a room wall, `at` metres along it from its north or west end (or a keyword), item centre. */
  | { readonly kind: 'wall'; readonly wall: WallSide; readonly at: number | 'start' | 'center' | 'end'; readonly gap?: number }
  | { readonly kind: 'corner'; readonly corner: 'nw' | 'ne' | 'sw' | 'se' }
  /** Offset from the room centre. */
  | { readonly kind: 'center'; readonly dx?: number; readonly dz?: number }
  /** Directly relative to another request already placed: `side` of it, `gap` metres apart. */
  | { readonly kind: 'beside'; readonly target: string; readonly side: 'front' | 'back' | 'left' | 'right'; readonly gap?: number }
  /**
   * Anywhere inside a named rectangular sub-region of the room (an open-plan slice, a functional
   * zone). The coordinator runs real candidate search within `[x0,z0,x1,z1]` (room-local metres,
   * relative to the room's own x0/z0) instead of one hand-picked point, so the final position is
   * whichever free candidate best satisfies the room's actual doors, windows and other furniture.
   * `prefer` nudges the search without constraining it: 'wall' tries positions against the zone's
   * own edges first (so a sofa still reads as backed into a corner), 'center' tries the zone's
   * middle first.
   */
  | { readonly kind: 'zone'; readonly x0: number; readonly z0: number; readonly x1: number; readonly z1: number; readonly prefer?: 'wall' | 'center'; readonly faceInward?: boolean };

export interface FurnitureRequest {
  readonly id: string;
  /** A catalog asset id, or free words the Asset Resolver maps to one. */
  readonly concept: string;
  readonly room: string;
  readonly anchor: Anchor;
  /** Height above the floor (wall cabinets, grab bars), metres. */
  readonly elevation?: number;
  /** Uniform scale relative to the catalog size; default 1. */
  readonly scale?: number;
  /** Extra yaw in radians on top of "facing into the room". */
  readonly turn?: number;
  readonly face?: 'room' | 'wall';
  /** Free floor wanted in front of the item (metres): kept clear of other items. */
  readonly clearFront?: number;
  readonly color?: string;
  readonly name?: string;
  /** Required items that cannot be placed make the validator fail the build. */
  readonly essential?: boolean;
}

/** A sequence of modules along one wall, placed edge to edge (kitchen runs, bathroom fixtures). */
export interface RunRequest {
  readonly id: string;
  readonly room: string;
  readonly wall: WallSide;
  /** Metres from the wall's north or west interior end to the first module's edge. */
  readonly from: number;
  readonly modules: readonly { readonly concept: string; readonly scale?: number; readonly elevation?: number; readonly gapAfter?: number; readonly clearFront?: number; readonly color?: string }[];
}

export interface EnvironmentSpec {
  readonly lawnHalf: number;
  readonly treeCount: number;
  readonly shrubCount: number;
  /** World x, z where a paved path should start (usually in front of the entrance door). */
  readonly entrance?: { readonly x: number; readonly z: number; readonly facing: WallSide };
  readonly timeOfDay: 'dawn' | 'day' | 'sunset' | 'night';
  /** How interior rooms should read, from the plan's style; absent = the current warm default. */
  readonly lighting?: 'bright' | 'warm' | 'soft' | 'dramatic';
}

import type { CharacterRequest } from './characters';

export interface WorldSpec {
  readonly id: string;
  readonly title: string;
  readonly summary: string;
  readonly seed: number;
  readonly architecture: ArchitectureSpec;
  readonly furniture: readonly FurnitureRequest[];
  readonly runs: readonly RunRequest[];
  /** People by role. Shown only when a Character Provider has a verified asset (none today). */
  readonly characters?: readonly CharacterRequest[];
  readonly environment: EnvironmentSpec;
  /** Eye-level start for walking: stand at (x, z) and face (lookX, lookZ). */
  readonly walk: { readonly x: number; readonly z: number; readonly lookX: number; readonly lookZ: number };
}

// ---- architecture provider output ----------------------------------------------------------

export interface WallOpening {
  readonly kind: OpeningSpec['kind'];
  /** Centre offset along the wall's local +x from the wall centre, metres. */
  readonly at: number;
  readonly width: number;
  readonly height: number;
  readonly sill: number;
  /** World position of the opening centre on the wall centre line. */
  readonly x: number;
  readonly z: number;
}

export interface WallGeom {
  readonly id: string;
  /** Wall centre in world metres. */
  readonly cx: number;
  readonly cz: number;
  /** Rotation about +y so that local +x runs along the wall. */
  readonly yaw: number;
  /** Footprint length including the corner/miter extension. */
  readonly length: number;
  readonly thickness: number;
  readonly height: number;
  /** Which faces look at the outdoors: front is local +z. */
  readonly exterior: 'none' | 'front' | 'back' | 'both';
  readonly openings: readonly WallOpening[];
  /** Centre-line end points in world metres (before miter extension). */
  readonly a: readonly [number, number];
  readonly b: readonly [number, number];
  /** `#rrggbb` override from the one room this wall borders; absent = the building's interior colour. */
  readonly roomColor?: string;
  /** This wall is floor-to-ceiling glass (the bordering room asked for glass walls) and exterior. */
  readonly glass?: boolean;
}

export interface RoomGeom {
  readonly spec: RoomSpec;
  /** Free interior rectangle: wall faces and skirting excluded. */
  readonly ix0: number;
  readonly iz0: number;
  readonly ix1: number;
  readonly iz1: number;
}

export interface ArchitectureResult {
  readonly provider: string;
  readonly walls: readonly WallGeom[];
  readonly rooms: readonly RoomGeom[];
  readonly warnings: readonly string[];
  /** Overall outline [x0, z0, x1, z1]. */
  readonly bounds: readonly [number, number, number, number];
}

export interface ArchitectureProvider {
  readonly id: string;
  /** Throws, or returns non-finite geometry, when it cannot handle the spec: the orchestrator then uses the fallback. */
  build(spec: ArchitectureSpec): ArchitectureResult;
}

// ---- asset resolver --------------------------------------------------------------------------

export interface ResolvedAsset {
  readonly asset: SceneAsset;
  /** How it was found: exact catalog id, or the words that matched. */
  readonly via: 'id' | 'tags';
}
export interface AssetResolver {
  resolve(concept: string, roomType?: RoomType): ResolvedAsset | null;
}

// ---- coordinator + validator -------------------------------------------------------------------

export interface PlacedRecord {
  readonly requestId: string;
  readonly asset: SceneAsset;
  readonly item: Placed;
  readonly room: string;
  /** Axis-aligned footprint [x0, z0, x1, z1] after rotation. */
  readonly box: readonly [number, number, number, number];
  /** Elevation of the object's base, metres (0 = floor). */
  readonly y: number;
  /** Clearance rectangle in front of it, if requested. */
  readonly clear?: readonly [number, number, number, number];
}

export interface Rejection {
  readonly requestId: string;
  readonly concept: string;
  readonly reason: string;
}

export interface CoordinatorResult {
  readonly placed: readonly PlacedRecord[];
  readonly rejected: readonly Rejection[];
}

export type IssueLevel = 'error' | 'warning' | 'info';
export interface Issue {
  readonly level: IssueLevel;
  readonly code: string;
  readonly message: string;
}
export interface QualityReport {
  readonly ok: boolean;
  readonly issues: readonly Issue[];
}
