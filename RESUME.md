# WORLDWEAVER — resume from the verified product-quality engine

## ACTIVE final integration sprint (supersedes prior handoff-only gate)

Owner brief: c7b64047-142b-4b90-b235-3ee1a5a02dd8/Pasted text.txt.
Branch **final/integrated-studio**, from 15f282d. Owner now explicitly authorizes
integration while preserving original visuals. The approved workspace remains
untouched. Product copy: **http://127.0.0.1:6190/product/studio.html**.
Read product/SPRINT.md first. The earlier rescue record below is historical.

Owner started scripts/start-worldweaver.mjs with a hidden key prompt; server 6190
has live Gemini 3.5 Flash-Lite. ACTUAL text and image API calls passed (safe reports
in product/evidence/live-*-baseline.json). No key was read/printed/stored by the
agent. Older server ports were ECONNREFUSED. Sandbox outbound EACCES was separated
from provider availability (owner-context unauthenticated HTTPS reached Google
with 403). This is not merely a missing-key diagnosis.

Implemented: adjective-tolerant and Arabic counts; distinct villa catalog with
interlocking wings, pools/pergolas/glazing; landscaped borders/curved paths; closed
gardens controls through spec/director/transforms; readable transport failures;
HTTPS proxy-origin compatibility; approved studio HTML and six exact source
copies with a narrow frame hook and shared scene/camera/renderer; 46 byte-identical
approved homepage assets isolated from rescue assets. 101 unit checks PASS;
product TypeScript PASS; actual approved-interface smoke created six villas and
12 garden borders without asset/browser errors. Screenshots inspected. A clipped
generated composer was found and fixed; final corrected UI review is pending.

Exact next steps: integrated browser acceptance of four worlds, LIVE Arabic and
two different image-only inputs, in-place lighting transform, Futures, gallery/
reload/JSON/GLB import/export, original-homepage visual regression and featured
castle. Then package production Node/static assets, update README/submission
materials, and checkpoint. Castle reuses ORIGINAL Crystal Kingdom data and
SceneRenderer geometry; never claim it is image-generated. Tropical remains
unsupported. Never overwrite the approved workspace or publicly deploy/push/
submit without owner authorization.

## Preserved earlier engine record

Updated December 2, 2026. Workspace:
`C:\Users\user\WORLDWEAVER-WORLDGEN-UX-1122`.
Branch: `rescue/product-quality-v1`.

Verified recovery commits: `0796701` (initial quality work and recovery record),
`4ac87ed` (tilted Alpine background fix and Image-to-World adapter).
Checkpoint `dffba94` preserves transformations, forest LOD, composition,
persistence fixes and river coverage/depth (82 unit checks). `72c8470` preserves
native GPU verification, sky tuning and complete recorded workflow evidence.
Final verified engine/evidence checkpoint: **`e94e5ff`**. Native GPU backpressure
is bounded: ~30 balanced / ~29.7 high frames/s, no long queue; 40 native browser
checks, final A-D, root/rescue TypeScript and full acceptance manifest pass.
The later documentation checkpoint names this exact engine. Read Git log/status
for the latest handoff commit. Approved workspace is untouched.
Use `git log -1 --format=%H` and `git status --short` before continuing.

## Nonnegotiable protection

The approved ORIGINAL studio is a separate repository/workspace:
`C:\Users\user\WORLDWEAVER\WORLDWEAVER-URGENT-UX`.
Its approved HEAD is `cd4a42d`. A read-only owner-context Git check confirmed HEAD
still equals that checkpoint and ALL tracked files have zero differences, including
both studio preview HTML entries and src/photoreal/main.ts. Existing untracked
files were left untouched; the audit lists them. We have not edited that workspace.
Preserve its interface and Alpine Village homepage EXACTLY.

The rescue studio is ONLY an engineering harness. Do not transplant its UI into
the product or overwrite the approved studio before owner visual acceptance.
No push, publication, deployment, purchases or secret exposure is authorized.
Free public resources, local tests, isolated implementation and Git checkpoints
are authorized. No subagents or external messages were used.

Stable rescue recovery: branch `rescue/principal-stable-worlds`, engine `26cc1d1`,
handoff `fb36fdf`, foundation `3555746`. Preserve the exact CPU terrain sampler,
full-footprint support, collision/clearance, atomic regeneration and portability.
Never restore the rejected ProceduralTerrains runtime integration.

Read root AGENTS.md and rescue/ENGINEERING.md. Full owner briefs are attachments:
- `C:\Users\user\.codex\attachments\f52824a5-e0b8-4421-bfad-5a110ebbc938\Pasted text.txt`
- `C:\Users\user\.codex\attachments\a4fa0e48-37d8-4b56-988f-65a735cb84bd\Pasted text.txt`

## Current verification — actual evidence, no inferred PASS

| Check | Result | Evidence |
|---|---|---|
| Focused tests, current geometry/catalog/proxy/transform controls | **82 passed, 0 failed** | rescue/evidence/quality/unit-verification.json |
| Root TypeScript | Passed | node --max-old-space-size=1024 node_modules/typescript/bin/tsc --noEmit |
| Rescue TypeScript + production package | Passed | scripts/package-rescue.mjs; 53 licensed files, 19.2 MiB; JS 846.84 kB / gzip 228.01 kB |
| Packaged browser journey | **40 checks passed**, production Intel D3D11 | rescue/evidence/browser-verification.json |
| Real image upload/render/persistence/export workflow | **17 checks passed**, production Intel D3D11 | rescue/evidence/quality/image-review.json |
| Current-world transformation workflow | **14 checks passed**, production Intel D3D11 | rescue/evidence/quality/transform-review.json |
| Four required world types | Counts, grounding/framing and fixed-camera river/sea motion passed; native PNGs inspected | rescue/evidence/quality/world-review.json and A-D PNGs |
| Native GPU performance | Two fixtures ~30 balanced / ~29.7 high normal frames/s including GPU flush; ~33 ms intervals, final flush 13-26 ms | performance-before/final/high.json |
| Denser forest comparison | Visually inspected before/after/near; 765 far trees and native close promotions | forest-stand-review.json / forest-stand-*.png |
| Live text and image Gemini | **BLOCKED: no configured server credentials; no model calls made** | live-text-check.json / live-image-check.json |
| Approved original studio | HEAD cd4a42d; source/entry comparison exit code 0; existing untracked files left untouched | quality/approved-studio-check.json |

The image and AI patch tests use explicitly RECORDED upstream/model responses.
They prove upload, validated controls, real geometry and workflow, NOT live semantic
vision/model quality. Intel UHD via ANGLE Direct3D11 is now measured in the actual
application. Set WW_BROWSER_GPU=d3d11 for review scripts. Headless render cadence,
completed readback timings and owner physical-display acceptance are different
claims. The last still requires owner review. Read gpu-probe.json and QUALITY.md.

Earlier full test runs had default 5-second timeouts during memory/scheduling
stalls, without geometry assertion failures. All original assertions/deadlines
were retained. Running Node with --max-old-space-size=1024 produced the complete
82-test PASS. Do not weaken checks or present the earlier timeouts as green.

## Implemented product capabilities

### Prompt fidelity and architecture

The twelve-house bug was reproduced in an actual browser: inherited numeric
counts were clamped to eight; English twelve was unrecognized and became one.
The rescue boundary preserves numeric/written English counts and Arabic digits;
requests above twelve fail explicitly. It does not change the old global planner.

SceneSpec v1 controls seed; alpine/temperate/coastal; valley/hills/coast; five
architecture families; 0-12 homes plus optional church; river/sea/none and bridge;
vegetation density; time/fog; four layouts and four facade palettes. Older files
receive missing layout/palette/reference defaults; unknown fields/versions and
invalid or incompatible values are rejected.

Actual catalog geometry: approved Alpine chalets/church; Mediterranean courtyard;
coastal gable/hip/colonnaded mix; one-storey timber cabins; modern flat-roof
pavilions/residences. Seeded dimensions, storeys, roofs, facades and porches vary.
This is not recoloring the Alpine house. Existing root scene-kit builders are
reused. Root approved source files remain untouched.

Homes are placed on pads sized from measured complete bounds, including eaves
and balconies. Rejections and requested/instantiated counts/archetypes are stored
in root.userData.fulfillment. Coastal twelve homes use three connected streets.
A real wooden shoreline boardwalk joins them, and an optional coastal church now
has a connected lateral path. No silent dropped objects.

### Terrain, navigation, export and lifecycle

HeightField's grid triangles are the rendered ground and independent raycaster
checks agree. No GPU displacement of ground. Pads flatten whole measured support
areas; camera sampling, physics and paths use the same coordinates. Bridge walking
uses the actual deck. Audit now checks finite instance matrices as well as terrain,
geometry, support and building overlaps. Candidate audit includes vegetation.

New worlds replace old ones atomically after validation/planting/audit. Shared
asset caches persist; owned geometry, instance buffers and private materials are
disposed. Ten rendered seeds remain bounded in GPU geometry. GLB reimport cleanup
is checked. Editable portable JSON retains specs and optional original; GLB is a
static ordinary scene asset. Water/wind/cloud shader animation is not exported.

Fixed two concrete persistence races with browser regressions:
- Saving preflights the existing 1 MB collection limit before writing, so an
  oversized next entry cannot make previous saves unreadable.
- Async GLB export captures its requested world and awaits that root's textures;
  regeneration during export cannot substitute a different world/filename seed.

### Professional vegetation and bounded forest LOD

Quaternius Stylized Nature MegaKit Standard CC0 models replace primitive cones:
branched pines, broadleaf trees, ferns, flowering shrubs, grass, flowers and rocks.
Native source provenance/license/hashes are in rescue/assets/quaternius. The red
comparison bush and older failed candidates are not selected runtime vegetation.
Native GLB signed/normalized attributes are converted to Float32 before baking
transforms, preventing quantization/scale damage. Placement is deterministic,
clustered, slope-aware and avoids water/buildings/paths. Roots anchor to ground.

Distant stands use genuine transparent renders of the SAME four tree models,
with a per-model full-canopy bake, crossed geometry, instancing and fog. Nearby
stands promote to native model geometry: caps 12 software / 32 balanced / 48 high.
No cones or invented foliage textures. Tree source/derivative hashes and method
are in impostors/MANIFEST.json; bake script/viewer are committed.

Native hero budgets: 105 balanced / 165 high times requested density; software
uses 55% to retain detail with lower cost. Distant budgets: 900 / 1400 times density
at six triangles per tree. Native promotions follow camera position and request
shadow refresh only when membership changes. WeakMap state does not retain old
worlds. Geometry/material disposal includes the LOD group.

The actual forest comparison added 765 trees with nearly unchanged completed
software frame time around 2.1 seconds; a close view promoted twelve detailed
native trees. All three genuine PNGs were inspected. Initial clipped bake was
rejected and fixed; first prototype empty module-cache map was fixed before review.

### Water, sky and performance

Selected water uses standard PBR/IBL, two moving normal maps, directional ripples,
small waves, depth coloration/opacity and shore foam approximation. No reflection
passes. Full-village comparison against official Water2 favored the selected
material after warmup: ~858-969 ms vs ~959-1901 ms, 108 vs 232 draws, 458k vs 1.347M
triangles. A small cube fixture favored Water2, so do not generalize the full-world
choice from draw counts alone. Latest benchmark source also waits for all textures.

The installed renderer's generated HDR cube background lost detail in tilted
camera poses, reproduced with a fresh scene/camera/texture. Source HDR was valid.
Accepted fix samples the SAME approved HDR directly using Three's official
equirect shader on a camera-centered sphere, keeping HDR/PMREM lighting. Normal,
street and formerly failing tilted views were actually inspected. Rejected PNG
fallback experiments are archived under rescue/experiments/quality-background.

Non-Alpine worlds use the official Sky with biome/time/fog lighting, matched sun
direction and separate sky exposure. Native mode has subtle built-in cloud motion;
software disables cloud coverage for cost. Final native sky/boardwalk A-D captures
have been inspected. Warm sky exposure .15 was selected from actual .35/.15/.10
comparison renders; daylight remains .35. Wind and river/ocean motion have
rendered frame comparisons; the automatic loop advances while exploring and pauses
when hidden or when the user pauses motion.

Forced-software mode is clearly labeled, uses an 800px canvas and basic cached
shadows. The final packaged Alpine benchmark measured about 1.47-1.84 SECONDS per
completed frame, 463k triangles / 111 calls, at 800x500. This is slow software GL,
not a hardware FPS claim. Earlier gl.finish-only values measured submission and
must not be reused as completed-frame performance. Current timing synchronizes
with a one-pixel gl.readPixels. Do not launch multiple heavy processes.

Native final mode uses a RAF deadline from frame start, capped at 30 Hz in BOTH
balanced and high. A zero-timeout WebGL2 fence poll prevents more than one animated
frame in flight, avoiding GPU queue/input lag without blocking the UI. No native
per-frame readPixels. Retire fences when completed/on page teardown and clear
invalid fences on context loss. Three r185 is WebGL2-only; older installed type
definitions still expose a union, so the context has an explicit WebGL2 type.
The final actual six-second measurements include GPU drain: ~30 balanced / ~29.7
high at 1440x900, with 13-26 ms final flush, median ~33 ms intervals. High retains
1,218,160 forest triangles. Rejected high 60-Hz and timer-only strategies and their
5.4s / 1.4s queues are preserved separately. These are headless diagnostics, not
physical display scanout or owner acceptance.

### Native Gemini and Image-to-World

rescue/director-plugin.ts reuses server-only config and bounded retry code.
Endpoints: /api/studio/scene, /api/studio/image-world, /api/studio/transform.
Closed schemas influence real renderer controls; model JavaScript is never run.
Unsupported concepts, invalid metadata/counts and incompatible water fail without
replacing a world. Shared spacing/active-request limits, cancellation, body size,
request keys and browser origin checks are tested. Keys never enter client bundles.

Image flow: decode PNG/JPEG locally, reject invalid/oversized input, resize to
1024px, preview, then send only when the user weaves in explicit Gemini mode.
Server reuses existing image validation and verifies actual PNG/JPEG signature.
Only SHA-256/MIME provenance persists; no reference bytes in save/export. Optional
text overrides the image. It is an inspired catalog interpretation, not exact
photo-to-mesh reconstruction. Saved image worlds and modern GLB reimport pass.

Owner live checks make ONE request each and never read or print keys:
`node scripts/rescue-live-check.mjs http://127.0.0.1:6189`
`node scripts/rescue-live-check.mjs http://127.0.0.1:6189 rescue/evidence/quality/live-reference.jpg`
Start the proxy from the owner's existing GEMINI_API_KEY environment and
DIRECTOR_MODE=live. Wait at least five seconds between checks. Both currently
record honest BLOCKED reports and make no model calls. Then visibly generate in
the studio before claiming semantic/visual AI success.

### Transformation and Parallel Futures

transformScene applies a closed patch to CURRENT controls, preserving unspecified
values, seed and image provenance. Local explicit edits cover time/fog/counts/
architecture/vegetation/palettes; topology changes need Gemini. It distinguishes
source/target architecture and counts (replace eight chalets WITH four cabins).
Unsupported/invalid changes never partially apply. No-op returns unchanged world.

Atomic application preserves a safe camera/foot pose, retains an intact original,
and integrates with the implemented Parallel Futures branch. Requests can be
cancelled; model output cannot replace the seed. Save/reload retains both current
and original. This is a genuine independent spec transformation/alternative,
not the old WorldStore event graph, full Morph transition system or Causal Ledger.
Legacy Morph/Causal Ledger/HumanLens source remains preserved and unclaimed.

## Exact next work (do not restart completed implementation)

1. No test/build/browser process remains active. Local verification is complete:
   82 unit, 40 browser, 17 image, 14 transform, A-D, fixed-camera water/cloud frames,
   root/rescue TypeScript, 53 packaged assets and 19 provenance records. Avoid
   repeating these unless a source change or new failure justifies it.
2. Secure owner-only live text/image tests remain BLOCKED before model calls.
   Start the proxy with the owner's existing environment (never expose keys), run
   the two single-request commands above, then generate and inspect real scenes.
   The prepared 1024px live-reference.jpg is 132,566 bytes, under the API limit;
   the full native coastal PNG is >2 MB and must not be used directly by the CLI.
3. Exact next integration implementation after OWNER art acceptance: isolated
   cd4a42d staging checkout, wire existing createButton/imageInput prototype
   handlers in studio-product-preview.html/studio-alpine-preview.html to a narrow
   adapter owned by src/photoreal/main.ts. Keep original default build/cinematic/
   HTML/CSS exactly intact before generation, one renderer/RAF, reversible Home,
   and generated walkHeight/bounds. YELLOW_INTEGRATION.md has inspected call points.
   Do not confuse approved previews with index.html/src/studio/main.ts.
4. Remaining OWNER gates: live text/vision semantics with existing credentials,
   physical display/artistic acceptance, then original-UI integration without changing
   its approved appearance/homepage. No publication or push without owner approval.

## Run, inspect and recover

Engineering dev: http://127.0.0.1:6188/rescue/studio.html?lite
Engineering production: http://127.0.0.1:6189/rescue/studio.html?lite
Preview was restarted as OWNED process 9616 to mount all three new proxy routes.
Its logs are ignored files under rescue/evidence/quality. Keep original studio's
server/workspace separate. Static hosting alone supplies local generation only.

Run sequentially:

```
node --max-old-space-size=1024 node_modules/vitest/vitest.mjs run --config rescue/vitest.config.ts --reporter=json --outputFile=rescue/evidence/quality/unit-verification.json
node --max-old-space-size=1024 scripts/package-rescue.mjs
node scripts/verify-rescue.mjs http://127.0.0.1:6189/rescue/studio.html?lite
node scripts/quality-image-review.mjs http://127.0.0.1:6189/rescue/studio.html?lite
node scripts/quality-transform-review.mjs http://127.0.0.1:6189/rescue/studio.html?lite
node scripts/quality-world-review.mjs http://127.0.0.1:6189/rescue/studio.html?lite
node scripts/quality-forest-review.mjs http://127.0.0.1:6189/rescue/studio.html?lite
node scripts/quality-performance-review.mjs http://127.0.0.1:6189/rescue/studio.html?lite final
node scripts/quality-performance-review.mjs http://127.0.0.1:6189/rescue/studio.html?high high
node scripts/record-rescue-acceptance.mjs
```

Use npm.cmd, not blocked npm.ps1. Installed Playwright headless_shell works;
ordinary Chrome channel stalled earlier. Set `$env:WW_BROWSER_GPU='d3d11'` before
the browser commands to select confirmed Intel hardware; otherwise they retain
the explicit software diagnostic path. Shell commands often
yield session IDs: poll completion before depending on files. No Python executable
is usable. Heavy browser/build/unit tasks must remain sequential.

Git metadata is shared outside the writable workspace at C:\Users\user\WORLDWEAVER\.git;
add/commit need narrowly scoped escalation, already authorized. Reading approved
studio Git under sandbox identity hits ownership protection; use read-only owner
context, NEVER disable Git security globally. Never kill an unverified process.
Owned preview restart used Process.GetProcessById(...).Kill; Stop-Process had an
internal failure. Start-Process must use WindowStyle Hidden.

Official competition requirements and critical review belong in SUBMISSION.md.
Use real .kiro and docs/submission/KIRO_EVIDENCE_PACK.md history; do not attribute
this Codex rescue to Kiro or invent scores, usage, hooks or award probabilities.
