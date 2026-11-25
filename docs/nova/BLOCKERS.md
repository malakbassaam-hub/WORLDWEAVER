# HUMANOVA / NOVA — Remaining Blockers & Owner Actions

## Critical path (must be resolved before production)

### 1. NOVA final 3D character
**Status:** BLOCKED — temporary procedural rig only

The current NOVA character is a procedurally-built rig from Three.js primitives
(`src/nova/novaArchetype.ts`). It is explicitly labeled as temporary and suitable
for technical validation only. It does NOT match the approved visual identity.

**Owner action:** Source a free, legally usable, rigged 3D female character:
- Adobe Mixamo (free with Adobe account — requires login)
- Quaternius Universal Animation Library (CC0, no login)
- Sketchfab free downloadable models (check individual licenses)

Prepare in Blender: match the NOVA visual specification (ivory blouse, gray
trousers, brown boots, low bun, name badge, wristwatch). Export as GLTF.

Replace `src/nova/novaArchetype.ts` with a GLTFLoader-based loader. Update
`NovaController` to drive an `AnimationMixer` instead of procedural part
transforms.

### 2. Voice samples
**Status:** BLOCKED — no audio generated

Kokoro-82M evaluation requires:
- Python 3.10+ with `torch` (not installed)
- Kokoro-82M model weights (not downloaded)
- FFmpeg for audio optimization (not installed)

None of these are present in the workspace. No audio samples have been generated.

**Owner action:**
1. Install Python, `torch`, FFmpeg
2. Download Kokoro-82M from Hugging Face (hexgrad/Kokoro-82M)
3. Generate samples for af_heart, af_nova, af_bella, bf_emma using the test
   sentence in `docs/nova/VOICE_EVALUATION.md`
4. Optimize with FFmpeg (44.1 kHz, mono, 128 kbps)
5. Place in `assets/audio/nova/` with voice-ID filenames
6. Update `src/nova/voiceConfig.ts` with audio URLs
7. **Owner must listen and approve the final voice**

### 3. Engine integration
**Status:** STUB — engine agent must implement

`src/nova/integration.ts` contains a stub `HumanoidIntegration` class. The
engine agent must replace the method bodies with real engine calls:
- `openExample` → load example world
- `openAIWorldStudio` → open AI World Studio with editable prompt
- `startGenerationRequest` → genuine generation via `/api/director`
- `returnToHumanoid` → restore tour context
- `preserveTourProgress` → snapshot tour state

### 4. Visual approval
**Status:** PENDING

Owner must verify NOVA's appearance against the approved reference image at
`C:\Users\user\HUMANOVA-REFERENCES\01-NOVA\NOVA-APPROVED.png` before the final
character is accepted.

## Non-blocking (nice to have)

| Item | Status | Notes |
|---|---|---|
| FFmpeg | Not installed | Needed for audio optimization |
| Python/torch | Not installed | Needed for Kokoro-82M local inference |
| Browser tests | Not run | WebGL not available in this environment; vertical slice tested in Node |
| GLTFLoader | Not imported | three.js `GLTFLoader` available via `three/examples/jsm` |

## What is complete (do not repeat)

- Animation controller: idle, welcome, walk, stop, turn, explain, point, wait, resume with crossfades
- Guided tour: 9 destinations, play/pause/resume/skip/replay/exit, prev/next, mute/subtitles, camera transitions, reduced motion
- Voice configuration: 4 Kokoro-82M candidates, test sentence, placeholder audio URLs
- Audio/subtitle system: HTML Audio playback, time-synced subtitles, graceful missing-audio fallback
- Engine integration contract: `EngineIntegration` interface + stub
- Vertical slice: full flow tested (welcome → walk → stop → turn → explain → choices)
- Unit tests: 33 tests, all passing
- Typecheck: clean
- Full test suite: 742 tests, all passing (no regressions)
