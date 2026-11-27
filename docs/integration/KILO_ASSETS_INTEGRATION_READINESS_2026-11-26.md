# Integration readiness for Kilo's incoming deliverables, 2026-11-26

Priority 7 of the intelligent-engine sprint. Prepared on `integration/quality-gate-1125`
(worktree `WORLDWEAVER-WORLDGEN-UX-1122`), read-only against every worktree checked. **Nothing
was merged, rebased or reset. No Kilo worktree was modified.**

## Scope

This is a readiness PLAN, not an integration report: none of the listed deliverables (human
character models, Kokoro audio, optimized assets, manifests, a capture interface, tour anchors,
HumanLens UI improvements, Possibility Lab interfaces) were found in any checked worktree as of
this writing. A read-only scan of Kilo's most recently active worktree
(`feature/premium-studio-ux-1121`, tip `5cd256e`, and its ancestors back through
`feature/camera-cinematic-1121` and `feature/cinematic-webgl-1121`) and a repo-wide filename
search for `kokoro`, `capture`, `tour`, `manifest`, `humanLens` and `possibility-lab` outside
`node_modules` found none of these items yet. This document exists so that whenever any of them
arrives, there is already an agreed process and a concrete checklist, rather than an ad-hoc
decision made under time pressure.

## Ownership reminder (tech.md, unchanged by this document)

- `src/render/**` (including renderer tests): Kilo's. Kiro does not edit these files.
- Everything else (`src/core/**`, `src/director/**`, `server/**`, `src/ui/**`, `src/main.ts`,
  tests outside `src/render/`, configuration, packages, docs, steering): Kiro's. Kilo proposes
  changes to `src/ui/shell.ts` and `src/main.ts` through review.
- Work arrives through branches and reviewed merges only, never by editing the other agent's
  worktree. Nothing merges into `main` without Malak's approval.

## Per-deliverable readiness criteria

### 1. Human character models

| Check | Why it matters | Where it would land |
|---|---|---|
| Model format and licence confirmed (glTF/GLB, licence compatible with MIT + Kiroween submission rules) | The existing catalog (`src/scenekit/catalog.ts`) already distinguishes `kind: 'glb'` (licensed models under `public/assets/photoreal/models`) from `kind: 'procedural'`; a new licensed model follows the same `glb()` helper pattern | `src/scenekit/catalog.ts` (new `glb()` entries), `public/assets/photoreal/models/` (Kilo's asset drop), render archetype registration in `src/render/engine-archetypes.ts` (Kilo's) |
| Footprint/height metrics measured, not guessed | `footprintFromMetrics()` already reads from `ASSET_SIZES` (`src/scenekit/metrics.ts`); a new model needs a real entry there or the coordinator will reserve the wrong floor space | `src/scenekit/metrics.ts` |
| A `CharacterProvider` resolves it (currently `noCharacterProvider`, `src/engine/characters.ts`, resolves nothing) | `product.md §3` (Living Characters) and `src/core/extensions.ts`'s `CharacterMemoryStore` interface are PLANNED; a real model needs a real provider before `spec.characters` does anything visible | `src/engine/characters.ts` (Kiro-owned) |
| No character asset replaces or is confused with the Possibility Lab's `tech-desk`/`circular-platform` procedural models (different system, different room type) | Keep the two features from silently colliding in the catalog's room/tag space | `src/scenekit/catalog.ts` |

### 2. Kokoro audio (voice)

| Check | Why it matters | Where it would land |
|---|---|---|
| `docs/nova/VOICE_EVALUATION.md` reviewed for prior findings before wiring anything new | A voice evaluation document already exists in this repo; duplicate work must be avoided | read first |
| Audio never autoplays without a user gesture, and has a mute/volume control | Browser autoplay policies and basic UX; must not block or warn in the console | `src/ui/**` (Kiro-owned) for the control; wherever Kilo's playback hook lands in `src/render/**` for the actual audio node |
| No network call for voice synthesis at runtime (Kokoro is a local/offline TTS model family; if it needs a server call, it must go through a proxy with the same key-isolation rules as Gemini) | `tech.md`'s "No secrets in client code" and "zero budget" rules apply to any new network surface exactly as they do to Gemini | `server/**` if a proxy is needed; `src/director/safety.test.ts`-style enumeration test to confirm the browser only calls known endpoints |
| Audio asset size budget agreed (this project already tracks bundle size; `vite.config.ts`'s `chunkSizeWarningLimit: 900` exists for a reason) | Avoid silently doubling load time | build output review before merge |

### 3. Optimized assets (presumably reduced-poly/compressed versions of existing models)

| Check | Why it matters | Where it would land |
|---|---||---|
| Confirm the optimized asset renders identically in silhouette/branding-relevant detail (a side-by-side screenshot, not just a file-size diff) | A "optimized" asset that visibly degrades the Luminous Night aesthetic is a regression even if it is faster | manual review, ideally with a HumanLens fixture-mode comparison once that pipeline exists for this purpose |
| `ASSET_SIZES` metrics (`src/scenekit/metrics.ts`) re-measured if the optimized model's real-world dimensions differ at all from the original | A silent dimension change shifts every footprint the coordinator reserves | `src/scenekit/metrics.ts` |
| Old model id is not removed while any shipped `ScenePlan`/`WorldSpec` fixture still references it (would break existing tests silently) | `src/engine/acceptance.test.ts`, `src/engine/semanticPlacement.test.ts`, and the worldgen fixtures all pin specific asset ids | grep for the asset id across `src/**/*.test.ts` before removing anything |

### 4. Capture interface (image capture for HumanLens)

**This is the single most load-bearing incoming item: it unblocks the entire live HumanLens
session plan (`docs/HUMANLENS_LIVE_SESSION_PREP.md`) and the orchestrator's real usefulness.**

| Check | Why it matters | Where it would land |
|---|---|---|
| Matches the `CaptureProvider` function signature exactly (`src/director/humanlensOrchestrator.ts`) | The orchestrator is already built and tested against this exact contract; a mismatched signature means a wrapper is needed, not a redesign | Kilo implements in `src/render/**`; the function is then passed into `runHumanLensReview({ capture: ... })` from wherever the UI wires it up (`src/ui/**` or `src/main.ts`, Kiro-owned) |
| Returns PNG or JPEG, base64, NO `data:` prefix | `server/director/humanlens.ts`'s request validation checks this exactly; a `data:` prefix or a different encoding fails validation, not silently | contract doc: `docs/engine/HUMANLENS_CAPTURE_HANDOFF.md` |
| Stays under 2 MB per image, honors the 3-image cap | Same validation; exceeding it is a clean rejection, not a crash, but it does mean no review happens | same |
| Honors `AbortSignal` promptly (resolves `{ ok: false, reason: 'cancelled' }`, does not hang) | The orchestrator's cancellation test (`humanlensOrchestrator.test.ts`) assumes this; a capture that ignores the signal would hang a cancelled review | same |
| Confirms `worldId` matches what it is about to screenshot | Defends against a stale renderer still showing a previous world; silently screenshotting the wrong world would produce a review that looks plausible but is about nothing real | same |
| A capture failure (WebGL context lost, renderer not ready) returns `{ ok: false, reason }`, never a fabricated/placeholder image | The orchestrator trusts this: it reports `degraded: true` on `ok: false`, which is the whole point of the honesty rule in this sprint's instructions | same |

**Suggested first integration step once this exists:** run ONE fixture-free `runHumanLensReview()`
call with the real capture function but still a FIXTURE `request` function (reusing the pattern in
`humanlensOrchestrator.test.ts`), to confirm the capture→image→body-building path works before
spending a live Gemini call on it.

**Update, 2026-11-27 (commit `af6f60f`):** a capture implementation now exists, but NOT from
Kilo — Kiro built `src/director/humanlensCaptureAdapter.ts` against a minimal typed
`CaptureRenderer` interface (3 new additive public methods on `SceneRenderer.ts`:
`getCameraState`, `setCameraState`, `getSceneBounds`), verified once with real WebGL/Canvas2D
(`tests/e2e/humanlens-capture.spec.ts`, 3/3 passed). If Kilo's own capture interface still arrives
separately, reconcile the two rather than keeping both: compare against this adapter's interface
and either adopt Kilo's version through it (if `SceneRenderer`'s shape changes to match) or
retire this one in Kilo's favour — do not let two competing capture implementations coexist.
HumanLens live visual-review quality itself is now the only remaining blocker on this item (see
`docs/HUMANLENS_LIVE_SESSION_PREP.md`, ready to run — scene generation live-Gemini acceptance was
confirmed by the owner on 2026-11-27, see `docs/CHECKPOINT_2026-11-27.md`).

### 5. Tour anchors

| Check | Why it matters | Where it would land |
|---|---|---|
| Confirm what "tour" refers to in this sprint's context (no existing code in this repo uses the term `tour` outside this document) — likely a guided-camera-path feature, but this needs confirmation before any contract is written | Avoid building against a guessed contract | ask before designing |
| If it is camera-path data: confirm whether anchors are per-room, per-entity, or free-floating world coordinates, since engine worlds (`src/engine/**`) and the showcase Crystal Kingdom world have different addressing (`EntityId` vs. room-local coordinates vs. world coordinates) | A camera-path contract designed against the wrong addressing scheme would need rework | `src/engine/worldQuery.ts` already has `roomAt`/`roomsOf` if room-anchored; `EntityId` lookups if entity-anchored |

**Update, 2026-11-27:** likely answered. The owner approved a "Guided Walk Experience" backlog
item the same day (`docs/CHECKPOINT_2026-11-27.md`) that automatically navigates a generated
world's actual layout, visiting meaningful rooms/viewpoints, with collision-aware path planning,
pause/resume/replay/exit, generalized to any generated world (explicitly not hardcoded to
HUMANOVA). This is almost certainly what "tour anchors" refers to. Not implemented yet; when work
starts, confirm with the owner that this reconciles the two, rather than building two separate
guided-navigation systems.

### 6. HumanLens UI improvements

| Check | Why it matters | Where it would land |
|---|---|---|
| Confirm the improved UI still satisfies the `ProgressSink` structural interface (`start`, `completePhase`, `setPhaseProgress`, `addFinding`, `applyRepair`, `error`, `complete`) | The orchestrator is already tested against this exact structural contract via `humanlensProgressAdapter.test.ts`; any method rename or signature change breaks that proof silently unless the test is updated alongside it | `src/director/humanlensOrchestrator.ts`'s `ProgressSink`, `src/director/humanlensProgressAdapter.test.ts` |
| A "ready"/"complete" UI state must never be shown when `degraded: true` was passed to `complete()` | This sprint's explicit, repeated instruction: never let a final event falsely mark an unavailable review as successful. The orchestrator already always passes an honest `degraded` value; a UI improvement must not special-case that away for a "nicer" always-green completion state | `src/ui/humanLensProgress.ts` (Kilo's, vendored) |

### 7. Possibility Lab interfaces

| Check | Why it matters | Where it would land |
|---|---|---|
| Any new Possibility Lab room content follows the existing `rooms: ['possibility-lab']` catalog pattern (`src/scenekit/catalog.ts`), not a separate, parallel room-type system | Consistency with how every other room type (including this sprint's new `lab` research-lab type) is expressed | `src/scenekit/catalog.ts` |
| Confirm no naming collision between "Possibility Lab" (Kilo's Parallel-Futures-related room, existing room type `possibility-lab`) and this sprint's new `lab` (research/science laboratory) room type — they are intentionally two different things, and any new interface work should use the existing `possibility-lab` id, never `lab` | A silent id collision would corrupt both features' room assignment | verified already: this sprint's new `lab` type and its assets (`office-desk`, `medical-monitor`, etc. with `rooms: ['lab']`) never reference `possibility-lab`, confirmed by this document's author |

## General integration sequence for any of the above

1. Kilo pushes to its own branch; Kiro never edits Kilo's worktree directly.
2. Before any merge: `git merge-tree --write-tree <kiro-tip> <kilo-tip>` (dry run, no working
   tree change) to find textual conflicts, exactly as `INTEGRATION_READINESS_2026-11-21.md`
   already did for the camera/persistence merge.
3. File-ownership conflicts (anything inside `src/render/**`) are Kilo's to resolve; anything
   outside it is Kiro's; neither resolves inside the other's area.
4. Full gate before any merge is proposed: `npm run typecheck`, `npm test` (full suite, expect
   the now-bounded-concurrency full suite to pass cleanly per the Priority 6 fix), `npm run
   build` + secret scan, and (if Playwright is running for this integration) the existing
   browser suites, never run at the same time as another agent's browser suite (WW-029).
5. Malak's explicit approval before anything reaches `main`.

## Status

**BLOCKED on Kilo's actual delivery of any of the seven items above.** Nothing in this document
should be read as claiming any of these exist yet; it is the agreed checklist for when they do.
