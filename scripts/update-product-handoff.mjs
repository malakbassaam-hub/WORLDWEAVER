import fs from 'node:fs/promises';import{execFileSync}from 'node:child_process';
const read=async file=>JSON.parse((await fs.readFile(file,'utf8')).replace(/^\uFEFF/,''));
const live=await read('product/evidence/integrated-verification.json'),home=await read('product/evidence/home-regression.json'),featured=await read('product/evidence/featured-verification.json'),prod=await read('product/evidence/production-verification.json'),units=await read('product/evidence/unit-current.json'),protectedStudio=await read('product/evidence/original-protection.json');
for(const [name,report]of Object.entries({live,home,featured,prod}))if(report.result!=='PASS')throw new Error(name+' is not PASS');if(!units.success||units.numFailedTests)throw new Error('Unit verification is not PASS');if(protectedStudio.trackedChanges.length)throw new Error('Original workspace changed');
const commit=execFileSync('git',['rev-parse','--short','HEAD'],{encoding:'utf8'}).trim();
const fps=prod.performance.map(p=>`${p.stats.quality}: ${p.fps.toFixed(1)} FPS, p95 ${p.p95ms.toFixed(1)} ms, ${p.stats.triangles.toLocaleString('en-US')} triangles`).join('; ');
const facts=`## Current integrated product — December 3, 2026

Branch **final/integrated-studio**. Latest code checkpoint at handoff generation:
**${commit}**; use git log for a later documentation checkpoint. The complete live
integration was preserved first at e2b8137 and f5ac5b4. Original approved source
remains recoverable at cd4a42d; earlier engine e94e5ff / handoff15f282d and stable
rescue26cc1d1/fb36fdf remain preserved. No original workspace write occurred.

Final preview: **http://127.0.0.1:6190/product/studio.html**.
The OWNER's existing terminal owns this server and Gemini key in process memory.
Keep it open. Do not kill/restart it, read its environment, ask for the key again,
or create another server on6190. Health last checked liveReady=true, model
gemini-3.5-flash-lite. Keyless production verification used a separate local6191
process; no production-live credentials were supplied or inferred.

### Delivered and actually verified

- **PASS:** ${live.checks.length} actual integrated workflow checks, no fixtures for AI.
  Five real Gemini requests: coastal12, villa6/gardens, Arabic8, image-only Alpine
  photograph and architectural reference. All HTTP200/one attempt. Two image
  fingerprints and supported scene interpretations differ meaningfully.
- **PASS:** ${units.numPassedTests} focused units, zero failed. Product/server TypeScript
  and the production build passed. Exact CPU terrain, measured pads, bounded
  counts, strict schemas, rejection paths and transforms remain covered.
- **PASS:** full original homepage density, 14,336,627 triangles. World comparison
  zero changed pixels/1,296,000; interface comparison zero after masking only the
  operational status text. No threshold/assertion was weakened. Original assets
  and six source modules are separately preserved with hash manifests.
- **PASS:** ${featured.checks.length} featured checks, original castle renderer/geometry/environment,
  no missing assets. Adaptive Living's initial empty view was diagnosed from real
  screenshots: authored versus centered walk coordinates and floor offset. The
  adapter now aligns the floor and opens inside the first resolved room. Asset
  loading alone was insufficient; image richness/reset checks now guard this.
- **PASS:** ${prod.checks.length} packaged Node/static checks,128 exact asset hashes (58.6MiB),
  Local villa generation, transforms, exact original restore, gallery/reload,
  featured scenes, correct503without key, same-host HTTPS origin support,
  cross-origin403 and no source/dotfile exposure. No browser errors/missing assets.
- Native Intel UHD D3D11 at1440x900: ${fps}. One in-flight GPU fence is retained.
  Physical-display feel/art approval remains the owner's review, not inferred PASS.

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
Arabic count words; requests are bounded0..12, not prompt-specific outputs. Villa
silhouettes include pavilion/tall/staggered wings, glazing, pool, pergola and terrace.
Landscaping includes real planted borders and curved entrances. Terrain/pad/LOD/
water architecture remains the proven rescue engine. Main native pacing accepts
0.5ms RAF quantization at the30Hz deadline; queue fencing is unchanged.

Native document: {format:'worldweaver.world',version:1,spec,original}. Browser
gallery key worldweaver.product.worlds.v1 is isolated from legacy saved data.
Native export/import stays editable; GLB is static/embedded, max40MB, rejects
external URLs and disables editing/walking. Actual23,430,016-byte GLB round trip
passed. Animation is intentionally not promised in the exported GLB.

Production: npm.cmd run build:product -> dist-product/server.mjs +site/;
npm.cmd run start:product ->127.0.0.1:6191. Server-only runtime GEMINI_API_KEY,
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

Original audit: HEAD ${protectedStudio.head}, zero tracked differences. Existing
untracked owner files were left alone. No remote push, publication, purchases,
external messages or competition submission occurred. No subagents were used.

### Remaining tasks and exact next step

No further core implementation is required for the verified supported journey.
Read docs/submission/PRODUCT_READINESS.md for Devpost copy, exact limits, official
rules and the2:40demo plan; README.md for dev/prod/key setup;
docs/submission/ATTRIBUTION.md for licenses. Runtime assets are explicitly tracked,
hashed and packaged, so a fresh checkout does not depend on ignored owner assets.

The next concrete step is OWNER visual acceptance at the6190preview: create six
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

`;
const resume=await fs.readFile('RESUME.md','utf8'),start=resume.indexOf('## ACTIVE final integration sprint'),end=resume.indexOf('## Preserved earlier engine record');if(start<0||end<start)throw new Error('Resume anchors changed');await fs.writeFile('RESUME.md',resume.slice(0,start)+facts+resume.slice(end));
for(const file of ['rescue/ORANGE_HANDOFF.md','rescue/YELLOW_INTEGRATION.md']){const old=await fs.readFile(file,'utf8');await fs.writeFile(file,facts+'---\n\n## Historical engine handoff (superseded by current integrated record above)\n\n'+old);}
await fs.appendFile('product/SPRINT.md','\n\n'+facts);
await fs.appendFile('rescue/ENGINEERING.md',`\n\n## Final integration closure — December 3, 2026\n\nIsolated approved-interface integration, actual live text/Arabic/two-image checks,\nfull-density homepage zero-pixel regression, persistence/export round trip and\npackaged Node/static validation completed. ${units.numPassedTests} units pass. See root RESUME.md\nfor current facts; older pending live/integration journal items above are superseded.\nOriginal workspace remains unchanged. Public deployment, physical-display art\nacceptance, Kiro evidence corroboration, video and submission remain owner tasks.\n`);
console.log('Updated RESUME and Orange/Yellow with verified current product facts.');
