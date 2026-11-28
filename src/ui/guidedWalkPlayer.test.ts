import { describe, expect, it, vi } from 'vitest';
import { GuidedWalkPlayer, type GuidedWalkRenderer } from './guidedWalkPlayer';
import type { GuidedRoute } from '../engine/guidedWalk';

/** A fake renderer: no three.js, no DOM — the player drives only the four methods it needs. */
function fakeRenderer(overrides: Partial<GuidedWalkRenderer> = {}): GuidedWalkRenderer {
  let walking = false;
  const placed: { x: number; z: number; lookX: number; lookZ: number }[] = [];
  return {
    canWalk: () => true,
    isWalking: () => walking,
    enterWalk: () => {
      walking = true;
      return true;
    },
    exitWalk: () => {
      walking = false;
    },
    walkPlace: (x, z, lookX, lookZ) => {
      placed.push({ x, z, lookX, lookZ });
    },
    ...overrides,
  };
}

const ROUTE: GuidedRoute = {
  waypoints: [
    { roomId: 'r1', roomLabel: 'Living room', roomType: 'living', x: 0, z: 0, lookX: 1, lookZ: 0, dwellSeconds: 2 },
    { roomId: 'r2', roomLabel: 'Kitchen', roomType: 'kitchen', x: 5, z: 0, lookX: 6, lookZ: 0, dwellSeconds: 2 },
    { roomId: 'r3', roomLabel: 'Bedroom', roomType: 'bedroom', x: 10, z: 0, lookX: 11, lookZ: 0, dwellSeconds: 2 },
  ],
  unreachableRooms: [],
};

/** Deterministic fake clock + frame scheduler: `tick(ms)` advances time and runs exactly one queued frame callback, matching the player's own one-callback-per-requestFrame-call usage. */
function fakeClock() {
  let t = 0;
  let queued: (() => void) | null = null;
  return {
    now: () => t,
    requestFrame: (cb: () => void) => {
      queued = cb;
      return 1;
    },
    cancelFrame: () => {
      queued = null;
    },
    tick: (ms: number) => {
      t += ms;
      const cb = queued;
      queued = null;
      cb?.();
    },
  };
}

describe('GuidedWalkPlayer: route-driven playback through existing walk primitives only', () => {
  it('start() enters walk mode and begins moving toward the first waypoint', () => {
    const renderer = fakeRenderer();
    const clock = fakeClock();
    const onChange = vi.fn();
    const player = new GuidedWalkPlayer(renderer, ROUTE, { onChange }, clock.now, clock.requestFrame, clock.cancelFrame);
    player.start();
    expect(player.getState()).toBe('playing');
    expect(onChange).toHaveBeenCalledWith('playing', 0, ROUTE.waypoints[0]);
  });

  it('reports "unavailable" honestly when the renderer cannot walk, never pretending to start', () => {
    const renderer = fakeRenderer({ canWalk: () => false });
    const onUnavailable = vi.fn();
    const player = new GuidedWalkPlayer(renderer, ROUTE, { onUnavailable });
    player.start();
    expect(player.getState()).toBe('unavailable');
    expect(onUnavailable).toHaveBeenCalledWith(expect.stringContaining('ground'));
  });

  it('reports "unavailable" for an empty route (a world with no rooms) rather than crashing', () => {
    const renderer = fakeRenderer();
    const onUnavailable = vi.fn();
    const player = new GuidedWalkPlayer(renderer, { waypoints: [], unreachableRooms: [] }, { onUnavailable });
    player.start();
    expect(player.getState()).toBe('unavailable');
    expect(onUnavailable).toHaveBeenCalled();
  });

  it('pause() stops advancing but keeps the current waypoint/state, so the camera does not move while paused', () => {
    const renderer = fakeRenderer();
    const clock = fakeClock();
    const player = new GuidedWalkPlayer(renderer, ROUTE, {}, clock.now, clock.requestFrame, clock.cancelFrame);
    player.start();
    const atStart = player.currentWaypoint();
    player.pause();
    expect(player.getState()).toBe('paused');
    // Advancing the fake clock does nothing while paused: no queued frame callback exists to run.
    clock.tick(5000);
    expect(player.currentWaypoint()).toBe(atStart);
  });

  it('resume() continues from the paused waypoint, not from the start', () => {
    const renderer = fakeRenderer();
    const clock = fakeClock();
    const player = new GuidedWalkPlayer(renderer, ROUTE, {}, clock.now, clock.requestFrame, clock.cancelFrame);
    player.start();
    // Finish the transition to waypoint 0, dwell, then advance to waypoint 1.
    clock.tick(1600); // TRANSITION_SECONDS
    clock.tick(2000); // dwell
    expect(player.currentWaypoint()).toBe(ROUTE.waypoints[1]);
    player.pause();
    const pausedAt = player.currentWaypoint();
    player.resume();
    expect(player.getState()).toBe('playing');
    expect(player.currentWaypoint()).toBe(pausedAt); // did not jump back to waypoint 0
  });

  it('replay() restarts the whole route from waypoint 0 without leaving walk mode', () => {
    const renderer = fakeRenderer();
    const clock = fakeClock();
    const player = new GuidedWalkPlayer(renderer, ROUTE, {}, clock.now, clock.requestFrame, clock.cancelFrame);
    player.start();
    clock.tick(1600);
    clock.tick(2000); // now at waypoint 1
    expect(player.currentWaypoint()).toBe(ROUTE.waypoints[1]);
    player.replay();
    expect(player.currentWaypoint()).toBe(ROUTE.waypoints[0]);
    expect(player.getState()).toBe('playing');
    expect(renderer.isWalking()).toBe(true); // exitWalk was never called
  });

  it('exit() leaves walk mode through the renderer\'s own exitWalk(), never a second camera system', () => {
    const renderer = fakeRenderer();
    const clock = fakeClock();
    const player = new GuidedWalkPlayer(renderer, ROUTE, {}, clock.now, clock.requestFrame, clock.cancelFrame);
    player.start();
    player.exit();
    expect(player.getState()).toBe('idle');
    expect(renderer.isWalking()).toBe(false);
  });

  it('reaching the last waypoint sets state to "finished", not an error', () => {
    const renderer = fakeRenderer();
    const clock = fakeClock();
    const player = new GuidedWalkPlayer(renderer, ROUTE, {}, clock.now, clock.requestFrame, clock.cancelFrame);
    player.start();
    for (let i = 0; i < ROUTE.waypoints.length; i++) {
      clock.tick(1600); // transition
      clock.tick(2000); // dwell -> advances, or finishes on the last one
    }
    expect(player.getState()).toBe('finished');
  });

  it('getUnreachableRooms() surfaces the route\'s own honest report, unmodified', () => {
    const route: GuidedRoute = { waypoints: [ROUTE.waypoints[0]!], unreachableRooms: ['Attic'] };
    const player = new GuidedWalkPlayer(fakeRenderer(), route);
    expect(player.getUnreachableRooms()).toEqual(['Attic']);
  });
});
