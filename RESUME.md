
## Final public UI verification - December 3, 2026

Public Render revision edbd88d962a1eeaee330748a95a75cb9f1c574b9 is live.
Twelve targeted public Chrome UI checks verified: compact desktop/mobile layout,
five distinct correctly proportioned thumbnails, immediate darker loading button,
actual spinner rotation, duplicate prevention, restored button after success and
network failure, actual saved-canvas thumbnail, and actual image-selection loading
and failure preservation. No uncaught UI exceptions. Deliberately aborted network
requests test UI recovery only; no additional Gemini calls or unrelated suites.
Native generation engine and renderer remain unchanged. Production build and 129
asset hashes pass. Thumbnail assets and desktop/mobile/gallery/saved-world images
inspected. Animated-button screenshot helper timeout is preserved separately;
animation was verified by frame-to-frame computed rotation. Final full-page
captures wait for texture completion before the QA-only frame pause.
Evidence: release/evidence/final-polish/public-ui.json and thumbnail-provenance.json.
NEXT: owner reviews the live polished Chrome UI and records/submits the video.
Do not reopen engine development for the owner's graphics-disabled Edge session.


## Owner-confirmed Chrome and final UI polish - December 3, 2026

Owner confirms public application works in Chrome; active Edge session has graphics
disabled. Undeployed context experiments were reverted. Renderer, generation
engine, original scene and camera remain at the known working checkpoint.
Implemented five genuine UI-free featured thumbnails, compact responsive composer
and navigation/gallery cards, bounded textarea expansion, immediate dark busy
button with spinner and duplicate guard, indeterminate honest stage feedback,
button recovery and readable network failures. Saved thumbnails crop actual world
canvas without UI. Final build/TypeScript and 129 licensed asset hashes pass.
Chrome desktop, gallery and mobile screenshots inspected; five image assets
visually inspected. Only targeted UI checks run. See release/evidence/final-polish.

## Saved repair publication receipt

Deployed application repair: ccecc5243f5adec16406e2c8e16696317672cc59.
Published evidence/documentation: 5731f8a18f391bd84f10d42ebc1fc01a0ec28b3c
([skip render], so the verified runtime remains unchanged).
Final production check confirms root 302 to integrated entry, text/html MIME,
no-store HTML/redirect and the ccecc5243f5a revision header. Evidence:
release/evidence/startup-blocker/final-production-routing.json.
Local verification helper now reads the immutable repair publication receipt
(or WORLDWEAVER_EXPECTED_RELEASE) so documentation-only heads do not cause a
false revision mismatch. This is a QA-only update; no application rebuild needed.
Owner confirmation is still PENDING. No final acceptance PASS is claimed.

## Current startup repair handoff - December 3, 2026

**Repair is deployed; OWNER CONFIRMATION REQUIRED.** Actual public header identifies
ccecc5243f5adec16406e2c8e16696317672cc59 on release/competition-2026.
https://worldweaver-dgkb.onrender.com serves the integrated root entry.
Nine targeted checks verified in fresh installed Chrome with default hardware
acceleration: actual Alpine geometry, responsive Create/Integration, one genuine
Gemini five-home coastal result, and no page exceptions or missing resources.
Both public render screenshots were inspected. Read
release/evidence/startup-blocker/public-repaired.json and public-repaired-*.png.
Local negative checks verified blocked module and unavailable-WebGL recovery,
plus actual compatible-mode rendering. Production build and asset checks passed;
no unrelated test suite was rerun. Final acceptance is NOT marked PASS.

Observed startup defects fixed: hidden load progress/obsolete prototype status,
and unguarded renderer module initialization before the UI error handler. The
owner's persistent browser-specific cause remains unconfirmed without their
console evidence. Default Chrome before the fix could load in 11.1 seconds.
Do not claim the controlled disabled-WebGL test reproduces the owner's actual GPU.

EXACT NEXT ACTION: owner opens the public root in a fresh tab and confirms Alpine
and Create/Integration work. If not, use the new on-page recovery message and first
red Console error to isolate their failure; do not resume unrelated development.
This update supersedes earlier public-acceptance or pending-deployment statements.

## Owner-reported public startup blocker - December 3, 2026

Final acceptance is reopened and requires owner confirmation. Prior public PASS
applies to the recorded browser session only. The owner reports a persistent blank
world and inactive prototype shell. Normal installed Chrome reproduces the obsolete
message during startup, then renders Alpine in 11.1s and opens Integration. No
console exception was observed in that successful diagnostic session; the owner's
persistent failure mechanism is not yet confirmed without their console details.

Implemented targeted repair: dynamic startup error boundary outside renderer
initialization, visible load stages, removal of obsolete prototype status, module
failure recovery, WebGL context failure/reset recovery, compatible graphics retry,
no-store HTML/root routing and a public release revision header. Default successful
rendering keeps the approved scene, assets and interface unchanged.

Production build including product/server TypeScript and 128 asset hashes succeeds.
Only targeted startup browser checks are run; no unrelated suites. Local native
Chrome renders Alpine and working panels; blocked module and disabled WebGL expose
recovery; compatible mode also renders. See startup-blocker evidence. Deployment,
fresh public checks and owner confirmation are required before final acceptance.

## Final publication receipt - December 3, 2026

Public release: 317a907b090e3e60fbcfe9bc64615539303c11dc on release/competition-2026.
Source implementation/evidence checkpoint: 814081b2e463afa24b4f68b48a2a2a7fdb92ea1d.
Anonymous GitHub verification confirms that exact head and public 16-check PASS
report. Final incremental Gitleaks scan: one patch commit, zero findings, no
scanner errors. Normal fast-forward push; unrelated branches unchanged. Render
skip marker avoids a metadata-only redeploy. Detailed local receipt:
release/evidence/final-publication.json. This receipt-only local checkpoint is
intentionally not another public application revision.

EXACT NEXT ACTION: owner records the public app using release/VIDEO_STORYBOARD.md,
uploads a public YouTube video under three minutes with genuine Kiro screenshots,
confirms eligibility, and completes Devpost with release/DEVPOST.md. No remaining
implementation task or retest is scheduled. Keep Render/Gemini available for
judging. Never push the unfiltered source branch. Overall submission remains
PARTIAL until owner video and submission requirements are complete.

## Public release closure - December 3, 2026

Public studio: https://worldweaver-dgkb.onrender.com
Public source: https://github.com/malakbassaam-hub/WORLDWEAVER/tree/release/competition-2026

PASS: fresh anonymous public browser, 16 checks and four real Gemini calls;
six rendered screenshots inspected; public credential/file-route checks pass.
See release/STATUS.md and release/evidence/public-judge.json. No application
changes or repeated local suites. Approved homepage/Alpine/castle remain preserved.
Public branch excludes unverified legacy assets; NEVER push unfiltered
final/integrated-studio. Full original history/artifacts remain local.
Owner next: record/upload the 2:50 video with genuine Kiro screenshots, confirm
eligibility and submit Devpost. No further development is scheduled.

## Historical release preparation record (superseded by public closure above)

PUBLIC RELEASE PUSHED: f5f3142639ecbc4def59249bf0232c715446f9f1 on release/competition-2026.
Public source: https://github.com/malakbassaam-hub/WORLDWEAVER/tree/release/competition-2026
Exact final history scan passed with zero findings. Render deployment by owner is
pending; public application judge acceptance remains UNVERIFIED. Await actual
HTTPS URL, then run scripts/judge-public-release.mjs using owner-context network.
Publication private repository is release/private-lean-repo.git. Never push the
unfiltered final/integrated-studio source branch.

## Release preparation ? December3,2026

Owner authorized public GitHub publication and free public deployment in attachment
5ba1d8fe-5d78-4539-9c93-d840268ff2ff. This supersedes earlier no-push gates.
Approved app remains d1b96a0; no rendering/UI feature development reopened.

Publish from release/private-lean-repo.git on release/competition-2026, prepared by
scripts/prepare-public-release.mjs. It retains source history and original Kiro
commit IDs while excluding16unused legacy environment/furniture GLBs with
unverified redistribution rights. Original final/integrated-studio and all
checkpoints remain intact. Do not push the unfiltered source branch.

Full publishable-history Gitleaks scan passed with0findings. Runtime npm audit
passed with0vulnerabilities. Clean Git export now builds: a license-only CRLF
blob mismatch was fixed by preserving the original licensed bytes in Git.
All128runtime assets hash/serve correctly, browser key transport absent, Node
server uses only built-ins. Existing148+11checks were not rerun.

Render Free settings are in render.yaml. Owner has created Render account and
connected GitHub; manual service creation is waiting for this release branch.
Build: npm ci --include=dev && npm run build:product. Start: node dist-product/server.mjs.
NODE_VERSION24.22.1; NODE_ENVproduction; HOST0.0.0.0; DIRECTOR_MODElive;
GEMINI_MODELgemini-3.5-flash-lite. Owner enters GEMINI_API_KEY directly in Render.
Render chooses PORT. Health/api/studio/health. Never ask for a key in chat.

Next: confirm published branch, owner deploys/configures secret, obtain actual
HTTPS URL, perform fresh public judge browser acceptance. Public app remains
UNVERIFIED until actually tested. Materials: release/{DEVPOST,VIDEO_STORYBOARD,
COMPLIANCE,STATUS}.md. KIRO_USAGE.md and root.kiro preserved. Official deadline
Dec4at14:00PST / Dec5at01:00Riyadh; owner submits today and records video.

---

## Emergency creative-generation repair — December 3, 2026

Continued from 984c69c on final/integrated-studio. Root cause reproduced with a
real Gemini coastal request: optional boats/lighthouse/port simulation caused
HTTP400 and vetoed twelve supported homes. Replaced the all-or-nothing live
contract with a closed main-subject classification and optional-detail notes.
Unrelated primary subjects still fail meaningfully, preserving the current world.

Implemented: semantic English/Arabic/image mapping, supported partial edits,
visible adaptation disclosure in Create, original castle builder reused as a
seeded landmark with measured terrain support, backward-compatible landmarkStyle
(default church), bounded temporary-busy/rate-limit/timeout recovery, and unchanged
server-only credentials. Image provenance now retains omitted-detail notes.
A coastal model result incorrectly added a church; an intent guard removes
unrequested churches. Generated castle beam effects are excluded from framing;
the original featured castle/source/homepage remain untouched. Line geometry and
owned materials are released on replacement alongside meshes.

Ten new targeted units plus one directly affected contract regression pass. Six actual live UI cases pass: detailed coastal 12,
Arabic mountain 8, castle kingdom + 6 homes, castle image upload, and two unfamiliar
creative descriptions (7 timber hideaways; 9 courtyard/coastal dwellings). No
fixtures replace these calls. See product/evidence/repair/live-acceptance.json.
The two unfamiliar prompts were retried after a temporary local server-connection
failure; the previous castle world stayed intact. Existing 148 checks were not rerun.
Final production build and product/server TypeScript pass; selected runtime assets
remain 128 / 58.6 MiB. Read final-render-check.json for the post-framing/coastal recheck.

KIRO_USAGE.md audits explicit historical Kiro attribution at 8db8771, setup 1e03dff,
and evidence 9c4d043, and distinguishes this Codex repair. README links it. Owner
screenshots are genuine owner-held evidence, not fabricated or claimed inspected.

Preview: http://127.0.0.1:6190/product/studio.html (owner's live key-owning terminal).
Deployment: npm.cmd run build:product, then node dist-product/server.mjs with
server-side GEMINI_API_KEY, HOST/PORT and same-origin HTTPS hosting. No publication
performed. Remaining limits: bounded catalog, one castle landmark, 12 homes, static
GLB, approximate image inspiration; boats/people/particles/unique fantasy objects
may be omitted with notes. Legacy Morph/Ledger/HumanLens remain unconnected.

Next action: owner acceptance and authorized deployment/video/submission today.
Do not restart development or repeat successful tests without an affected defect.

---

﻿# WORLDWEAVER — resume from the verified product-quality engine

## Current integrated product — December 3, 2026

Branch **final/integrated-studio**. Verified implementation/evidence checkpoint:
**822fc0f**. A later documentation checkpoint is listed by git log. The complete live
integration was preserved first at e2b8137 and f5ac5b4. Original approved source
remains recoverable at cd4a42d; earlier engine e94e5ff / handoff 15f282d and stable
rescue 26cc1d1/fb36fdf remain preserved. No original workspace write occurred.

Final preview: **http://127.0.0.1:6190/product/studio.html**.
The OWNER's existing terminal owns this server and Gemini key in process memory.
Keep it open. Do not kill/restart it, read its environment, ask for the key again,
or create another server on 6190. Health last checked liveReady=true, model
gemini-3.5-flash-lite. Keyless production verification used a separate local 6191
process; no production-live credentials were supplied or inferred. The QA-only
6191 process was stopped after verification; the owner's live 6190 server remains
running. Restart production with npm.cmd run start:product when needed.

### Delivered and actually verified

- **PASS:** 27 actual integrated workflow checks, no fixtures for AI.
  Five real Gemini requests: coastal 12, villa 6/gardens, Arabic 8, image-only Alpine
  photograph and architectural reference. All HTTP200/one attempt. Two image
  fingerprints and supported scene interpretations differ meaningfully.
- **PASS:** 101 focused units, zero failed. Product/server TypeScript
  and the production build passed. Exact CPU terrain, measured pads, bounded
  counts, strict schemas, rejection paths and transforms remain covered.
- **PASS:** full original homepage density, 14,336,627 triangles. World comparison
  zero changed pixels/1,296,000; interface comparison zero after masking only the
  operational status text. No threshold/assertion was weakened. Original assets
  and six source modules are separately preserved with hash manifests.
- **PASS:** 4 featured checks, original castle renderer/geometry/environment,
  no missing assets. Adaptive Living's initial empty view was diagnosed from real
  screenshots: authored versus centered walk coordinates and floor offset. The
  adapter now aligns the floor and opens inside the first resolved room. Asset
  loading alone was insufficient; image richness/reset checks now guard this.
- **PASS:** 20 packaged Node/static checks, 128 exact asset hashes (58.6 MiB),
  Local villa generation, transforms, exact original restore, gallery/reload,
  featured scenes, correct 503 without key, same-host HTTPS origin support,
  cross-origin 403 and no source/dotfile exposure. No browser errors/missing assets.
- Native Intel UHD D3D11 at 1440?900: balanced: 22.1 FPS, p95 50.1 ms, 593,813 triangles; high: 22.3 FPS, p95 50.1 ms, 804,415 triangles. One in-flight GPU fence is retained.
  Physical-display feel/art approval remains the owner's review, not inferred PASS.

- **PASS:** two packaged GLB control checks: static controls disabled, Reset View
  restores exact imported framing. Three package checks confirm tracked assets,
  no browser credential transport and Node-only runtime imports.

### Technical decisions and integration boundary

product/studio.html retains the approved HTML/CSS/branding. studio.ts replaces only
prototype behavior and hidden panel contents. controller.ts shares original
scene/camera/renderer/RAF via the narrow product hook; generated layers replace
visibility reversibly. Home objects/resources are retained and restored, never
disposed. Build/audit/assets finish before atomically replacing the current world.
Lighting/weather-only edits retain actual root/HeightField identity; other edits
preserve unspecified controls/seed. Parallel Futures stores original/alternative
specifications, with exact comparison/return and native persistence.

Scene controls add architecture=villa and gardens=none|natural|landscaped. Older
documents default gardens=natural. Local explicit counts tolerate adjectives and
Arabic count words; requests are bounded 0..12, not prompt-specific outputs. Villa
silhouettes include pavilion/tall/staggered wings, glazing, pool, pergola and terrace.
Landscaping includes real planted borders and curved entrances. Terrain/pad/LOD/
water architecture remains the proven rescue engine. Main native pacing accepts
0.5ms RAF quantization at the 30 Hz deadline; queue fencing is unchanged.

Native document: {format:'worldweaver.world',version:1,spec,original}. Browser
gallery key worldweaver.product.worlds.v1 is isolated from legacy saved data.
Native export/import stays editable; GLB is static/embedded, max 40 MB, rejects
external URLs and disables editing/walking. Actual 23,430,016-byte GLB round trip
passed. Animation is intentionally not promised in the exported GLB.

Production: npm.cmd run build:product -> dist-product/server.mjs +site/;
npm.cmd run start:product -> 127.0.0.1:6191. Server-only runtime GEMINI_API_KEY,
same-origin pages/API, HOST/PORT configurable, Dockerfile prepared. Docker/public
HTTPS hosting and live Gemini in the deployed process remain UNVERIFIED. Do not
describe the keyless packaged test as a live production AI test.

### Evidence and inspection

product/evidence/integrated-verification.json, home-regression.json,
featured-verification.json, production-verification.json, unit-current.json and
original-protection.json contain actual results. Genuine product-*.png plus
production-*.png captures show accepted test outputs. Villa/estate, forest,
coastal, Arabic, Alpine/image outputs, GLB, original castle, corrected interior
and full homepage were inspected. Earlier failing texture-timing/camera/test-wait
reports are retained separately and never counted as PASS.

Original audit: HEAD cd4a42d47a3a93456dd8e47e579d988cecf07366, zero tracked differences. Existing
untracked owner files were left alone. No remote push, publication, purchases,
external messages or competition submission occurred. No subagents were used.

### Remaining tasks and exact next step

No further core implementation is required for the verified supported journey.
Read docs/submission/PRODUCT_READINESS.md for Devpost copy, exact limits, official
rules and the 2:40 demo plan; README.md for dev/prod/key setup;
docs/submission/ATTRIBUTION.md for licenses. Runtime assets are explicitly tracked,
hashed and packaged, so a fresh checkout does not depend on ignored owner assets.

The next concrete step is OWNER visual acceptance at the 6190 preview: create six
villas, walk, transform to sunset, compare/restore, save/reload, then upload a real
reference. Keep the original workspace unchanged. If an actual defect is reported,
reproduce in this isolated product, make the narrow fix and rerun affected checks.
Do not restart architecture or repeat live research/tests without new evidence.

Owner-controlled release work: choose/approve public hosting and source publication,
configure server-side runtime secret/quota, verify the final HTTPS app, corroborate
genuine Kiro history, record/upload a sub-three-minute video, supply repo/app/video
URLs and submit. Do not publish without explicit owner authorization. The existing
Kiro evidence pack is historical and requires owner corroboration; this Codex
rescue is not new Kiro usage. No final scores/award likelihood are claimed.

Limitations: tropical islands/palms, arbitrary synthesis/reconstruction and generated
furnished interiors unavailable. Image guidance is bounded inspiration. Gallery
is browser-local. Legacy HumanLens, Causal Ledger and World Morph are preserved
source, unavailable in this scene format. Original castle is developer-authored,
not image-generated. Accessibility intentions are not certified compliance.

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
