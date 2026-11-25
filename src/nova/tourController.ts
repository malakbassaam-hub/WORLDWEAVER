/**
 * NOVA guided-tour controller.
 *
 * Drives NOVA animation, camera movement, audio/subtitles, and interactive
 * choices across a configurable sequence of exhibition destinations.
 *
 * Supports: Explore Freely, Meet NOVA, Start Creating, plus 9 exhibition
 * stops (Welcome Hall, Adaptive Living, Courage Pavilion, Sensory Sanctuary,
 * Discovery Gateway, Rebuild Tomorrow, Life Without Barriers, The Possibility
 * Lab, Closing experience).
 *
 * Tour control: start, pause, resume, skip, replay, exit, previous, next.
 * Accessibility: mute, subtitles, reduced-motion mode.
 *
 * Tour progress is preserved across external experiences (AI World Studio,
 * example worlds) so the visitor can return.
 */

import * as THREE from 'three';
import type {
  AudioCue,
  TourChoice,
  TourConfig,
  TourDestination,
  TourEvent,
  TourListener,
  TourState,
  TourStatus,
} from './novaTypes';
import { AudioSubtitle } from './audioSubtitle';

export interface TourCamera {
  /** Smoothly move camera to position looking at target. `seconds` = duration. */
  flyTo(position: THREE.Vector3, target: THREE.Vector3, seconds: number): void;
  /** Cancel any in-progress camera tween. */
  cancelTween(): void;
}

export interface TourUI {
  /** Show a subtitle line. null clears. */
  setSubtitle(text: string | null): void;
  /** Show interactive choices. empty array clears. */
  setChoices(choices: readonly TourChoice[]): void;
  /** Show/hide tour controls overlay. */
  setControlsVisible(visible: boolean): void;
  /** Notify (toast) a message. */
  notify(message: string, tone?: 'info' | 'warn'): void;
}

const DEFAULT_CONFIG: TourConfig = {
  destinations: [],
  startDestinationId: 'welcome-hall',
  reducedMotion: false,
};

export class TourController {
  private readonly config: TourConfig;
  private readonly camera: TourCamera;
  private readonly ui: TourUI;
  private readonly audio: AudioSubtitle;

  private status: TourStatus = 'idle';
  private currentIndex = 0;
  private isMuted = false;
  private showSubtitles = true;
  private autoAdvanceTimer: number | null = null;
  private narrationStartTime = 0;
  private narrationPausedAt = 0;
  private disposed = false;
  private readonly listeners = new Set<TourListener>();
  private reducedMotion = false;

  constructor(config: TourConfig, camera: TourCamera, ui: TourUI, audio: AudioSubtitle) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.camera = camera;
    this.ui = ui;
    this.audio = audio;
    this.reducedMotion = config.reducedMotion;

    this.audio.addListener((event) => {
      if (event.type === 'subtitle' && this.showSubtitles) {
        this.ui.setSubtitle(event.text ?? null);
      } else if (event.type === 'ended') {
        this.handleNarrationEnded();
      } else if (event.type === 'error') {
        // Audio error — continue with subtitles only
      }
    });
  }

  // ---------------------------------------------------------------- query

  getState(): TourState {
    return {
      status: this.status,
      currentIndex: this.currentIndex,
      currentDestination: this.currentDestination(),
      isMuted: this.isMuted,
      showSubtitles: this.showSubtitles,
      progress: this.config.destinations.length > 0
        ? this.currentIndex / Math.max(1, this.config.destinations.length - 1)
        : 0,
    };
  }

  getCurrentDestination(): TourDestination | null {
    return this.currentDestination();
  }

  getDestinations(): readonly TourDestination[] {
    return this.config.destinations;
  }

  isPlaying(): boolean {
    return this.status === 'playing';
  }

  isPaused(): boolean {
    return this.status === 'paused';
  }

  // ---------------------------------------------------------------- tour control

  start(): void {
    if (this.disposed) return;
    if (this.status === 'playing') return;
    const startDest = this.findDestination(this.config.startDestinationId);
    if (!startDest) {
      this.status = 'idle';
      return;
    }
    this.currentIndex = this.config.destinations.indexOf(startDest);
    this.status = 'playing';
    this.enterDestination(this.currentIndex);
    this.emit({ type: 'status-changed' });
  }

  pause(): void {
    if (this.disposed || this.status !== 'playing') return;
    this.status = 'paused';
    this.camera.cancelTween();
    this.audio.pause();
    this.stopAutoAdvance();
    this.narrationPausedAt = this.narrationStartTime > 0
      ? (performance.now() / 1000) - this.narrationStartTime
      : 0;
    this.emit({ type: 'status-changed' });
  }

  resume(): void {
    if (this.disposed || this.status !== 'paused') return;
    this.status = 'playing';
    const dest = this.currentDestination();
    if (!dest) return;
    this.camera.flyTo(
      new THREE.Vector3(...dest.cameraPosition),
      new THREE.Vector3(...dest.cameraTarget),
      this.reducedMotion ? 0 : 1.5,
    );
    this.audio.resume();
    this.narrationStartTime = (performance.now() / 1000) - this.narrationPausedAt;
    this.scheduleAutoAdvance(dest);
    this.emit({ type: 'status-changed' });
  }

  next(): void {
    if (this.disposed || this.status === 'idle') return;
    if (this.currentIndex < this.config.destinations.length - 1) {
      this.currentIndex++;
      this.enterDestination(this.currentIndex);
    } else {
      this.complete();
    }
    this.emit({ type: 'status-changed' });
  }

  previous(): void {
    if (this.disposed || this.status === 'idle') return;
    if (this.currentIndex > 0) {
      this.currentIndex--;
      this.enterDestination(this.currentIndex);
    }
    this.emit({ type: 'status-changed' });
  }

  skip(): void {
    if (this.disposed || this.status === 'idle') return;
    this.stopAutoAdvance();
    this.audio.stop();
    this.ui.setChoices([]);
    this.complete();
  }

  replay(): void {
    if (this.disposed) return;
    this.stopAutoAdvance();
    this.audio.stop();
    this.ui.setSubtitle(null);
    this.ui.setChoices([]);
    this.currentIndex = 0;
    this.status = 'playing';
    this.enterDestination(0);
    this.emit({ type: 'status-changed' });
  }

  exit(): void {
    if (this.disposed) return;
    this.stopAutoAdvance();
    this.camera.cancelTween();
    this.audio.stop();
    this.ui.setSubtitle(null);
    this.ui.setChoices([]);
    this.status = 'exited';
    this.emit({ type: 'tour-exited' });
  }

  // ---------------------------------------------------------------- accessibility

  setMuted(muted: boolean): void {
    this.isMuted = muted;
    this.audio.setMuted(muted);
  }

  setSubtitles(show: boolean): void {
    this.showSubtitles = show;
    if (!show) this.ui.setSubtitle(null);
    else {
      const cue = this.audio.getCurrentCue();
      if (cue) {
        const elapsed = (performance.now() / 1000) - this.narrationStartTime;
        const active = cue.subtitles.find((s) => elapsed >= s.start && elapsed < s.end);
        this.ui.setSubtitle(active?.text ?? null);
      }
    }
  }

  setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;
  }

  // ---------------------------------------------------------------- choices

  selectChoice(choice: TourChoice): void {
    if (this.disposed) return;
    this.emit({ type: 'choice-selected', choice });
    switch (choice.action) {
      case 'open-example':
        if (choice.exampleId) {
          this.pause();
          this.ui.notify(`Opening example “${choice.label}”. Tour progress preserved.`, 'info');
        }
        break;
      case 'open-ai-world-studio':
        this.pause();
        this.ui.notify(`Opening AI World Studio with: "${choice.prompt ?? ''}". Tour progress preserved.`, 'info');
        break;
      case 'return-tour':
        this.resume();
        break;
    }
  }

  // ---------------------------------------------------------------- lifecycle

  addListener(listener: TourListener): void {
    this.listeners.add(listener);
  }

  removeListener(listener: TourListener): void {
    this.listeners.delete(listener);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.stopAutoAdvance();
    this.audio.dispose();
    this.listeners.clear();
  }

  // ---------------------------------------------------------------- private

  private currentDestination(): TourDestination | null {
    return this.config.destinations[this.currentIndex] ?? null;
  }

  private findDestination(id: string): TourDestination | null {
    return this.config.destinations.find((d) => d.id === id) ?? null;
  }

  private enterDestination(index: number): void {
    this.stopAutoAdvance();
    this.audio.stop();
    this.ui.setChoices([]);

    const dest = this.config.destinations[index];
    if (!dest) {
      this.complete();
      return;
    }

    // Move NOVA to destination position (handled by caller via NOVA controller;
    // here we only move the camera and start narration)
    const duration = this.reducedMotion ? 0 : 1.5;
    this.camera.flyTo(
      new THREE.Vector3(...dest.cameraPosition),
      new THREE.Vector3(...dest.cameraTarget),
      duration,
    );

    this.ui.setSubtitle(null);
    this.status = 'playing';
    this.narrationStartTime = performance.now() / 1000;
    this.narrationPausedAt = 0;

    const cue: AudioCue = {
      destinationId: dest.id,
      narration: dest.narration,
      subtitles: dest.subtitles,
      duration: dest.subtitles.length > 0
        ? Math.max(...dest.subtitles.map((s) => s.end))
        : 5,
      audioUrl: null, // replaced when Kokoro audio is generated
    };
    this.audio.playCue(cue).catch(() => {
      // Audio failed — subtitles still shown
    });

    this.ui.setChoices(dest.choices);

    this.emit({ type: 'destination-changed', destination: dest });
    this.scheduleAutoAdvance(dest);
  }

  private scheduleAutoAdvance(dest: TourDestination): void {
    this.stopAutoAdvance();
    if (dest.autoAdvanceAfter === undefined) return;
    this.autoAdvanceTimer = globalThis.setTimeout(() => {
      if (this.status === 'playing') this.next();
    }, dest.autoAdvanceAfter * 1000) as unknown as number;
  }

  private stopAutoAdvance(): void {
    if (this.autoAdvanceTimer !== null) {
      globalThis.clearTimeout(this.autoAdvanceTimer);
      this.autoAdvanceTimer = null;
    }
  }

  private handleNarrationEnded(): void {
    this.stopAutoAdvance();
    this.ui.setSubtitle(null);
    const dest = this.currentDestination();
    if (!dest) return;
    if (dest.choices.length === 0 && dest.autoAdvanceAfter === undefined) {
      // No choices, no auto-advance: wait for user to press next
      this.status = 'paused';
      this.emit({ type: 'status-changed' });
    }
  }

  private complete(): void {
    this.status = 'completed';
    this.stopAutoAdvance();
    this.audio.stop();
    this.ui.setSubtitle(null);
    this.ui.setChoices([]);
    this.emit({ type: 'tour-completed' });
  }

  private emit(event: TourEvent): void {
    for (const listener of this.listeners) {
      try {
        listener(event);
      } catch {
        /* listener errors must not break the tour */
      }
    }
  }
}
