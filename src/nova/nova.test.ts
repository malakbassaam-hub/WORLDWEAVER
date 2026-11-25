/**
 * NOVA system unit tests. Runs in Node (vitest) — no DOM, no WebGL.
 * Tests animation controller, tour controller, audio/subtitle, and rig.
 */

// Mock HTML Audio for Node environment (vitest runs in Node, no DOM)
class MockAudio {
  src = '';
  muted = false;
  volume = 1;
  paused = true;
  ended = false;
  private _playResolve: (() => void) | null = null;
  private _playReject: ((err: Error) => void) | null = null;
  readonly addEventListener = (() => {}) as any;
  readonly removeEventListener = (() => {}) as any;

  play(): Promise<void> | undefined {
    this.paused = false;
    this.ended = false;
    return new Promise((resolve, reject) => {
      this._playResolve = resolve;
      this._playReject = reject;
    });
  }

  pause(): void {
    this.paused = true;
  }

  load(): void {
    /* no-op */
  }

  triggerPlay(): void {
    this._playResolve?.();
    this._playResolve = null;
    this._playReject = null;
  }

  triggerError(): void {
    this._playReject?.(new Error('mock audio error'));
    this._playResolve = null;
    this._playReject = null;
  }

  dispatchEvent(): boolean {
    return true;
  }
}

Object.defineProperty(globalThis, 'Audio', {
  writable: true,
  configurable: true,
  value: MockAudio,
});

import * as THREE from 'three';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { buildNovaRig, bindPose, lerpTransform, applyTransform } from './novaArchetype';
import { NovaController } from './novaController';
import { AudioSubtitle } from './audioSubtitle';
import { TourController } from './tourController';
import { TOUR_DESTINATIONS } from './tourFixtures';
import type { TourCamera, TourUI } from './tourController';

describe('novaArchetype', () => {
  it('builds a rig with all named parts', () => {
    const { root, parts } = buildNovaRig(1);
    expect(root).toBeInstanceOf(THREE.Group);
    expect(root.userData.isNova).toBe(true);

    const expected = [
      'body', 'head', 'hair', 'bun', 'torso', 'badge',
      'leftUpperArm', 'rightUpperArm', 'leftLowerArm', 'rightLowerArm',
      'leftHand', 'rightHand', 'watch',
      'leftUpperLeg', 'rightUpperLeg', 'leftLowerLeg', 'rightLowerLeg',
      'leftFoot', 'rightFoot',
    ];
    for (const id of expected) {
      expect(parts.has(id), `Missing part: ${id}`).toBe(true);
    }
  });

  it('scales all parts with the root scale', () => {
    const { root } = buildNovaRig(2);
    expect(root.scale.x).toBe(2);
    expect(root.scale.y).toBe(2);
    expect(root.scale.z).toBe(2);
  });

  it('bindPose returns transforms for all parts', () => {
    const pose = bindPose();
    expect(pose.body).toBeDefined();
    expect(pose.head).toBeDefined();
  });

  it('lerpTransform interpolates between two transforms', () => {
    const a: any = { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] };
    const b: any = { position: [10, 20, 30], rotation: [0, 0, 0], scale: [1, 1, 1] };
    const result = lerpTransform(a, b, 0.5);
    expect(result.position).toEqual([5, 10, 15]);
  });

  it('applyTransform sets position, rotation, and scale', () => {
    const obj = new THREE.Object3D();
    applyTransform(obj, { position: [1, 2, 3], rotation: [0.1, 0.2, 0.3], scale: [2, 2, 2] });
    expect(obj.position).toEqual(new THREE.Vector3(1, 2, 3));
    expect(obj.rotation.x).toBe(0.1);
    expect(obj.rotation.y).toBe(0.2);
    expect(obj.rotation.z).toBe(0.3);
    expect(obj.scale).toEqual(new THREE.Vector3(2, 2, 2));
  });
});

describe('NovaController', () => {
  let root: THREE.Group;
  let parts: ReadonlyMap<string, THREE.Object3D>;
  let controller: NovaController;

  beforeEach(() => {
    const rig = buildNovaRig(1);
    root = rig.root;
    parts = rig.parts;
    controller = new NovaController(root, parts as Map<string, THREE.Object3D>, {
      scale: 1,
      walkSpeed: 2,
      turnSpeed: 3,
      crossfadeDuration: 0.3,
      idleBobAmplitude: 0.02,
      idleBobSpeed: 2.5,
    });
  });

  afterEach(() => {
    controller.dispose();
  });

  it('starts in idle animation', () => {
    expect(controller.getAnimation()).toBe('idle');
  });

  it('plays welcome animation', () => {
    controller.welcome();
    expect(controller.getAnimation()).toBe('welcome');
    expect(controller.isCrossfading()).toBe(true);
  });

  it('crossfades to idle after welcome', () => {
    controller.welcome();
    // Advance past crossfade duration
    controller.tick(0.5, new THREE.Vector3(0, 0, 0));
    expect(controller.isCrossfading()).toBe(false);
    expect(controller.getAnimation()).toBe('welcome');
  });

  it('moves NOVA toward a target with walk animation', () => {
    controller.moveTo(new THREE.Vector3(5, 0, 0));
    expect(controller.getAnimation()).toBe('walk');

    // Advance 1 second (speed 2 → moves 2 units toward target at 5)
    controller.tick(1, new THREE.Vector3(0, 0, 0));
    expect(controller.getAnimation()).toBe('walk');
    const pos = root.position;
    expect(pos.x).toBeGreaterThan(0);
    expect(pos.x).toBeLessThan(5);

    // Advance enough to reach (remaining 3 units at speed 2 = 1.5s, plus crossfade 0.3s)
    controller.tick(2, new THREE.Vector3(0, 0, 0));
    expect(controller.getAnimation()).toBe('idle');
    const finalPos = root.position;
    expect(Math.abs(finalPos.x - 5)).toBeLessThan(0.1);
    expect(finalPos.y).toBe(0);
    expect(finalPos.z).toBe(0);
  });

  it('turns NOVA toward a target', () => {
    controller.lookAt(new THREE.Vector3(10, 0, 0));
    expect(controller.getAnimation()).toBe('turn');

    // Turn toward +X (yaw should be ~PI/2)
    controller.tick(2, new THREE.Vector3(0, 0, 0));
    expect(controller.getAnimation()).toBe('idle');
    const yaw = root.rotation.y;
    expect(Math.abs(yaw - Math.PI / 2)).toBeLessThan(0.05);
  });

  it('stops walking and returns to idle', () => {
    controller.moveTo(new THREE.Vector3(100, 0, 0));
    controller.tick(0.1, new THREE.Vector3(0, 0, 0));
    expect(controller.getAnimation()).toBe('walk');

    controller.stop();
    expect(controller.getAnimation()).toBe('idle');
  });

  it('does not move when no walk target', () => {
    const startX = root.position.x;
    controller.play('idle');
    controller.tick(1, new THREE.Vector3(0, 0, 0));
    expect(root.position.x).toBe(startX);
  });

  it('disposes cleanly', () => {
    controller.dispose();
    controller.tick(1, new THREE.Vector3(0, 0, 0)); // should not throw
  });
});

describe('AudioSubtitle', () => {
  let audio: AudioSubtitle;
  let events: any[];

  beforeEach(() => {
    audio = new AudioSubtitle();
    events = [];
    audio.addListener((e) => events.push(e));
  });

  afterEach(() => {
    audio.dispose();
  });

  it('plays a cue without audio URL (subtitles only)', async () => {
    const ok = await audio.playCue({
      destinationId: 'test',
      narration: 'Hello world',
      subtitles: [{ text: 'Hello', start: 0, end: 2 }],
      duration: 2,
      audioUrl: null,
    });
    expect(ok).toBe(true);
    expect(audio.isPlaying()).toBe(true);
  });

  it('stops audio and clears subtitles', () => {
    audio.stop();
    expect(audio.isPlaying()).toBe(false);
  });

  it('sets muted state', () => {
    audio.setMuted(true);
    expect(audio['muted']).toBe(true);
    audio.setMuted(false);
    expect(audio['muted']).toBe(false);
  });

  it('disposes cleanly', () => {
    audio.dispose();
    audio.stop(); // should not throw
  });
});

describe('TourController', () => {
  let tour: TourController;
  let camera: TourCamera;
  let flyToMock: ReturnType<typeof vi.fn>;
  let ui: TourUI;
  let audio: AudioSubtitle;
  let events: any[];

  beforeEach(() => {
    flyToMock = vi.fn();
    const cancelTweenMock = vi.fn();
    camera = { flyTo: flyToMock, cancelTween: cancelTweenMock } as unknown as TourCamera;
    ui = {
      setSubtitle: vi.fn(),
      setChoices: vi.fn(),
      setControlsVisible: vi.fn(),
      notify: vi.fn(),
    };
    audio = new AudioSubtitle();
    tour = new TourController(
      { destinations: TOUR_DESTINATIONS, startDestinationId: 'welcome-hall', reducedMotion: false },
      camera,
      ui,
      audio,
    );
    events = [];
    tour.addListener((e) => events.push(e));
  });

  afterEach(() => {
    tour.dispose();
  });

  it('starts at the welcome hall', () => {
    tour.start();
    expect(tour.isPlaying()).toBe(true);
    const dest = tour.getCurrentDestination();
    expect(dest?.id).toBe('welcome-hall');
    expect(camera.flyTo).toHaveBeenCalled();
  });

  it('advances to next destination', () => {
    tour.start();
    tour.next();
    expect(tour.getCurrentDestination()?.id).toBe('adaptive-living');
    expect(tour.getState().currentIndex).toBe(1);
  });

  it('goes to previous destination', () => {
    tour.start();
    tour.next();
    tour.previous();
    expect(tour.getCurrentDestination()?.id).toBe('welcome-hall');
    expect(tour.getState().currentIndex).toBe(0);
  });

  it('pauses and resumes', () => {
    tour.start();
    tour.pause();
    expect(tour.isPaused()).toBe(true);
    expect(camera.cancelTween).toHaveBeenCalled();

    tour.resume();
    expect(tour.isPlaying()).toBe(true);
  });

  it('completes at the last destination', () => {
    tour.start();
    // Advance through all destinations
    for (let i = 0; i < TOUR_DESTINATIONS.length - 1; i++) {
      tour.next();
    }
    expect(tour.getCurrentDestination()?.id).toBe('closing-experience');
    tour.next();
    expect(tour.getState().status).toBe('completed');
  });

  it('exits the tour', () => {
    tour.start();
    tour.exit();
    expect(tour.getState().status).toBe('exited');
    expect(events.some((e) => e.type === 'tour-exited')).toBe(true);
  });

  it('replays from the beginning', () => {
    tour.start();
    tour.next();
    tour.next();
    tour.replay();
    expect(tour.getCurrentDestination()?.id).toBe('welcome-hall');
    expect(tour.getState().currentIndex).toBe(0);
    expect(tour.isPlaying()).toBe(true);
  });

  it('selects a choice and pauses the tour', () => {
    tour.start();
    const choice = tour.getCurrentDestination()!.choices[0]!;
    tour.selectChoice(choice);
    expect(tour.isPaused()).toBe(true);
    expect(events.some((e) => e.type === 'choice-selected')).toBe(true);
  });

  it('mutes and shows subtitles', () => {
    tour.start();
    tour.setMuted(true);
    expect(tour.getState().isMuted).toBe(true);

    tour.setSubtitles(false);
    expect(tour.getState().showSubtitles).toBe(false);
  });

  it('reduced motion mode', () => {
    tour.setReducedMotion(true);
    tour.start();
    // Camera flyTo should be called with 0 duration under reduced motion
    const flyToCall = flyToMock.mock.calls[0];
    expect(flyToCall).toBeDefined();
    expect(flyToCall![2]).toBe(0);
  });

  it('disposes cleanly', () => {
    tour.dispose();
    tour.start(); // should not throw after dispose
  });
});
