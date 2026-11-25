/**
 * NOVA character system — shared types.
 *
 * All types are framework-free (no three.js, no DOM) except where a
 * three.js type is explicitly needed for transform data. The tour config
 * uses replaceable test fixtures; final narration scripts and coordinates
 * are injected by the owner.
 */

export type NovaAnimationName =
  | 'idle'
  | 'welcome'
  | 'walk'
  | 'stop'
  | 'turn'
  | 'explain'
  | 'point'
  | 'wait'
  | 'resume';

export interface NovaConfig {
  readonly scale: number;
  readonly walkSpeed: number;        // units per second
  readonly turnSpeed: number;        // radians per second
  readonly crossfadeDuration: number; // seconds
  readonly idleBobAmplitude: number;
  readonly idleBobSpeed: number;
}

export interface NovaPartTransform {
  readonly position: [number, number, number];
  readonly rotation: [number, number, number]; // Euler XYZ
  readonly scale: [number, number, number];
}

export interface NovaFrameTransforms {
  readonly body: NovaPartTransform;
  readonly head: NovaPartTransform;
  readonly leftUpperArm: NovaPartTransform;
  readonly rightUpperArm: NovaPartTransform;
  readonly leftLowerArm: NovaPartTransform;
  readonly rightLowerArm: NovaPartTransform;
  readonly leftHand: NovaPartTransform;
  readonly rightHand: NovaPartTransform;
  readonly leftUpperLeg: NovaPartTransform;
  readonly rightUpperLeg: NovaPartTransform;
  readonly leftLowerLeg: NovaPartTransform;
  readonly rightLowerLeg: NovaPartTransform;
  readonly leftFoot: NovaPartTransform;
  readonly rightFoot: NovaPartTransform;
}

export type TourStatus = 'idle' | 'playing' | 'paused' | 'completed' | 'exited';

export interface TourChoice {
  readonly id: string;
  readonly label: string;
  /** Action the choice triggers. */
  readonly action: 'open-example' | 'open-ai-world-studio' | 'return-tour';
  /** Example world id to open (action 'open-example'). */
  readonly exampleId?: string;
  /** Editable prompt pre-filled in AI World Studio (action 'open-ai-world-studio'). */
  readonly prompt?: string;
}

export interface TourDestination {
  readonly id: string;
  readonly label: string;
  /** NOVA's position at this stop. */
  readonly position: [number, number, number];
  /** Camera position for this stop. */
  readonly cameraPosition: [number, number, number];
  /** Camera look-at target for this stop. */
  readonly cameraTarget: [number, number, number];
  /** Animation NOVA plays when arriving. */
  readonly arrivalAnimation: NovaAnimationName;
  /** Narration text spoken at this stop. */
  readonly narration: string;
  /** Subtitle entries for this stop. */
  readonly subtitles: readonly SubtitleEntry[];
  /** Interactive choices offered at this stop. */
  readonly choices: readonly TourChoice[];
  /** Seconds before auto-advance (null = wait for user). */
  readonly autoAdvanceAfter?: number;
}

export interface SubtitleEntry {
  readonly text: string;
  readonly start: number; // seconds into narration
  readonly end: number;   // seconds into narration
}

export interface AudioCue {
  readonly destinationId: string;
  readonly narration: string;
  readonly subtitles: readonly SubtitleEntry[];
  readonly duration: number; // seconds
  readonly audioUrl: string | null; // null = not yet generated
}

export interface TourConfig {
  readonly destinations: readonly TourDestination[];
  readonly startDestinationId: string;
  readonly reducedMotion: boolean;
}

export interface TourState {
  readonly status: TourStatus;
  readonly currentIndex: number;
  readonly currentDestination: TourDestination | null;
  readonly isMuted: boolean;
  readonly showSubtitles: boolean;
  readonly progress: number; // 0..1
}

export interface TourEvent {
  readonly type: 'destination-changed' | 'status-changed' | 'subtitle-changed' | 'choice-selected' | 'tour-completed' | 'tour-exited';
  readonly destination?: TourDestination;
  readonly subtitle?: string | null;
  readonly choice?: TourChoice;
}

export interface TourListener {
  (event: TourEvent): void;
}

export interface IntegrationResult {
  readonly ok: boolean;
  readonly error?: string;
  readonly tourPreserved: boolean;
}

export interface EngineIntegration {
  /** Open an existing example world by id. */
  openExample(exampleId: string): Promise<IntegrationResult>;
  /** Open AI World Studio with a pre-filled editable prompt. */
  openAIWorldStudio(prompt: string): Promise<IntegrationResult>;
  /** Start a genuine world-generation request through the existing engine. */
  startGenerationRequest(prompt: string): Promise<IntegrationResult>;
  /** Return to HUMANOVA tour from an external experience. */
  returnToHumanoid(): Promise<IntegrationResult>;
  /** Preserve tour progress across external experiences. */
  preserveTourProgress(): void;
}
