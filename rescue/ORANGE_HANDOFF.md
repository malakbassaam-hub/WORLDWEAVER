# Orange: product-quality delivery

Branch: `rescue/product-quality-v1`. Recovery checkpoint: `0796701`.
Stable foundation: `26cc1d1` / handoff `fb36fdf`. Read root `RESUME.md` for the
latest continuation entry and exact final checkpoint. The approved studio at
`WORLDWEAVER-URGENT-UX` / `cd4a42d` has not been replaced.

Development: http://127.0.0.1:6188/rescue/studio.html?lite
Production: http://127.0.0.1:6189/rescue/studio.html?lite

## What works

Describe -> generate -> explore -> branch/edit/return -> save/reload -> JSON/GLB
export. Native SceneSpec v1 now supports five architecture families (approved
chalets, Mediterranean courtyard, three-form coastal mix, timber cabins, modern
residences), three biomes, valley/hill/coastal terrain, up to twelve homes plus
church, connected streets, door gardens, river/sea/no water, wind, animated water,
lighting/time/fog, four palettes and riverside/harbor/woodland/estate layouts.

The inherited numeric house clamp and missing English twelve were reproduced
and bypassed at the rescue boundary. The coastal acceptance prompt now creates
all twelve safely grounded homes; fulfillment metadata records actual counts,
rejected attempts and archetypes. Over-limit requests refuse explicitly.

Vegetation is instanced Quaternius Standard CC0 geometry with real branched pines,
woodland trees, ferns, flowering shrubs, flowers, grass and rocks. No production
cones. Existing optimized Poly Haven fir and Kenney cone candidates were rejected.
Actual local render evidence and exact URLs/hashes/licenses are committed.

Water uses two moving normals, depth/shore coloration and small waves on a
standard PBR surface. Ground never receives GPU displacement. The actual village
comparison favored this implementation over Water2: about 0.9s vs 1-1.9s per
completed SwiftShader frame after warmup, 108 vs 232 draws, 458k vs 1.347M triangles.
These numbers are software diagnostics, not owner GPU FPS. GLB exports the static
ordinary scene; custom water/wind animation requires the running studio.

## Run and verify

```
npm.cmd ci
node scripts/fetch-rescue-assets.mjs
node scripts/package-rescue.mjs
node node_modules/vite/bin/vite.js preview --config rescue/stable.vite.config.ts --port 6189 --strictPort
node node_modules/vitest/vitest.mjs run --config rescue/vitest.config.ts
node scripts/verify-rescue.mjs http://127.0.0.1:6189/rescue/studio.html?lite
node scripts/quality-world-review.mjs
node scripts/quality-director-review.mjs
node scripts/quality-water-review.mjs
```

Run heavy tasks sequentially on this 8 GB machine. Use the installed Playwright
headless shell; ordinary Chrome channel stalled. Asset packaging copies an exact
allowlist and emits hashes/licenses. Never copy the entire public asset library.

70 focused tests passed, including ten seeds per new catalog family and a real
HTTP proxy using a recorded upstream response. All 37 browser workflow checks
passed on the development engine, including navigation/bridge, regeneration,
GPU cleanup, future edits/return, persistence, JSON and GLB reimport. Final
production rerun and latest background investigation status are in RESUME.md.
Genuine A-D PNGs and animation comparisons live in `rescue/evidence/quality`.
Do not equate these checks with owner art acceptance.

## Gemini

The studio now calls POST `/api/studio/scene`, not the legacy eight-house
`/api/director/worldgen`. The native schema controls the actual renderer, never JS.
`rescue/director-plugin.ts` reuses existing server config and bounded retries.
Key remains in the server header only. Bad/unsupported/count-mismatched proposals
preserve the visible world. Local mode is clearly labeled non-AI.

No credentials are configured here. The secure owner test is prepared:
`node scripts/rescue-live-check.mjs`, followed by visible Gemini generation.
Recorded model/transport tests do not prove live Gemini availability. Static
frontend hosting alone cannot supply this server route. Never expose keys via
VITE variables, screenshots, chat or Git.

## Quality and remaining gates

Balanced/high modes retain professional assets, with native tree budgets 105/165
scaled by requested density. Forced software rendering uses 55% of those budgets,
800px width and basic cached shadows, labeled in the UI. Completed software world
frames remain slow (about 1.5-2.5s in the latest A-D diagnostic). Native GPU
responsiveness is unverified. Do not present gl.finish submission timings as FPS.

A tilted-camera cube-background failure is fixed in the isolated renderer by
direct display of the SAME approved HDR through Three's official equirect shader.
PBR lighting remains HDR/PMREM. Inspect sky-normal.png and the fresh generated-cube
diagnostics. The approved homepage implementation and product interface are intact.

Image-to-World now uses POST `/api/studio/image-world`: local PNG/JPEG preparation,
explicit Gemini upload, closed scene controls and fingerprint-only provenance.
Actual upload/render/branch/save/GLB workflow passes 17 browser checks with recorded
vision responses. That proves plumbing, not live semantic vision; the live test
remains an owner gate. Unsupported references preserve the current world.

Current-world transformations use `/api/studio/transform` or bounded local edits.
They retain seed, unspecified controls, original and safe camera/foot position.
Fourteen browser checks and twelve targeted director/transform tests pass.
The latest complete unit run had scheduling timeouts; RESUME.md records them.

Dense distant stands now use genuine renders of the SAME native CC0 tree models.
The local comparison added 765 trees with nearly unchanged completed software
frame times (about 2.1s before and after), and promotes native models near the
camera (12 software / 32 balanced / 48 high). No cone fallback. Source and derived
hashes are in the impostor manifest. Final A-D counts/grounding/framing pass again.
The detailed 3D hero-tree budget and capped promotions bound heavy geometry.

Owner gates: visual acceptance, laptop GPU run, live Gemini and approved-studio
integration. Preserve old World Morph/Causal Ledger/HumanLens source; their event
graphs are not integrated and must not be claimed. Preserve the approved interface
EXACTLY; the rescue UI is only an engineering harness, not a replacement design.
Parallel Futures is a genuine alternate design, not a forecast.

Official criteria and deadline are recorded in `SUBMISSION.md` with the primary
rules link. Audit genuine `.kiro` and `docs/submission/KIRO_EVIDENCE_PACK.md` history;
this Codex rescue is not new Kiro activity. No push/publication/deployment is done.
