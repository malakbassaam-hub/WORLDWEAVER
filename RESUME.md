# WORLDWEAVER recovery and continuation

Updated December 2, 2026. Workspace: `C:\Users\user\WORLDWEAVER-WORLDGEN-UX-1122`.
Active branch: `rescue/product-quality-v1`, based on `fb36fdf`.
The commit containing this file is the immediate recovery checkpoint. Obtain its
exact hash with `git log -1 --format=%H -- RESUME.md`; later entries below supersede
this initial snapshot. The user explicitly requested checkpointing and continued work.

## Continuation after checkpoint 0796701 (supersedes older status below)

The owner resumed the comprehensive mission and explicitly prioritized
Image-to-World. Approved studio and Alpine homepage must remain EXACTLY unchanged;
the rescue UI is an engineering harness, never a replacement product interface.

- Tilted Alpine background is fixed in inspected `sky-normal.png`: the SAME
  original HDR is sampled directly with Three's official equirect shader on a
  camera-centered backdrop (`rescue/src/background.ts`). Fresh-scene diagnostics
  reproduced the generated-cube failure at the same pose and a working horizontal
  view. Ground/lighting architecture is preserved. No replacement panorama is used.
- Image-to-World is implemented: local PNG/JPEG decode, 1024px preparation, preview
  and explicit Gemini submission. POST `/api/studio/image-world` reuses existing
  image validation and native closed SceneSpec controls. It rejects malformed/
  spoofed images, unsupported proposals and count mismatches. Only SHA-256/MIME
  provenance persists, never image bytes. New `reference` defaults null for old files.
- 70 focused tests pass (20.63s), including native image HTTP transport through a
  recorded upstream. An earlier overloaded run had three 5s timeouts; unchanged
  limits/assertions passed on rerun. Rescue TypeScript check also passes.
- `scripts/quality-image-review.mjs` PASSED 17 browser checks: real upload/preparation, recorded
  vision responses, coastal twelve-home and modern construction, future/return,
  persistence, JSON, modern GLB reimport, invalid/unsupported output and local-mode
  refusal. Results: `rescue/evidence/quality/image-review.json`. This is NOT live
  semantic vision verification. Coastal, modern and GLB reimport PNGs were inspected.
- Orange/Yellow were rewritten but need the image endpoint, sky fix and final
  verification/hash updates. Latest owner instruction: preserve original UI exactly.
- Next: implement genuine current-
  world transformation; finish production/A-D/workflow checks and handoff checkpoints.
  Live Gemini and actual owner GPU remain unavailable/unverified owner gates.

The old unfinished-background section below is historical and superseded by the
direct-panorama fix above. Do not restart its rejected workarounds.

## Authority and protected state

Preserve the approved original studio, homepage identity, and original Alpine sky.
Do not edit `C:\Users\user\WORLDWEAVER\WORLDWEAVER-URGENT-UX` (approved `cd4a42d`).
Stable rescue branch: `rescue/principal-stable-worlds`; verified engine `26cc1d1`,
handoff `fb36fdf`, foundation `3555746`. No rejected ProceduralTerrains integration.
No push, publication, deployment, purchases, secret output, or approved-studio
replacement. Public free asset downloads, local tests, isolated code and Git
checkpoints are authorized. No subagents were used.

Read root `AGENTS.md`, `rescue/ENGINEERING.md`, and `rescue/QUALITY.md`.
User briefs are attachments:
- `C:\Users\user\.codex\attachments\f52824a5-e0b8-4421-bfad-5a110ebbc938\Pasted text.txt`
- `C:\Users\user\.codex\attachments\a4fa0e48-37d8-4b56-988f-65a735cb84bd\Pasted text.txt`

## Completed implementation

1. Reproduced the twelve-house failure in an actual browser. Numeric `12 houses`
   became eight in the inherited lexicon; `twelve houses` became one. Evidence:
   `rescue/evidence/quality/before-count-trace.json` and before-coast PNGs.
2. Rescue-specific count extraction preserves numeric, written English and Arabic
   digit twelve independently of the old global planner. Up to twelve homes;
   over-capacity requests fail explicitly. Includes compound English over-limit
   numbers. Requested/instantiated counts, rejected placement attempts and actual
   architecture types are recorded in `root.userData.fulfillment`.
3. Replaced cone trees with instanced, seeded Quaternius Standard CC0 pines,
   broadleaf trees, ferns, flowering bushes, grass, flowers and rocks. Full native
   geometry, alpha-tested leaves, per-instance variation, clusters, slope/water/
   building/path avoidance and subtle wind. Models, original license, exact
   source URLs and hashes: `rescue/assets/quaternius`. Review PNG/measurements
   demonstrate actual models, not promotional images. Red autumn bush rejected.
4. Reused existing scene-kit gable, hip-villa and modern builders, retaining approved
   chalet/church builders and rescue courtyard. Actual geometry/proportion/roof/
   facade differences. Supports chalet, courtyard, coastal mix, cabin and modern.
   Palette and layout controls are part of validated SceneSpec v1; old files get
   missing layout/palette defaults. Modern estate spacing and woodland staggering
   differ from riverside placement. Coastal twelve homes occupy three connected
   streets with front-door paths, flower gardens and a real sand beach.
5. Lightweight moving PBR water uses two moving normal maps, directional ripple
   coloration, small surface waves, depth/shore opacity and environment lighting.
   Ground remains CPU-authored and undisplaced. Water and foliage update on a
   paced loop, pause when hidden, and have a user motion toggle.
6. Compared official Three Water2 locally, first in a small fixture and then in an
   actual village. The small fixture favored Water2 on completed-frame time despite
   extra draws. The actual village favored selected PBR water: after warmup about
   858–969 ms versus 959–1901 ms, 108 vs 232 calls and 458k vs 1.347M triangles.
   These are SwiftShader measurements with synchronous one-pixel readback, not
   hardware FPS. Latest benchmark code additionally waits for all material images;
   rerun it once to update evidence after that small harness refinement.
7. Native Gemini scene director: `rescue/scene-director.ts`, `director-plugin.ts`,
   POST `/api/studio/scene`. Closed JSON schema covers terrain, biome, architecture,
   count, church/bridge, layout, vegetation, water, palette, time and weather.
   Reuses server-only key/config and bounded retry helpers. No model JS. Rejects
   unsupported concepts, invalid output, mismatched explicit count, incompatible
   water/bridge controls, oversized input and cross-origin browser requests.
   No silent AI fallback. Static package supports local generation; Gemini requires
   the Node/Vite proxy. Both dev and preview configs mount the new plugin.
8. Quality selector: balanced and higher detail. Native balanced/high caps are
   105/165 trees times requested vegetation. Software WebGL has 55% of that cap,
   800-pixel canvas width and basic cached shadows, visibly labeled in runtime.
   Geometry/material disposal remains bounded. Export stays ordinary GLB plus
   editable world JSON. Custom water/wind shader animation is not exported to GLB.

## Test results and their limits

- 69 focused Vitest checks passed after count/architecture/director additions:
  `node node_modules/vitest/vitest.mjs run --config rescue/vitest.config.ts`.
  Includes ten seeds each for old chalets/courtyards and new coast/cabin/modern,
  real triangle ray intersections, full measured footprint support, overlap,
  parser fidelity/refusal, model validation and actual HTTP proxy transport with a
  recorded upstream fixture. Test credential is fake and never returned.
- All 37 browser workflow checks passed on development before the latest
  software-only optimization/background investigation. Includes navigation,
  bridge walking, ten rendered regenerations, bounded GPU geometry, future edits/
  return, save/reload, downloaded JSON import and GLB export/reimport/cleanup.
  A terrain empty-material-group export regression was found and fixed, with a
  dedicated regression assertion. Do not weaken these checks.
- Root and rescue TypeScript checks passed. Production package built successfully
  at 18.9 MiB selected assets before an experimental background fallback briefly
  increased it to 22.4 MiB. That fallback was removed from production source and
  package allowlist afterward; **dist-rescue currently needs rebuilding**.
- Four genuine prompt-generated worlds passed actual counts, grounding and framing:
  A eight chalets + church; B twelve coastal homes across three archetypes; C five
  timber cabins; D four modern residences. Inspect `rescue/evidence/quality/*png`.
  Water-only close captures at times 0/3 differ; actual automatic playback also
  changes rendered frames with foliage hidden, isolating water movement.
- `quality-director-review.mjs` passed: recorded native Gemini response constructs
  an audited twelve-home harbor with palette/fog, invalid response preserves it,
  higher-detail mode retains spec and grounding. This is NOT live Gemini.
- Live check reports no server credentials; no model call was made. Owner-only
  secure check: `node scripts/rescue-live-check.mjs`, then generate visually in
  Gemini mode. Never print, commit, screenshot or put keys in VITE variables.
- Actual forced-software performance is slow: latest A–D completed-frame samples
  approximately 1.5–2.5 seconds at 800px after software optimizations, versus
  2.1–4.7 seconds at 960px before. Counts roughly 464k–569k triangles, 56–117 calls.
  Native GPU performance and owner artistic acceptance remain unverified.
  Earlier `gl.finish()` timings were submission timings and cannot be claimed as
  completed GPU frames. Current harness uses `gl.readPixels` for synchronization.

## Unfinished work, highest priority first

1. **Finish elevated Alpine background investigation.** In an added elevated river
   capture at camera `(40,12,28)` looking at origin, the HDR background rendered as
   blue dotted strips/olive blocks, later solid olive. Normal opening and the
   verified street/bridge view display the approved mountain panorama correctly.
   Source HDR was decoded independently and is valid; `hdr-source.png` shows it.
   Hiding river retains the background issue, and setting scene.background=null
   removes it. Blurring HDR, creating a normal PNG of the exact panorama and
   removing the added camera film offset did not produce a correct elevated
   panorama. Those workarounds were reverted. Do not claim this is fixed.
   Current source uses original HDR background, no camera film offset. Isolate
   actual background texture/mapping, camera quaternion/projection and renderer
   cache in the failing pose. Inspect genuine PNGs; do not just mask an artifact.
2. Rebuild current production, then rerun full browser verification against 6189.
   Inspect GLB reimport screenshot and final A–D PNGs after final code changes.
   Run final water benchmark with the added full texture-readiness wait.
3. Refresh A–D evidence after any final camera/background fix. Ensure no screenshots
   from rejected experiments are presented as acceptance. Retain diagnostics as
   explicitly labeled evidence. Baseline/quality captures are currently mixed
   across revisions; latest JSON records exact specs/resolution/counts.
4. Rewrite `rescue/ORANGE_HANDOFF.md` and `rescue/YELLOW_INTEGRATION.md` for this
   branch, new native API/schema, builders, assets, animation loop, quality modes,
   software timing and export limitations. Their current text describes the prior
   stable rescue and is stale. Update ENGINEERING, QUALITY and SUBMISSION too.
5. Remove or archive unused diagnostic `hdr.rgb` (6 MiB), derived background PNG,
   ALPINE-BACKGROUND.json and `prepare-quality-background.mjs` from accepted runtime
   claims. They are experiments, not selected production dependencies.
6. Commit verified final code/evidence/handoffs and put exact hashes in the handoffs
   and this resume. Approved studio integration remains PREPARED, not performed.
7. Owner gates: live Gemini with existing credentials; actual laptop GPU response;
   visual acceptance before replacing approved studio. Do not publish or push.

## Exact next implementation step

First ensure the checkpoint exists, then run the targeted background isolation:

```
node scripts/quality-sky-isolate.mjs
```

The next code change should extend that diagnostic to log background texture
type/mapping/colorSpace plus camera quaternion/projection, hide the entire world,
and compare the same pose with a fresh camera and a fresh scene sharing only the
HDR texture. This distinguishes a camera/cache error from scene geometry or
driver behavior before changing production rendering again. Normal/street scenes
must retain the approved Alpine panorama.

## Commands and running services

Dev: http://127.0.0.1:6188/rescue/studio.html?lite
Production: http://127.0.0.1:6189/rescue/studio.html?lite
Preview was restarted with the new proxy as owned process 24380; confirm it is
still listening. POST /api/studio/scene on 6189 correctly returned honest 503
without credentials. The old preview PID 19368 was verified and replaced.

```
node node_modules/vite/bin/vite.js --config rescue/stable.vite.config.ts
node scripts/package-rescue.mjs
node node_modules/vite/bin/vite.js preview --config rescue/stable.vite.config.ts --port 6189 --strictPort
node scripts/verify-rescue.mjs http://127.0.0.1:6189/rescue/studio.html?lite
node scripts/quality-world-review.mjs
node scripts/quality-director-review.mjs
node scripts/quality-water-review.mjs
```

Use `npm.cmd`, not blocked npm.ps1. Use installed Playwright headless_shell;
ordinary Chrome channel hung in this environment. Run heavy tasks sequentially.
Shell tools may yield process sessions; poll them before depending on output.
Image inspection uses `view_image`. No Python executable is usable here.
Git metadata is shared outside writable root at `C:\Users\user\WORLDWEAVER\.git`;
Git add/commit require narrowly scoped sandbox escalation. Approved previously.
Background Start-Process must use WindowStyle Hidden. Process API Kill worked
for the owned preview; Stop-Process returned an internal NullReferenceException.

Official criteria reverified: https://kiroween.devpost.com/rules (five equally
weighted criteria; deadline Dec 4 14:00 PST = Dec 5 01:00 Riyadh). Existing Kiro
evidence is `.kiro` and `docs/submission/KIRO_EVIDENCE_PACK.md`. Do not attribute
this Codex work to Kiro, invent judging scores or claim submission readiness.
