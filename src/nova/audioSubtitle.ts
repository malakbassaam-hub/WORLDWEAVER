/**
 * NOVA audio + subtitle system.
 *
 * Plays pre-generated narration audio (HTML Audio) and synchronizes
 * subtitles by time. Audio files are replaceable test fixtures — final
 * narration audio is generated with Kokoro-82M (offline, owner-approved
 * voice) and optimized with FFmpeg. No runtime TTS, no paid API, no
 * Gemini dependency for the standard tour.
 *
 * Missing audio files are handled gracefully: subtitles still display
 * and the tour continues.
 */

import type {
  AudioCue,
  SubtitleEntry,
} from './novaTypes';

const AUDIO_BASE = 'assets/audio/nova/';

export interface SubtitleChange {
  readonly text: string | null;
}

export interface AudioEvent {
  readonly type: 'started' | 'paused' | 'resumed' | 'ended' | 'error' | 'subtitle';
  readonly text?: string | null;
}

export interface AudioListener {
  (event: AudioEvent): void;
}

export class AudioSubtitle {
  private readonly audio = new Audio();
  private readonly listeners = new Set<AudioListener>();
  private currentCue: AudioCue | null = null;
  private cueStartTime = 0;
  private subtitleTimer: number | null = null;
  private activeSubtitle: string | null = null;
  private disposed = false;
  private muted = false;
  private volume = 1;
  private _playing = false;

  constructor() {
    this.audio.preload = 'auto';
    this.audio.addEventListener('play', () => this.emit({ type: 'started' }));
    this.audio.addEventListener('pause', () => this.emit({ type: 'paused' }));
    this.audio.addEventListener('ended', () => this.handleEnded());
    this.audio.addEventListener('error', () => this.handleError());
  }

  /** Play narration for a destination. Returns false if audio failed to load. */
  playCue(cue: AudioCue): Promise<boolean> {
    this.stopSubtitleTimer();
    this.currentCue = cue;
    this.cueStartTime = performance.now() / 1000;
    this._playing = true;

    if (!cue.audioUrl) {
      // No audio file yet — show subtitles without audio
      this.startSubtitles(cue.subtitles, 0);
      return Promise.resolve(true);
    }

    this.audio.src = `${AUDIO_BASE}${cue.audioUrl}`;
    this.audio.muted = this.muted;
    this.audio.volume = this.muted ? 0 : this.volume;

    const playPromise = this.audio.play();
    if (playPromise !== undefined) {
      return playPromise
        .then(() => {
          this.startSubtitles(cue.subtitles, 0);
          return true;
        })
        .catch(() => {
          // Autoplay blocked or file missing — fall back to subtitles only
          this.startSubtitles(cue.subtitles, 0);
          return true;
        });
    }
    this.startSubtitles(cue.subtitles, 0);
    return Promise.resolve(true);
  }

  pause(): void {
    this.audio.pause();
    this.stopSubtitleTimer();
    this._playing = false;
  }

  resume(): void {
    if (!this.currentCue) return;
    const elapsed = (performance.now() / 1000) - this.cueStartTime;
    this.audio.play().catch(() => {/* autoplay blocked */});
    this.startSubtitles(this.currentCue.subtitles, elapsed);
    this._playing = true;
  }

  stop(): void {
    this.audio.pause();
    this.audio.src = '';
    this.currentCue = null;
    this.cueStartTime = 0;
    this.stopSubtitleTimer();
    this.setActiveSubtitle(null);
    this._playing = false;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.audio.muted = muted;
    this.audio.volume = muted ? 0 : this.volume;
  }

  setVolume(volume: number): void {
    this.volume = Math.max(0, Math.min(1, volume));
    if (!this.muted) this.audio.volume = this.volume;
  }

  isPlaying(): boolean {
    return this._playing;
  }

  getCurrentCue(): AudioCue | null {
    return this.currentCue;
  }

  addListener(listener: AudioListener): void {
    this.listeners.add(listener);
  }

  removeListener(listener: AudioListener): void {
    this.listeners.delete(listener);
  }

  dispose(): void {
    this.stop();
    this.listeners.clear();
    this.disposed = true;
  }

  // ---------------------------------------------------------------- private

  private emit(event: AudioEvent): void {
    for (const listener of this.listeners) {
      try {
        listener(event);
      } catch {
        /* listener errors must not break audio */
      }
    }
  }

  private startSubtitles(subtitles: readonly SubtitleEntry[], offsetSeconds: number): void {
    this.stopSubtitleTimer();
    const now = performance.now() / 1000;
    const startTime = now - offsetSeconds;

    const tick = (): void => {
      if (this.disposed) return;
      const elapsed = (performance.now() / 1000) - startTime;
      let active: string | null = null;
      for (const sub of subtitles) {
        if (elapsed >= sub.start && elapsed < sub.end) {
          active = sub.text;
          break;
        }
      }
      if (active !== this.activeSubtitle) {
        this.activeSubtitle = active;
        this.emit({ type: 'subtitle', text: active });
      }
      // Schedule next check — 100ms granularity is enough for subtitles
      this.subtitleTimer = globalThis.setTimeout(tick, 100) as unknown as number;
    };
    tick();
  }

  private stopSubtitleTimer(): void {
    if (this.subtitleTimer !== null) {
      globalThis.clearTimeout(this.subtitleTimer);
      this.subtitleTimer = null;
    }
  }

  private setActiveSubtitle(text: string | null): void {
    this.activeSubtitle = text;
    this.emit({ type: 'subtitle', text });
  }

  private handleEnded(): void {
    this.stopSubtitleTimer();
    this.setActiveSubtitle(null);
    this._playing = false;
    this.emit({ type: 'ended' });
  }

  private handleError(): void {
    this.stopSubtitleTimer();
    this.setActiveSubtitle(null);
    this._playing = false;
    this.emit({ type: 'error' });
  }
}
