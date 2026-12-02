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

69 focused tests passed, including ten seeds per new catalog family and a real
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

A background issue in an added elevated river camera pose remains under targeted
investigation at the recovery checkpoint; normal opening/street panorama views
were correct. Inspect current RESUME.md and sky-isolation PNGs before acceptance.
The original panorama is preserved; attempted display workarounds were reverted.

Owner gates: visual acceptance, laptop GPU run, live Gemini and approved-studio
integration. Preserve existing World Morph/Causal Ledger/Image-to-World/HumanLens
source; they are not integrated in this smaller renderer and must not be claimed.
Parallel Futures is a genuine alternate design, not a forecast.

Official criteria and deadline are recorded in `SUBMISSION.md` with the primary
rules link. Audit genuine `.kiro` and `docs/submission/KIRO_EVIDENCE_PACK.md` history;
this Codex rescue is not new Kiro activity. No push/publication/deployment is done.
