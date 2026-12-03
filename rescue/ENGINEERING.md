# Principal rescue journal

## Product-quality continuation: December 2, 2026

Work is on `rescue/product-quality-v1`, preserving stable `fb36fdf` and the
approved studio. Final verified engine/evidence: `e94e5ff`. Recovery: `dffba94` (82 unit checks, transforms,
native forest LOD, image workflow and river depth/width fix). Root `RESUME.md` and
`QUALITY.md` supersede the historical entries below. The approved workspace was
checked again: HEAD `cd4a42d`, entry/source comparison exit code 0.

Native Intel UHD D3D11 is now accessible through installed Playwright headless
shell. Original native scheduling produced ~18-20 normal frames/s. An initial
RAF-slack subtraction overscheduled to ~49-52 frames/s and increased queue drain;
it was rejected. The RAF deadline alone reached ~25-27 frames/s including final
GPU flush in two 1440x900 balanced fixtures. It still allowed high detail to queue
work, so the final scheduler adds a zero-timeout WebGL2 fence gate: at most one
animated frame in flight, no blocking wait or native per-frame readPixels.
Final balanced/high measurements are ~30 / 29.7 frames/s, median intervals ~33 ms,
with 13-26 ms post-window GPU flush instead of the high-mode 5.4s queue.
Exact measurements and rejected timer-only attempts remain in quality/performance-*.json.
These are headless diagnostics, not physical display or owner approval.

Visual review found two remaining defects: water-only screenshots used a camera
inside a building, so asynchronous clearance altered the pose between frames;
the harness now waits for a safe river-centre pose and asserts unchanged camera.
Warm sky exposure .35 washed out sunset; real .15/.10/.35 comparisons selected
.15 for warm times, preserving .35 daylight and all approved original source.
Final packaged native A-D were inspected, with all counts/grounding/framing checks
passing and fixed-camera river/sea changes established. Native browser/image/
transformation workflows pass 40/17/14. Root/rescue TypeScript and 82 unit checks
pass. A separate production Sky fixture and real 0/30-second frames established
visible cloud-bank changes after raising clear-sky coverage from .18 to .42.
The .18 pixel-change-only result was visually insufficient; no visual PASS was
inferred from it. The final fence change passed the full 40 browser checks and
A-D water/motion review again. Asset acceptance verifies 53 packaged files and 19 provenance
records. Live text/image checks still stop before any call: credentials absent.

## Scope and constraints

Submission-quality world generation on an 8 GB Windows laptop, existing free
dependencies and Gemini infrastructure. Preserve the approved studio. Never
execute model-generated code or expose credentials. No external publication.

## Acceptance

Inspect real browser views: initial, alternative angle, regenerated, different
environment. Architecture must be recognizable and correctly lit; terrain finite
and coherent; buildings grounded across actual footprints with no unintended
overlap, flooding, or burial. Camera must frame the settlement and move safely.
Test ten deterministic seeds, meaningful variation, browser errors, lifecycle,
save/restore, export/reimport and target performance. Visual acceptance is PENDING
until screenshots have actually been inspected. Owner acceptance remains separate.

## Recovery

- Starting branch: external-engine-rescue-v2; clean at e15f3b1.
- Earlier prototypes: 27f1442 and cd2fd56.
- Approved studio: separate workspace, checkpoint cd4a42d; do not overwrite.
- Rescue branch: rescue/principal-stable-worlds.
- Working foundation: 3555746. Final verified engine/evidence: 26cc1d1.

## Architecture selected

Bounded Option B: approved chalet/church builders, PBR texture system, HDR/PMREM,
ACES, standard Three.js lights, batched geometry. One CPU-generated triangle grid
governs rendering, footprint pads and camera clearance. The legacy prototype is
preserved. New portable entry: `/rescue/studio.html` via stable.vite.config.ts.
The approved studio workspace has not been modified.

Confirmed boundaries (captured in evidence/isolation-*.png and JSON):

- Legacy Vite publicDir is rescue/public, containing photoreal/textures, while
  approved pbr.ts requests /assets/photoreal/textures. Those are missing resources;
  flat, combined-standard and combined-pipeline architecture renders black.
- Default external terrain is heightScale 560, seaLevel 100. Chalet B samples
  87.56–95.64 m at footprint corners (8.08 m spread), versus a 2 m buried plinth.
  A centre sample plus an arbitrary offset cannot ground that building.
- Regenerate changes terrain only. Buildings, grass height texture and camera
  remain anchored to the previous seed. Footbridge has both an internal deck
  elevation and an additional 24 m root offset.
- The previous vegetation optimization writes `grass.mesh.instanceCount`, but
  buildGrass returns a Mesh whose instance count belongs to its geometry. The
  multiplier reads undefined and does not reduce the 270,750 geometry instances.
- Terrain's documented CPU sample approximates the GPU field; its display-encoded
  custom lighting does not adopt standard scene lighting/tone mapping.
- The terrain-only wider view is intact. Invalid terrain vertices and the owner's
  exact vertical stretching remain UNCONFIRMED; do not claim that they were fixed.
- Original continuous preview capture timed out; controlled single-frame A/C/D/E
  comparisons did capture. Approved checkpoint cd4a42d modules are copied only
  into rescue/reference for comparison. A second capture waited for texture
  loading and shows the complete approved architecture/materials: 10,114,275
  submitted triangles at density=0.03. It is a reference fixture, not the new product.

Option A's installed export API is real: exportTerrain supports GLB/OBJ, meshRes,
color/normal/height/collision maps and water. Rejected for this deadline because
baking still leaves settlement pad editing/material integration to build, whereas
the CPU grid has exact ray-verified collision and standard export directly.
Option C fixes some bounded defects but retains approximate CPU/GPU surfaces and
two lighting models. No unproven replacement engine was adopted (Option D).

## Task journal

- [x] Read owner brief, inspect working tree and preserve baseline.
- [x] Create isolated rescue branch and persistent engineering instructions.
- [x] Reproduce black materials and bad footprint support; capture controlled evidence.
- [x] Isolate terrain, approved renderer, flat buildings and combined rendering paths.
- [x] Select and implement stable authoritative generation core.
- [x] Implement validated AI adapter, saving, export and Parallel Futures.
- [x] Verify browser views, ten seeds, lifecycle, persistence/export and software WebGL measurements.
- [x] Commit stable foundation (3555746); prepare Orange/Yellow handoffs.
- [x] Record final tested engine checkpoint and owner-dependent acceptance gates.
- [ ] Owner: accept art direction and verify responsiveness on the target GPU.
- [ ] Owner/Orange: run the secure live Gemini test with existing server credentials.
- [ ] Yellow: integrate into an isolated studio checkout and re-run acceptance.
- [x] Verify official competition rules before submission recommendations.

## Reproduction commands

From workspace root (PowerShell uses npm.cmd; execution policy is left intact):

```
node node_modules/vite/bin/vite.js --config rescue/stable.vite.config.ts
node node_modules/typescript/bin/tsc --noEmit -p rescue/tsconfig.json
node node_modules/vitest/vitest.mjs run --config rescue/vitest.config.ts
node scripts/verify-rescue.mjs
node scripts/package-rescue.mjs
```

Preview: http://127.0.0.1:6188/rescue/studio.html?lite
28 focused unit checks PASS, including 10 seeds for each architecture at 12 homes
plus a church, independent Raycaster intersections, bridge support and model-response
validation. One concurrent browser/unit run exceeded a 5 s case timeout; the same
assertions passed when rerun alone. Run heavy checks sequentially; no test weakened.

Production preview: http://127.0.0.1:6189/rescue/studio.html?lite
Production package: dist-rescue (selected 15.6 MiB assets, hashed manifest/licenses).
Root npm typecheck and the dedicated rescue typecheck/build pass. Browser tests
verify initial/alternate/street/ten seeds, walking+in-place look+bridge crossing,
future/return, reload persistence, JSON download/import, GLB export/reimport and
preserved GLB metadata, varied prompts and unsupported requests. Zero uncaught
exceptions/missing assets. All 37 production browser checks pass, including edits
and new seeds within a future, bounded GPU geometry over ten actual renders and
release of temporary GLB reimport resources. See evidence/browser-verification.json.

Actual initial, alternate, regenerated, coastal, forest and reimported GLB images
have been inspected. Core distortion/black-building/grounding failures are absent
in those views; final art acceptance is PENDING owner review. Stylized Kenney
conifers replace rejected sparse needle assets. Candidate foliage experiments are
archived separately and never imported by the production core.

Browser walking now focuses the canvas, looks in place and uses actual bridge deck
support. Texture completion schedules a new frame for demand-driven rendering.
Live Gemini: BLOCKED (no configured key); secure preflight makes no call in this
state. Recorded-response validation passes. Actual hardware FPS and approved-studio
integration remain PENDING, explicitly assigned in the handoffs. No publication,
push, purchase or approved-workspace write occurred.


## Final integration closure — December 3, 2026

Isolated approved-interface integration, actual live text/Arabic/two-image checks,
full-density homepage zero-pixel regression, persistence/export round trip and
packaged Node/static validation completed. 101 units pass. See root RESUME.md
for current facts; older pending live/integration journal items above are superseded.
Original workspace remains unchanged. Public deployment, physical-display art
acceptance, Kiro evidence corroboration, video and submission remain owner tasks.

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

Final public evidence checkpoint: 317a907b090e3e60fbcfe9bc64615539303c11dc. Anonymous GitHub head and
16-check PASS report confirmed. Final incremental secret scan: one commit, zero
findings. Receipt saved locally in release/evidence/final-publication.json.
Owner recording/eligibility/submission are the only remaining actions.

## Public startup blocker - December 3, 2026

REPRODUCE: owner reports blank world/dead controls in fresh browser. Default installed
Chrome reproduces obsolete prototype status during cold startup; another fresh run
finishes in 11.1s with native Intel D3D11 and an operational Integration button.
Public root routes correctly; current hashed JS MIME/cache headers are correct.
No owner-console evidence yet establishes their persistent failure's exact cause.
ISOLATE/DIAGNOSE: shell contains obsolete status, loading phases target hidden
#status, and static renderer imports execute before any UI error handler. Early
context/module initialization failure can leave that dead shell indefinitely.
SELECT/IMPLEMENT: external startup boundary, visible phase forwarding, bounded
slow-start message and compatible-context retry; normal scene/design unchanged.
Automatic context creation retry drops only multisampling/high-performance preference
if the normal context fails. Original approved source workspace remains untouched.
VERIFY pending: targeted native Chrome startup, blocked module/WebGL recovery,
production build, deployment and owner confirmation. Previous public report is
scoped to its session and does not override the owner-reported blocker.

Targeted production build passes product/server TypeScript and 128 asset hashes.
Native Chrome Alpine screenshot inspected; scene and approved interface render.
Blocked engine module and disabled WebGL show recovery; compatible mode draws.
Persistent owner-specific cause remains unconfirmed pending their console error.

VERIFY/COMMIT: public repair ccecc5243f5a is confirmed from production header.
Fresh default Chrome native Intel D3D11: nine targeted checks verified, real
Alpine geometry, responsive panels and one actual Gemini coastal creation.
Public home/generation screenshots inspected. No exceptions or missing resources.
Owner confirmation PENDING; do not label final acceptance PASS. Reports and exact
next owner action saved in RESUME and integration handoffs.

Evidence-only release 5731f8a published with skip marker; final root/cache/MIME
check confirms runtime remains ccecc5243f5a. Local receipt checkpoint preserves
all evidence and owner-confirmation gate. QA helper checks app revision receipt
rather than changing documentation heads. No new application change.

## Owner WebGL failure and compact UI - December 3, 2026

REPRODUCE: owner confirms generic graphics startup failure. Installed Edge with
default settings renders existing public Alpine on native Intel D3D11; no universal
Edge failure reproduced. Read-only GPU setting checks found no explicit override,
but cannot establish active owner's GPU state. Requested edge://gpu feature lines.
DIAGNOSE: generic recovery hides the actual native context error; prior retry can
reuse an already allocated context, whose attributes cannot be changed. High-
performance hints and MSAA increase startup constraints.
IMPLEMENT: explicit WebGL2 acquisition on fresh 1x1 canvases, browser-default GPU
selection then no-MSAA/default and low-power attempts, one owned live context,
release on unload, native creation-error diagnostics. Compatible mode caps DPR at
1 and shadows at 1024; original geometry/camera remain. No flags or fake renderer.
UI: prompt max width 820->615, textarea 64->44 with bounded auto expansion, reduced
padding and navigation geometry, responsive mobile tabs. Heading/branding/colors
and successful generation behavior preserved. Targeted verification pending.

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
