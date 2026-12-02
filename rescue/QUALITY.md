# Product-quality acceptance record — December 2, 2026

This record concerns the isolated rescue engine, not a replacement studio UI.
Approved original: WORLDWEAVER-URGENT-UX, HEAD cd4a42d. Read-only audit confirms
no changes to protected source/entry files. Existing untracked files were left
untouched; the full audit is evidence/quality/approved-studio-check.json.
Final verified engine: **e94e5ff**; earlier quality recovery dffba94. Documentation
checkpoints follow that engine in Git log/RESUME.md.

## Actual technical results

| Check | Observed result | Evidence |
|---|---|---|
| Unit/contracts/grounding | 82 passed, 0 failed; assertions/timeouts unchanged | quality/unit-verification.json |
| TypeScript | Root and rescue checks passed | tsc --noEmit; package-rescue.mjs |
| Production build | 53 licensed allowlisted assets, 19.2 MiB | dist-rescue/ASSET_MANIFEST.json |
| Production browser workflow | 40 checks passed, Intel D3D11, zero missing assets/exceptions | evidence/browser-verification.json |
| Image workflow | 17 checks passed, actual prepared uploads and rendered/reimported scenes | quality/image-review.json |
| Transformations | 14 checks passed, including cancellation and immutable seed/original | quality/transform-review.json |
| Required A-D worlds | Counts, full-footprint support, no overlaps and all building centres framed | quality/world-review.json |
| River and sea animation | Different real frames at a verified fixed camera, plus automatic loop changes | quality/*-water-0/1.png and world-review.json |
| Native performance | Balanced ~30 and high ~29.7 normal frames/s including final flush; no long GPU queue | quality/performance-before/final/high.json |
| Live text/image Gemini | BLOCKED before model call: server credentials unavailable | quality/live-text-check.json, live-image-check.json |

Image and model-patch tests use explicitly RECORDED responses, including a real
HTTP proxy/upstream fixture. They establish wiring, validation, control application,
geometry, safe failure, persistence and portability. They do not establish live
semantic interpretation quality. No model-generated code is executed.

## Inspected real images

A: alpine.png — eight detailed approved chalet geometries and a separate church,
river, bridge, linked pathways and branched pines. The approved HDR is sampled
directly with Three's equirect shader, retaining its PMREM lighting. There are no
black houses or unsupported floating roofs. The river has real centre/edge depth
samples and reaches the banks. The regular banks still resemble a managed channel;
this is a visible art limitation, not a claim of an organic river simulation.

B: coastal.png — all twelve safely placed homes are visible, with courtyard,
gable and hip-roof geometry, connected streets, wooden waterfront boardwalk,
sand beach, sea and low warm sunlight. Warm sky exposure was selected from real
.35/.15/.10 comparison renders: .15 preserves the sunset gradient. This is a
temperate coast with conifers/broadleaf trees; no tropical-palm claim is made.

C: forest.png — five low timber cabins and their connected paths are distinct
from Alpine architecture. Native broadleaf trees, undergrowth and dense distant
stands surround the settlement. Native trunks/canopies have actual depth nearby;
far crossed cards use authentic renders of the same trees. The professional
stylized foliage and photographic terrain remain an imperfect art-style match.

D: estate.png — four modern buildings use flat roofs, broad glazing, different
storeys/proportions and pavilion/residence forms. This is real geometric diversity,
not an Alpine recolor. The restrained catalog still lacks complex custom estates,
furnished interiors, castles and arbitrary user-authored structures.

Also inspected: fixed-camera river 0/3-second frames, image-coastal.png,
image-estate.png and image-export-reimport.png. Modern exported geometry and
materials reimport visibly; JSON retains editable world/reference metadata.
Transformation night/dawn captures are reviewed separately. GLB is a static scene
asset: runtime water, wind and cloud shader animation are not serialized.

Cloud isolation: the original .18 coverage produced almost no visible cloud
shape even though pixel differences existed. A real .42 coverage comparison
showed soft cloud banks changing over 30 seconds at the same camera. It was
selected for native clear skies; fog retains .5 and software coverage stays zero.
Production sky-motion-0/30.png were inspected. sky-review.json records the actual
GPU, pose and uniforms. An earlier form-driven fixture timed out before capture;
its failure report is retained. The final fixture isolates the production Sky
through the tested world API instead of repeating UI/navigation dependencies.

## Performance interpretation

Actual GPU: ANGLE Intel UHD (0x0000A7A8), Direct3D11. Native tests use the installed
Playwright headless shell with --enable-gpu --use-angle=d3d11. Default shell startup
used SwiftShader, so the earlier software numbers did not describe laptop hardware.
Set WW_BROWSER_GPU=d3d11 to reproduce native checks.

The six-second normal-cadence test records application renders and flushes the GPU
at the end. Final fixtures: ~30 balanced and ~29.7 high frames/s including that
flush, median intervals ~33 ms at 1440x900. Post-window GPU flush is measured
separately: 24-26 ms balanced and 13-15 ms high. This is a headless-compositor
measurement, not physical-display scanout. Per-frame synchronous readPixels tests
serialize the pipeline and are disclosed separately; GPU-completed warm frames
were tens of milliseconds, not the tiny CPU submission times returned by gl.finish.
The deadline scheduler targets 30 Hz native animation, avoids adding a full wait after each
render and suspends continuous work when hidden. No per-frame GPU readback is added
to ordinary native rendering. A zero-timeout WebGL2 fence poll allows at most one
animated frame in flight. This bounds GPU work without blocking the UI thread;
the high forest retains 1,218,160 submitted triangles and detailed shadows.

An intermediate timer-slack approach overscheduled ~49-52 frames/s with extra
GPU queue drain and was rejected; performance-paced.json preserves that experiment.
High mode at a nominal 60 Hz accumulated ~5.4 seconds of GPU work; a 30 Hz timer
alone still accumulated ~1.4 seconds. These failed queue strategies are preserved
in performance-high-before.json and performance-high-timer-only.json. The selected
fence removes that buildup; balanced timer-only evidence is retained separately.
Software browser/world JSON records remain separately as software-*.json; earlier
software PNGs are recoverable in dffba94. Completed software Alpine frames remain
~1.47-1.84 seconds at 800x500. Neither mode justifies an unmeasured 60 FPS claim.

Dense-forest comparison: before/after/near PNGs were inspected; 765 extra distant
trees cost almost no extra completed software frame time (~2.1 seconds), with
native promotion close to the camera. Budgets and source hashes are in RESUME.md
and the impostor manifest. Geometry stays bounded over ten rendered regenerations.

## Decisions and unfinished acceptance

Selected: existing Alpine/PBR builders, real scene-kit architecture, exact CPU
terrain, Quaternius CC0 native plants plus rendered LOD, standard PBR animated
water, official Sky and direct approved HDR background. Rejected: runtime external
terrain, primitive cone fallback, damaged optimized fir, fallback PNG panorama,
expensive full-world Water2 reflection passes and arbitrary model-generated code.
The Water2 decision uses actual village comparison, not draw counts alone; a small
cube fixture favored Water2. Existing comparison JSON/PNGs remain available.

Outstanding: owner art/physical-display product review, secure live text and vision
semantics, isolated integration with the ORIGINAL unchanged interface/homepage,
and owner-controlled public hosting/demo/submission. Legacy Morph, Causal Ledger
and HumanLens remain unintegrated and unclaimed. See SUBMISSION.md for the critical
judge review and YELLOW_INTEGRATION.md for the integration contract.
