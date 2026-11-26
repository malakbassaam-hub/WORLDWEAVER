/**
 * Character Provider contract (interface only; no character assets are integrated yet).
 *
 * A world spec may ask for people by semantic role. The orchestrator hands the requests to a provider; a provider
 * that has no legally verified realistic asset for a role returns `unavailable` with the reason, and the world is
 * built without that person. Nothing is substituted with a cartoon figure, and the UI never claims a character that
 * was not placed.
 *
 * Licensing of the candidate rigged characters (NOVA, "Claudia"/"Carla") is unresolved (see
 * assets/humanova/manifest.json `nova_licensing`); architecture work does not depend on it.
 */
export type CharacterRole =
  | 'elderly-person'
  | 'wheelchair-user'
  | 'adult-family-member'
  | 'child'
  | 'child-patient'
  | 'mother'
  | 'father'
  | 'doctor'
  | 'nurse'
  | 'visitor'
  | 'nova-guide';

export type CharacterPose = 'stand' | 'sit' | 'walk' | 'wave' | 'talk' | 'wheelchair';

export interface CharacterRequest {
  readonly id: string;
  readonly role: CharacterRole;
  readonly room: string;
  /** Position inside the room, metres from the room centre. */
  readonly dx: number;
  readonly dz: number;
  /** Facing, radians about +y (0 faces south, +z). */
  readonly yaw: number;
  readonly pose: CharacterPose;
  /** Real height in metres; the provider scales its asset to it. */
  readonly heightM?: number;
  readonly name?: string;
}

export interface PlacedCharacter {
  readonly request: CharacterRequest;
  /** Resolved asset id (a licensed GLB with a rig), once a provider supplies one. */
  readonly assetId: string;
  /** Names of animation clips available for the pose. */
  readonly clips: readonly string[];
  readonly license: string;
  readonly sourceUrl: string;
}

export type CharacterResolution = { readonly ok: true; readonly character: PlacedCharacter } | { readonly ok: false; readonly reason: string };

export interface CharacterProvider {
  readonly id: string;
  resolve(request: CharacterRequest): CharacterResolution;
}

/** The provider used today: no verified asset exists for any role. */
export const noCharacterProvider: CharacterProvider = {
  id: 'none',
  resolve(request) {
    return { ok: false, reason: `No legally verified realistic character asset is integrated for the role "${request.role}".` };
  },
};
