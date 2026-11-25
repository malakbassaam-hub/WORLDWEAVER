/**
 * NOVA voice configuration.
 *
 * Maps Kokoro-82M voice IDs to audio file URLs. Audio files are placeholders
 * until the owner generates Kokoro-82M samples (see docs/nova/VOICE_EVALUATION.md).
 *
 * All audioUrl values are null until samples are generated and placed in
 * assets/audio/nova/. The tour gracefully handles missing audio (subtitles only).
 */

import type { AudioCue } from './novaTypes';

export const NOVA_TEST_SENTENCE =
  "What if the world could adapt to people, instead of people having to adapt to it? Welcome to HUMANOVA. I'm NOVA, and I'll be your guide through human possibilities.";

export const KOKORO_VOICES = ['af_heart', 'af_nova', 'af_bella', 'bf_emma'] as const;

export type KokoroVoice = (typeof KOKORO_VOICES)[number];

export interface VoiceCandidate {
  readonly voice: KokoroVoice;
  readonly audioUrl: string | null;
  readonly generated: boolean;
}

export const VOICE_CANDIDATES: readonly VoiceCandidate[] = [
  { voice: 'af_heart', audioUrl: null, generated: false },
  { voice: 'af_nova', audioUrl: null, generated: false },
  { voice: 'af_bella', audioUrl: null, generated: false },
  { voice: 'bf_emma', audioUrl: null, generated: false },
];

/** Returns the audio URL for a voice, or null if not yet generated. */
export function voiceAudioUrl(voice: KokoroVoice): string | null {
  const candidate = VOICE_CANDIDATES.find((v) => v.voice === voice);
  return candidate?.audioUrl ?? null;
}

/** Returns whether all voices have been generated. */
export function allVoicesGenerated(): boolean {
  return VOICE_CANDIDATES.every((v) => v.generated);
}

/** Updates a voice candidate's audio URL (called after owner generates samples). */
export function setVoiceAudio(voice: KokoroVoice, audioUrl: string): void {
  for (const c of VOICE_CANDIDATES) {
    if (c.voice === voice) {
      (c as { audioUrl: string; generated: boolean }).audioUrl = audioUrl;
      (c as { audioUrl: string; generated: boolean }).generated = true;
      break;
    }
  }
}

/** Builds an AudioCue from a tour destination, using the selected voice's audio file. */
export function buildAudioCue(
  destinationId: string,
  narration: string,
  subtitles: readonly { readonly text: string; readonly start: number; readonly end: number }[],
  selectedVoice: KokoroVoice,
): AudioCue {
  const duration =
    subtitles.length > 0 ? Math.max(...subtitles.map((s) => s.end)) : 5;
  return {
    destinationId,
    narration,
    subtitles,
    duration,
    audioUrl: voiceAudioUrl(selectedVoice),
  };
}
