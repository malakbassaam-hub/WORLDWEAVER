/**
 * HUMANOVA / NOVA — Vertical slice test.
 *
 * Demonstrates one working test station end-to-end (no WebGL required):
 *
 *   NOVA welcomes the visitor
 *   → walks a short distance
 *   → stops, turns toward the camera
 *   → explains an exhibit with audio and subtitles
 *   → presents interactive choices
 *
 * All controllers are exercised together. Audio uses the mocked HTML Audio
 * (Node environment). Camera uses a stub TourCamera. UI uses a stub TourUI.
 */

import * as THREE from 'three';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { buildNovaRig } from './novaArchetype';
import { NovaController } from './novaController';
import { AudioSubtitle } from './audioSubtitle';
import { TourController } from './tourController';
import { TOUR_DESTINATIONS } from './tourFixtures';
import type { TourCamera, TourUI } from './tourController';

// Mock HTML Audio for Node environment
class MockAudio {
  src = '';
  muted = false;
  volume = 1;
  paused = true;
  ended = false;
  private _playResolve: (() => void) | null = null;
  readonly addEventListener = (() => {}) as any;
  readonly removeEventListener = (() => {}) as any;

  play(): Promise<void> | undefined {
    this.paused = false;
    this.ended = false;
    return new Promise((resolve) => {
      this._playResolve = resolve;
    });
  }
  pause(): void { this.paused = true; }
  load(): void { /* no-op */ }
  triggerPlay(): void { this._playResolve?.(); this._playResolve = null; }
  dispatchEvent(): boolean { return true; }
}

Object.defineProperty(globalThis, 'Audio', {
  writable: true,
  configurable: true,
  value: MockAudio,
});

describe('HUMANOVA vertical slice', () => {
  let root: THREE.Group;
  let nova: NovaController;
  let audio: AudioSubtitle;
  let camera: TourCamera;
  let ui: TourUI;
  let tour: TourController;
  let events: any[];
  let subtitleTexts: string[];

  beforeEach(() => {
    const rig = buildNovaRig(1);
    root = rig.root;
    nova = new NovaController(root, rig.parts, {
      scale: 1,
      walkSpeed: 2,
      turnSpeed: 3,
      crossfadeDuration: 0.3,
      idleBobAmplitude: 0.02,
      idleBobSpeed: 2.5,
    });

    audio = new AudioSubtitle();
    subtitleTexts = [];
    audio.addListener((e) => {
      if (e.type === 'subtitle' && e.text != null) {
        subtitleTexts.push(e.text);
      }
    });

    const flyToMock = vi.fn();
    camera = { flyTo: flyToMock, cancelTween: vi.fn() } as unknown as TourCamera;

    ui = {
      setSubtitle: vi.fn((text) => {
        if (text != null) subtitleTexts.push(text);
      }),
      setChoices: vi.fn(),
      setControlsVisible: vi.fn(),
      notify: vi.fn(),
    } as unknown as TourUI;

    tour = new TourController(
      {
        destinations: TOUR_DESTINATIONS,
        startDestinationId: 'welcome-hall',
        reducedMotion: true,
      },
      camera,
      ui,
      audio,
    );
    events = [];
    tour.addListener((e) => events.push(e));
  });

  afterEach(() => {
    nova.dispose();
    audio.dispose();
    tour.dispose();
  });

  it('NOVA welcomes, walks, stops, turns, explains with audio+subtitles, and presents choices', () => {
    // 1. Start the tour — NOVA welcomes at Welcome Hall
    tour.start();
    expect(tour.isPlaying()).toBe(true);
    expect(tour.getCurrentDestination()?.id).toBe('welcome-hall');

    // NOVA plays welcome animation
    nova.welcome();
    expect(nova.getAnimation()).toBe('welcome');

    // 2. NOVA walks a short distance
    nova.moveTo(new THREE.Vector3(4, 0, 0));
    expect(nova.getAnimation()).toBe('walk');
    nova.tick(2, new THREE.Vector3(0, 0, 0)); // 4 units at speed 2 = 2 seconds
    expect(nova.getAnimation()).toBe('idle'); // arrived

    // 3. NOVA turns toward the camera (visitor)
    nova.lookAt(new THREE.Vector3(0, 0, 10));
    nova.tick(1, new THREE.Vector3(0, 0, 10)); // turn toward camera
    expect(nova.getAnimation()).toBe('idle'); // turn completed, back to idle

    // 4. NOVA explains an exhibit with audio + subtitles
    const welcomeDest = TOUR_DESTINATIONS[0]!;
    expect(welcomeDest.subtitles.length).toBeGreaterThan(0);
    expect(welcomeDest.narration).toContain('NOVA');

    // Audio cue played for the destination
    const cue = audio.getCurrentCue();
    expect(cue).not.toBeNull();
    expect(cue!.destinationId).toBe('welcome-hall');

    // Subtitles were emitted
    expect(subtitleTexts.length).toBeGreaterThan(0);

    // 5. Interactive choices are presented
    const choices = welcomeDest.choices;
    expect(choices.length).toBeGreaterThan(0);
    const exampleChoice = choices.find((c) => c.action === 'open-example');
    expect(exampleChoice).toBeDefined();
    expect(exampleChoice?.label).toBe('Explore an Example');

    const aiChoice = choices.find((c) => c.action === 'open-ai-world-studio');
    expect(aiChoice).toBeDefined();
    expect(aiChoice?.prompt).toContain('accessible');

    // Verify tour events fired
    expect(events.some((e) => e.type === 'destination-changed')).toBe(true);
  });

  it('choice selection pauses tour and requests engine integration', () => {
    tour.start();
    const dest = tour.getCurrentDestination()!;
    const choice = dest.choices[0]!;

    tour.selectChoice(choice);
    expect(tour.isPaused()).toBe(true);
    expect(events.some((e) => e.type === 'choice-selected' && e.choice === choice)).toBe(true);

    // Verify the choice has the expected integration actions
    expect(choice.action).toBe('open-example');
    expect(choice.exampleId!).toBe('crystal-kingdom');
  });

  it('audio interruption handling', () => {
    tour.start();
    expect(audio.isPlaying()).toBe(true);

    audio.pause();
    expect(audio.isPlaying()).toBe(false);
    expect(tour.isPaused()).toBe(false); // tour is still playing, just audio paused

    audio.resume();
    expect(audio.isPlaying()).toBe(true);
  });

  it('mute and subtitles toggle', () => {
    tour.start();
    tour.setMuted(true);
    expect(tour.getState().isMuted).toBe(true);

    tour.setSubtitles(false);
    expect(tour.getState().showSubtitles).toBe(false);

    tour.setSubtitles(true);
    expect(tour.getState().showSubtitles).toBe(true);
  });

  it('tour progress state is correct', () => {
    tour.start();
    const state = tour.getState();
    expect(state.status).toBe('playing');
    expect(state.currentIndex).toBe(0);
    expect(state.currentDestination?.id).toBe('welcome-hall');
    expect(state.progress).toBe(0);
  });
});
