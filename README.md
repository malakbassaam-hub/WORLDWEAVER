# WORLDWEAVER

**Public studio:** [Open WORLDWEAVER](https://worldweaver-dgkb.onrender.com)

Release evidence and remaining submission tasks are in [release/STATUS.md](release/STATUS.md).

Dream it. Create it. Step inside.

Describe a world in English or Arabic, or upload an image for inspiration. Explore
an actual 3D environment, transform it, compare Parallel Futures, save it and
export an editable world document or static GLB. The integrated product retains
the approved Alpine studio and the original authored Crystal Kingdom castle.

## Start the integrated studio

Requires Node.js 24+, a modern WebGL2 browser and npm. A native GPU is recommended.
From a fresh checkout:

```sh
npm ci
npm run dev:product
```

Open **http://127.0.0.1:6190/product/studio.html**. Without a server key, the UI
selects **Local procedural** generation. This mode works without an AI service;
it uses supported keyword controls and is explicitly labeled. The rescue page
and legacy root application are engineering/history entries, not the final demo.
On Windows use `npm.cmd` if PowerShell's script execution policy blocks npm.ps1.

### Real Gemini generation

The Node server reads `GEMINI_API_KEY` only at runtime. Never put a key in source,
chat, browser variables, screenshots or an export. To launch securely in Windows
PowerShell from this checkout:

```powershell
$env:GEMINI_API_KEY=[Net.NetworkCredential]::new('',(Read-Host 'Gemini API key' -AsSecureString)).Password
try { node scripts/start-worldweaver.mjs } finally { $env:GEMINI_API_KEY=$null }
```

Keep that terminal open. Integration settings shows the actual connection. The
current verified model is `gemini-3.5-flash-lite`; `GEMINI_MODEL` can override it.
Do not run a second dev server on 6190. If the owner-started server is already
running, use it. Requests are serialized, with at least five seconds between
attempts, bounded timeouts and limited retries for transient provider failures.
Provider access, quotas and future model availability depend on the owner's
account. No paid service or quota increase is required by this project.

A keyless health check is `GET /api/studio/health`. The API returns a readable 503
when AI is unavailable; it never silently substitutes a recorded or Local answer.
The integrated product does not use the legacy recorded-response demo endpoint.

## Try the full journey

1. Describe: `Six luxurious contemporary villas with landscaped gardens and elegant pathways`.
2. Create, then open Workspace for overview, street view and Explore. Walk with
   WASD, drag to look, hold Shift to move faster and Escape to exit.
3. In Create choose Transform and request `At sunset`. Lighting edits retain the
   same geometry and terrain. Other edits retain unspecified controls and seed.
4. Create a Parallel Future, compare both designs and restore the original.
5. Save to My Gallery. Reload and open the saved world. Export world JSON to keep
   an editable backup, or export GLB for a static 3D asset.
6. Add image inspiration, select a PNG/JPEG and press Create. The preview remains
   local until Create sends it to Gemini. Use two distinct references to compare
   how supported visual features influence the generated environment.

Native JSON restores editability and an optional original comparison. GLB import
supports embedded binary glTF 2 up to 40 MB; external resource URLs are rejected.
Imported GLB supports orbit and export, not procedural editing or terrain walking.
Water, wind and cloud animation remain in the running studio, not static GLB.
Gallery is local to this browser/origin, limited to 24 saves and approximately
1 MB. Use JSON exports for backup and transfer; there is no cloud account.

## Supported scope and honest limits

Six distinct architecture families: chalets, courtyard homes, coastal houses,
timber cabins, modern residences and contemporary villas. Supported landscapes
include Alpine valleys, temperate hills, forests and coasts; up to twelve homes
plus an optional landmark, connected paths, planted gardens, rivers and sea.
Native plant meshes, vegetation LOD, animated water, clouds, time/weather,
terrain grounding and safe walking run on the shared renderer.

Image guidance creates an interpretation within this catalog, not an exact
reconstruction. PNG/JPEG input is limited to 10 MB, prepared to at most 1024 px
and 2 MB. Tropical islands/palms, arbitrary object synthesis and generated
furnished interiors are unavailable. Unsupported requests are disclosed rather
than advertised as successful generation. The castle and Adaptive Living are
preserved developer-authored exhibits, not image-generated results. Adaptive
Living's accessibility features express design intentions, not code compliance.

Legacy HumanLens, Causal Ledger and World Morph remain in source but are not
connected to the integrated scene format; their controls are unavailable. This
release does not claim photorealism or unlimited generation.

## Build and run production locally

```sh
npm run build:product
npm run start:product
```

Open **http://127.0.0.1:6191/**. The build checks product/server TypeScript,
validates every runtime asset's SHA-256, bundles the browser and standalone Node
server, and copies the explicit licensed asset allowlist. Output:

- `dist-product/server.mjs`: standalone Node HTTP/API server, no Vite at runtime.
- `dist-product/site/`: product pages, bundles, selected assets, license and manifest.

The server defaults to loopback port 6191. Set `HOST=0.0.0.0` and the hosting
provider's `PORT` for deployment. Set `GEMINI_API_KEY` as a server-side runtime
secret; optionally `DIRECTOR_MODE=live`. Both pages and API must share one origin.
Use HTTPS through the host's reverse proxy. A static-only upload cannot provide
live Gemini. Dockerfile supplies a Node 24 multistage deployment configuration:

```sh
docker build -t worldweaver .
docker run --rm -p 3000:3000 --env GEMINI_API_KEY worldweaver
```

Public HTTPS hosting on Render and four real Gemini calls passed fresh browser
acceptance on December 3, 2026. Read [public evidence](release/STATUS.md). Docker
execution remains unverified. The owner records the video and submits Devpost. Public AI endpoints also need host-level abuse/rate controls
and an owner-approved provider quota. The built-in guard serializes requests per
server process; it is not a multi-instance account-level quota manager.

## Verification and provenance

```sh
npm run test:product
node node_modules/typescript/bin/tsc --noEmit -p product/tsconfig.json
node scripts/verify-production.mjs
```

Browser scripts use the existing Playwright Chromium cache on this Windows QA
machine; they do not install a browser. Run heavy checks sequentially. The live
acceptance script `scripts/verify-product.mjs` makes five real provider requests
and needs the configured dev server. `scripts/verify-approved-home.mjs` compares
full-density original and integrated homepage pixels. Do not rerun live tests
merely to obtain fresh timestamps or consume provider quota unnecessarily.

Read [product readiness and video plan](docs/submission/PRODUCT_READINESS.md),
[current resume](RESUME.md) and [attribution](docs/submission/ATTRIBUTION.md).
Actual reports and screenshots are in `product/evidence/`. Read each report's
result and scope: source compilation is not visual acceptance, recorded tests
are not live AI evidence, and native headless GPU results are not owner approval.

Architecture: `product/` connects the approved UI and renderer to `rescue/src/`'s
validated deterministic generator. `server/product.ts` serves the same director
handler in production. `product/approved-source/` and manifests preserve the
approved source baseline; `product/approved/` exposes a narrow integration hook.
The original approved workspace is never edited. `rescue/` is the engineering
harness. Earlier root-application instructions are preserved in
[the legacy README](docs/LEGACY_STUDIO_README.md).

MIT project code. Third-party assets retain their own licenses. The original
Alpine source and exact asset copies are recorded against approved checkpoint
`cd4a42d`. Kiro specifications/steering and historical evidence are preserved in
`.kiro/` and `docs/submission/KIRO_EVIDENCE_PACK.md`; the final rescue/integration
was performed with Codex and must not be relabeled as Kiro usage.

Verified historical Kiro contributions: [KIRO_USAGE.md](KIRO_USAGE.md).

Creative generation now retains supported components and discloses omitted details.
A seeded multi-tower castle landmark reuses the original architecture. Exact image
reconstruction, arbitrary objects and simulations remain outside the catalog.
## Competition release

The accepted implementation is d1b96a0. The public competition branch is
`release/competition-2026`; source/development checkpoints remain preserved.
See [release status](release/STATUS.md), [submission text](release/DEVPOST.md),
[video storyboard](release/VIDEO_STORYBOARD.md), and [compliance](release/COMPLIANCE.md).
The release excludes unused legacy HUMANOVA model binaries whose redistribution
rights were not verified. These exclusions do not affect the approved studio,
its original featured worlds, or the runtime asset allowlist.
