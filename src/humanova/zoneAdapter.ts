/**
 * HUMANOVA zone adapter (2026-11-29): one reusable wrapper for every exhibition wing, instead of
 * bespoke per-wing wiring in main.ts. A "zone" is any of the ported builders in `src/humanova/
 * zones/*.ts` (each returns `{ group, interactions, anchors }`, lazily loading its own GLBs
 * through the shared `loadCachedGlb` cache). The adapter is responsible for:
 *   - lazy loading (the builder's promise is not even started until `enter()` is called),
 *   - placement (one world-space offset per zone, so rooms built independently near their own
 *     origin do not overlap each other),
 *   - registering the zone's geometry as a Walk-mode collider (addPresentationCollider) so a
 *     visitor cannot walk through gallery walls, exam-room furniture, reception desks, etc,
 *   - lifecycle (dispose() removes the group and its collider registration and frees GPU
 *     resources; re-entering after leaving rebuilds from the GLB cache, which is fast, rather than
 *     refetching).
 *
 * Uses the EXISTING shared SceneRenderer -- no second renderer, no competing engine. A zone's
 * content is presentation-only (exactly like NOVA): it has no backing World entity and is never
 * saved, exported or edited by the Director. Only Adaptive Living (a real, editable WorldSpec)
 * stays outside this adapter, because it already has a stronger, more capable integration (the
 * shared engine's own room/collision/editing model) from the previous session's work.
 */
import * as THREE from 'three';
import type { SceneRenderer } from '../render/SceneRenderer';
import { disposeGroup } from './zones/architecturalKit';

export interface ZoneBuildResult {
  readonly group: THREE.Group;
  readonly anchors: readonly { readonly id: string; readonly position: THREE.Vector3; readonly description: string }[];
  /** Per-frame update hook, if the zone animates anything (e.g. Possibility Lab's rotating city). */
  readonly update?: (dt: number) => void;
}

export interface ZoneDefinition {
  readonly id: string;
  readonly label: string;
  /** World-space offset applied to the zone's own group, so independently-built rooms do not overlap. */
  readonly offset: { readonly x: number; readonly z: number };
  /** Eye-level entry point, in the ZONE'S OWN local coordinates (before `offset` is applied). */
  readonly entry: { readonly x: number; readonly z: number; readonly lookX: number; readonly lookZ: number };
  /** Lazily invoked only when the zone is actually entered. */
  readonly build: () => Promise<ZoneBuildResult>;
}

export type ZoneLoadState = 'idle' | 'loading' | 'ready' | 'failed';

export interface ZoneHandle {
  readonly id: string;
  readonly label: string;
  state: ZoneLoadState;
  error: string | null;
  group: THREE.Group | null;
  update: ((dt: number) => void) | null;
}

/**
 * Runtime HUMANOVA zone manager bound to one SceneRenderer. Call `enter(id)` to lazily build and
 * show a zone (building it once, caching the built group for fast re-entry), `leave(id)` to hide
 * and release it, and `update(dt)` once per frame to drive any zone animations.
 */
export class HumanovaZoneManager {
  private readonly defs = new Map<string, ZoneDefinition>();
  private readonly handles = new Map<string, ZoneHandle>();

  constructor(private readonly renderer: SceneRenderer, defs: readonly ZoneDefinition[]) {
    for (const def of defs) {
      this.defs.set(def.id, def);
      this.handles.set(def.id, { id: def.id, label: def.label, state: 'idle', error: null, group: null, update: null });
    }
  }

  list(): readonly ZoneHandle[] {
    return [...this.handles.values()];
  }

  get(id: string): ZoneHandle | null {
    return this.handles.get(id) ?? null;
  }

  /** Eye-level entry point for a zone, in world space (local entry + the zone's placement offset). */
  entryPoint(id: string): { readonly x: number; readonly z: number; readonly lookX: number; readonly lookZ: number } | null {
    const def = this.defs.get(id);
    if (!def) return null;
    return {
      x: def.entry.x + def.offset.x,
      z: def.entry.z + def.offset.z,
      lookX: def.entry.lookX + def.offset.x,
      lookZ: def.entry.lookZ + def.offset.z,
    };
  }

  /** Builds (if not already built) and shows a zone. Idempotent: calling it again while loading or ready is a no-op. */
  async enter(id: string): Promise<ZoneHandle> {
    const handle = this.handles.get(id);
    const def = this.defs.get(id);
    if (!handle || !def) throw new Error(`Unknown HUMANOVA zone: ${id}`);
    if (handle.state === 'loading' || handle.state === 'ready') return handle;
    handle.state = 'loading';
    handle.error = null;
    try {
      const built = await def.build();
      built.group.position.set(def.offset.x, 0, def.offset.z);
      this.renderer.addPresentationObject(built.group);
      this.renderer.addPresentationCollider(built.group);
      handle.group = built.group;
      handle.update = built.update ?? null;
      handle.state = 'ready';
    } catch (error) {
      handle.state = 'failed';
      handle.error = error instanceof Error ? error.message : String(error);
    }
    return handle;
  }

  /** Hides and disposes a zone's geometry. Safe to call on a zone that was never entered. */
  leave(id: string): void {
    const handle = this.handles.get(id);
    if (!handle || !handle.group) return;
    this.renderer.removePresentationCollider(handle.group);
    this.renderer.removePresentationObject(handle.group);
    disposeGroup(handle.group);
    handle.group = null;
    handle.update = null;
    handle.state = 'idle';
    handle.error = null;
  }

  /** Leaves every zone. Called on session teardown. */
  leaveAll(): void {
    for (const id of this.handles.keys()) this.leave(id);
  }

  /** Drives every ready zone's own animation (e.g. Possibility Lab's rotating city). */
  update(dt: number): void {
    for (const handle of this.handles.values()) handle.update?.(dt);
  }
}
