# HUMANOVA Zone Integration (2026-11-29)

## What this covers

Five exhibition wings, ported from Kilo's `ux-sprint-1124` (commit `a80adcf`) into this
integration worktree and wired through one reusable adapter (`src/humanova/zoneAdapter.ts`)
instead of bespoke per-wing code:

| Zone | Source module (ported) | GLB asset |
|---|---|---|
| Entrance and Reception | `entrance-reception-environment.ts` | `hotel-lobby-reception.glb` |
| Courage Pavilion | `courage-hospital-environment.ts` | `hospital-room-grab3d.glb` |
| Sensory Sanctuary | `sensory-sanctuary-environment.ts` | `hotel_accessible_room.glb` |
| Discovery Gateway | `discovery-gallery-environment.ts` | `gallery-wall-7-frames.glb`, `gallery-plinth-400.glb` (x2) |
| The Possibility Lab | `possibility-lab-environment.ts` + 3 display pieces from `possibility-lab-premium.ts` | `mobile-phone-shop-interior.glb` |

Adaptive Living is intentionally NOT part of this adapter. It keeps its own, stronger
integration from the prior session: a real, editable, walkable engine `WorldSpec`, not
presentation-only GLB content.

## Architectural fact-finding (confirmed, not assumed)

- The `assets/humanova/environments/*.glb` files referenced by Kilo's environment modules **do
  not exist anywhere in the git history of `ux-sprint-1124`** (`git ls-tree` confirms this). They
  **do exist on disk, untracked, in Kilo's own worktree**
  (`C:\Users\user\WORLDWEAVER\WORLDWEAVER-URGENT-UX\assets\humanova\environments\`) — built but
  never committed. This resolved the apparent "missing asset" blocker from the previous session's
  report, which checked only the committed tree.
- These 8 files were copied into this worktree (`assets/humanova/environments/`,
  `assets/humanova/furniture/`) for integration and testing. **Copying, not generating or
  substituting**: no procedural geometry was used in place of a GLB that failed to load.

## Licensing — UNVERIFIED, must not reach public deployment as-is

Kilo's own documentation (`docs/handoff/humanova-integration-manifest.json`,
`docs/nova/ASSET_MANIFEST.md`) states a license only for the `adaptive_living_realistic`
furniture bucket ("All listed Innerscene GLBs are CC0 1.0; Poly Haven/Kenney-derived assets
retain CC0") and for the NOVA character asset (CC0 1.0 Universal). **No license statement exists,
anywhere in the repository or Kilo's worktree, for the eight `environments/*.glb` files used by
this integration.** Filenames suggest third-party marketplace or asset-site origin (e.g.
`hospital-room-grab3d.glb`, `gallery-plinth-400.glb`) that has not been independently confirmed
as CC0, free-to-use, or redistributable.

**Action required before any public build, demo recording, or submission:** the owner must
either (a) confirm and document the license of each of the eight environment GLBs, or (b) replace
them with confirmed-free assets, or (c) remove the affected zones from the public build. Until
one of those happens, these assets must be treated as **local-development-only** and must not
ship in a public deployment, a recorded demo, or the Kiroween submission build.

## What was actually fixed to make this work

1. **Collision gap**: `SceneRenderer.collectColliders()` only read entity-backed bindings, so
   presentation-only zone content (GLB rooms, procedural furniture) was invisible to Walk-mode
   collision — a visitor could walk through every wall. Added `addPresentationCollider()` /
   `removePresentationCollider()` and included them in `collectColliders()`.
2. **Reusable adapter**: `HumanovaZoneManager` (lazy build, placement offset, collider
   registration, lifecycle/dispose) replaces what would otherwise have been five near-identical,
   hand-wired integrations in `main.ts`.
3. **Possibility Lab scope correction applied during porting**: the ported version drops
   `possibility-lab-environment.ts`'s unused `setScreenInput`/`resetScreen` hooks and does not use
   `possibility-lab-premium.ts`'s `createCreateYourOwnWorldScreen` (a text-input prop for the
   cancelled embedded-generation feature). Only the rotating city and the three approved display
   pieces (Alpine Village, Crystal Kingdom, the exact existing intro generation text) are shown.

## Verification status (honest, as of session interruption)

- **Entrance and Reception**: confirmed working against real WebGL in a browser — GLB loads,
  camera enters and renders the actual room interior (sofa, floor, column visible in a captured
  screenshot), collider registration in place.
- **Courage Pavilion, Sensory Sanctuary, Discovery Gateway, The Possibility Lab**: GLB files are
  present and byte-identical to Kilo's source; the same code path that works for Entrance and
  Reception is used for all five. However, direct browser verification for these four was
  **not completed** before this session paused — intermittent test-harness timeouts (large GLB
  cold-fetch latency under SwiftShader software rendering, compounded by this session's own
  accumulated background-process load) prevented a clean screenshot-confirmed pass for each one
  individually before the work was paused for a product-direction change. Typecheck is clean and
  the same adapter code serves all five zones, so the specific risk is asset-size/load-time
  related, not an API or wiring defect — but this is not the same as a confirmed PASS.
- Do not report these four zones as visually verified until each one is confirmed with a fresh
  screenshot showing real GLB content (not the stale pre-walk overview, which is the specific
  failure mode observed once during diagnosis and attributed to test timing, not product code).
