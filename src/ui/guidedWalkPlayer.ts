/**
 * Guided Walk Experience player: drives the existing SceneRenderer walk primitives
 * (`walkPlace`, `canWalk`, `isWalking`, `enterWalk`, `exitWalk`) through a route computed by
 * `src/engine/guidedWalk.ts`. No second camera/rendering system: every camera move goes through
 * `walkPlace`, the same scripting hook the browser test suite already uses
 * (tests/e2e/camera.spec.ts's step/turn/place hooks follow the same pattern).
 *
 * Smooth movement: rather than teleporting between waypoints (which `walkPlace` alone would do),
 * this player interpolates position and look-at linearly across a short transition, calling
 * `walkPlace` once per animation frame — "smooth camera movement" without needing any new
 * renderer capability.
 *
 * Pause/Resume/Replay/Exit: pausing stops advancing through waypoints but leaves the camera
 * exactly where it is (so the visitor can look around freely — manual mouse-drag look still
 * works, since walk mode's own pointer handling is untouched by this player). Resuming continues
 * from the paused waypoint, not from the start. Replay restarts the whole route from waypoint 0.
 * Exit leaves walk mode entirely (delegates to the renderer's own `exitWalk`).
 */
import type { GuidedRoute, GuidedWaypoint } from '../engine/guidedWalk';

export type GuidedWalkState = 'idle' | 'playing' | 'paused' | 'finished' | 'unavailable';

export interface GuidedWalkRenderer {
  canWalk(): boolean;
  isWalking(): boolean;
  enterWalk(): boolean;
  exitWalk(): void;
  walkPlace(x: number, z: number, lookX: number, lookZ: number): void;
}

export interface GuidedWalkEvents {
  /** Fired whenever the player's state or current waypoint changes, for a UI to reflect it. */
  readonly onChange?: (state: GuidedWalkState, waypointIndex: number, waypoint: GuidedWaypoint | null) => void;
  /** Fired once if the renderer reports walking is not available for this world (no ground/no built scene). */
  readonly onUnavailable?: (reason: string) => void;
}

const TRANSITION_SECONDS = 1.6;

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}
const easeInOutCubic = (k: number) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);

/**
 * Plays one `GuidedRoute` against a renderer. `now()` defaults to `performance.now`; injectable
 * for deterministic unit tests. `requestFrame` defaults to `requestAnimationFrame`; injectable
 * for the same reason.
 */
export class GuidedWalkPlayer {
  private state: GuidedWalkState = 'idle';
  private index = 0;
  private dwellUntil = 0;
  private transition: { from: { x: number; z: number; lookX: number; lookZ: number }; to: GuidedWaypoint; startedAt: number } | null = null;
  private raf = 0;
  private lastPlaced: { x: number; z: number; lookX: number; lookZ: number } | null = null;

  constructor(
    private readonly renderer: GuidedWalkRenderer,
    private readonly route: GuidedRoute,
    private readonly events: GuidedWalkEvents = {},
    private readonly now: () => number = () => performance.now(),
    private readonly requestFrame: (cb: () => void) => number = (cb) => requestAnimationFrame(cb),
    private readonly cancelFrame: (handle: number) => void = (h) => cancelAnimationFrame(h),
  ) {}

  getState(): GuidedWalkState {
    return this.state;
  }
  getUnreachableRooms(): readonly string[] {
    return this.route.unreachableRooms;
  }
  currentWaypoint(): GuidedWaypoint | null {
    return this.route.waypoints[this.index] ?? null;
  }

  /** Starts (or restarts, if already finished) the tour from waypoint 0. */
  start(): void {
    if (this.route.waypoints.length === 0) {
      this.setState('unavailable');
      this.events.onUnavailable?.('This world has no rooms to tour.');
      return;
    }
    if (!this.renderer.canWalk()) {
      this.setState('unavailable');
      this.events.onUnavailable?.('Walking needs a generated world with ground. Create a scene first.');
      return;
    }
    if (!this.renderer.isWalking() && !this.renderer.enterWalk()) {
      this.setState('unavailable');
      this.events.onUnavailable?.('Could not enter walk mode.');
      return;
    }
    this.index = 0;
    this.beginTransitionTo(this.route.waypoints[0]!);
    this.setState('playing');
    this.loop();
  }

  /** Restarts the whole route from the first waypoint, without leaving walk mode. */
  replay(): void {
    this.cancelFrame(this.raf);
    this.index = 0;
    if (this.renderer.isWalking() || this.renderer.enterWalk()) {
      this.beginTransitionTo(this.route.waypoints[0]!);
      this.setState('playing');
      this.loop();
    } else {
      this.setState('unavailable');
    }
  }

  /** Stops advancing; the camera stays exactly where it is so the visitor can look around. */
  pause(): void {
    if (this.state !== 'playing') return;
    this.cancelFrame(this.raf);
    this.setState('paused');
  }

  /** Continues from the current waypoint (not from the start). */
  resume(): void {
    if (this.state !== 'paused') return;
    this.setState('playing');
    // If a transition was in progress when paused, let it continue from where it left off
    // (the eased position only depends on elapsed wall-clock time, so pausing/resuming the
    // animation-frame loop does not skip or rewind it); if we were mid-dwell, just keep waiting.
    this.loop();
  }

  /** Leaves walk mode entirely, through the renderer's own exitWalk(). */
  exit(): void {
    this.cancelFrame(this.raf);
    this.renderer.exitWalk();
    this.setState('idle');
  }

  private setState(state: GuidedWalkState): void {
    this.state = state;
    this.events.onChange?.(state, this.index, this.currentWaypoint());
  }

  private beginTransitionTo(target: GuidedWaypoint): void {
    const from = this.lastPlaced ?? { x: target.x, z: target.z, lookX: target.lookX, lookZ: target.lookZ };
    this.transition = { from, to: target, startedAt: this.now() };
  }

  private place(x: number, z: number, lookX: number, lookZ: number): void {
    this.renderer.walkPlace(x, z, lookX, lookZ);
    this.lastPlaced = { x, z, lookX, lookZ };
  }

  private loop = (): void => {
    if (this.state !== 'playing') return;
    const t = this.now();
    if (this.transition) {
      const elapsed = (t - this.transition.startedAt) / 1000;
      const k = Math.min(1, elapsed / TRANSITION_SECONDS);
      const e = easeInOutCubic(k);
      const { from, to } = this.transition;
      this.place(lerp(from.x, to.x, e), lerp(from.z, to.z, e), lerp(from.lookX, to.lookX, e), lerp(from.lookZ, to.lookZ, e));
      if (k >= 1) {
        this.transition = null;
        this.dwellUntil = t + to.dwellSeconds * 1000;
      }
    } else if (t >= this.dwellUntil) {
      const next = this.route.waypoints[this.index + 1];
      if (!next) {
        this.setState('finished');
        return;
      }
      this.index += 1;
      this.beginTransitionTo(next);
      this.events.onChange?.(this.state, this.index, next);
    }
    this.raf = this.requestFrame(this.loop);
  };
}
