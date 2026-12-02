# Orange: WORLDWEAVER product-quality delivery

Branch: rescue/product-quality-v1. Final verified engine checkpoint **e94e5ff**;
initial quality recovery dffba94. Documentation checkpoints follow in git log. Stable recovery
remains 26cc1d1 / fb36fdf. Approved ORIGINAL studio is in WORLDWEAVER-URGENT-UX,
HEAD cd4a42d, and its source/entry files were verified unchanged. The rescue UI is
only an engineering harness. Do not present it as the new approved interface.

Dev: http://127.0.0.1:6188/rescue/studio.html?lite
Packaged: http://127.0.0.1:6189/rescue/studio.html?lite

## Delivered engine and workflow

Describe, create, explore, transform, branch/compare/return, save/reload, editable
JSON export and static GLB export/reimport are implemented. Image-to-World has
real local PNG/JPEG preparation and explicit server upload. Model outputs are
closed validated controls; generated JavaScript is never executed.

The catalog uses actual different geometry: approved chalets/church, Mediterranean
courtyards, coastal gable/hip houses, timber cabins and modern flat-roof residences.
Seeded roofs, dimensions, storeys, porch and facade palettes vary. Twelve numeric
or written homes survive parsing and placement. Over-limit requests refuse;
fulfillment metadata exposes counts, rejections and archetypes. Full measured
footprints, exact CPU terrain and camera/bridge support remain authoritative.

Quaternius CC0 native pines, broadleaf trees, shrubs, fern, flowers, grass and rocks
replace cones. Far forest cards are real renders of those SAME models, with native
promotions nearby. Budgets: 105/165 hero trees and 900/1400 distant trees times
density, capped 32/48 nearby promotions; software uses 55% hero detail and 12
promotions. Source/derived hashes, bake instructions and licenses are committed.

Water has two moving normal maps, directional flow, depth/shallow coloration and
small water-only waves. The river now spans the real banks and samples its deep
centre. Ground has no GPU displacement. Native clouds/wind animate in the running
studio; GLB is explicitly static, with no promise to export these shader effects.
Coastal paths and the wooden shoreline boardwalk are connected to the settlement.

## Evidence and status

82 focused unit checks pass, including ten seeds per catalog family, actual HTTP
proxy fixtures, strict controls, count fidelity and river coverage/depth. Previous
packaged software journeys passed 40 workflow, 17 image and 14 transformation
checks. Final native production reruns and inspected A-D images are indexed in
QUALITY.md and RESUME.md; consult their exact latest results rather than inferring
PASS from this handoff. Recorded model responses establish transport/workflow,
not live semantic quality.

Native Intel UHD via ANGLE D3D11 is now verified. Two balanced 1440x900 fixtures
improved from ~18-20 to ~30 balanced / ~29.7 high normal frames/s including the
final GPU flush, with ~33 ms median intervals. Read performance-before.json,
performance-final.json and performance-high.json. Zero-timeout WebGL2 fence polls
bound native animated frames in flight to one; native rendering does not readPixels.
Final post-window GPU flush is 13-26 ms, instead of the rejected high-mode ~5.4s
queue. High retains its additional native detail/shadows and ~1.2M forest triangles.
Synchronous per-frame readback tests are slower and reported separately. Software
WebGL remains ~1.5-2 seconds per completed frame at 800px and is not target GPU FPS.
Do not equate these headless measurements with owner interactive acceptance.

Asset build: 53 allowlisted licensed files, 19.2 MiB, exact output hashes in
ASSET_MANIFEST.json. Runtime resources are Quaternius, selected Poly Haven maps/HDR,
sand_01 and official Three water normals. Rejected cone/fir/background experiments
are not production dependencies. No new paid service or external engine runtime.

## Secure live checks

POST /api/studio/scene, /api/studio/image-world, /api/studio/transform reuse the
existing server-only Gemini configuration, bounded retries, origin/body/rate
checks and cancellation. Keys never enter frontend bundles. Static frontend
hosting alone cannot run the routes. Both current live-check records say BLOCKED
because credentials are not configured; no model call was made.

Owner starts the proxy using existing GEMINI_API_KEY environment and
DIRECTOR_MODE=live. Never copy keys to chat, screenshots, VITE variables or Git.
Run one request at a time, waiting at least five seconds between checks:

```
node scripts/rescue-live-check.mjs http://127.0.0.1:6189
node scripts/rescue-live-check.mjs http://127.0.0.1:6189 rescue/evidence/quality/live-reference.jpg
```

Then inspect an actual Gemini-generated world and its prompt/reference fidelity.
A recorded upstream fixture is not a substitute for that final semantic test.

## Run and integrate

Use npm.cmd on Windows. Run one heavy process at a time on this 8 GB machine:

```
node --max-old-space-size=1024 node_modules/vitest/vitest.mjs run --config rescue/vitest.config.ts
node --max-old-space-size=1024 scripts/package-rescue.mjs
node node_modules/vite/bin/vite.js preview --config rescue/stable.vite.config.ts --port 6189 --strictPort
```

For native browser checks set WW_BROWSER_GPU=d3d11 in the shell, then run
verify-rescue, quality-image-review, quality-transform-review and quality-world-review
scripts sequentially with the packaged URL. See RESUME.md for exact commands.
Keep existing default test assertions/timeouts. Do not weaken checks for slow OS
scheduling. Both software and native JSON records are retained separately.

Yellow has the precise import/asset/animation/persistence contract. Integrate only
in an isolated checkout after owner art acceptance, retaining the ORIGINAL studio
interface and Alpine homepage exactly. The old World Morph/Causal Ledger/HumanLens
event systems are preserved but unintegrated. This Parallel Futures implementation
is an editable alternate spec, not a forecast or the old event graph.

Release gates remain live text/vision semantics, owner art/product acceptance,
isolated original-UI integration, and owner-controlled hosting/demo/submission.
No remote push, deployment, publication, purchase or external message was made.
See SUBMISSION.md for the evidence-based judge review and real Kiro attribution.
