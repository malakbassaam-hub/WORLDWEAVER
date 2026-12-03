import fs from 'node:fs/promises';
const note=`## Emergency creative-generation repair — December 3, 2026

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

Ten new targeted units pass. Six actual live UI cases pass: detailed coastal12,
Arabic mountain8, castle kingdom+6homes, castle image upload, and two unfamiliar
creative descriptions (7 timber hideaways;9 courtyard/coastal dwellings). No
fixtures replace these calls. See product/evidence/repair/live-acceptance.json.
The two unfamiliar prompts were retried after a temporary local server-connection
failure; the previous castle world stayed intact. Existing148checks were not rerun.
Final production build and product/server TypeScript pass; selected runtime assets
remain128/58.6MiB. Read final-render-check.json for the post-framing/coastal recheck.

KIRO_USAGE.md audits explicit historical Kiro attribution at8db8771, setup1e03dff,
and evidence9c4d043, and distinguishes this Codex repair. README links it. Owner
screenshots are genuine owner-held evidence, not fabricated or claimed inspected.

Preview: http://127.0.0.1:6190/product/studio.html (owner's live key-owning terminal).
Deployment: npm.cmd run build:product, then node dist-product/server.mjs with
server-side GEMINI_API_KEY, HOST/PORT and same-origin HTTPS hosting. No publication
performed. Remaining limits: bounded catalog, one castle landmark,12homes, static
GLB, approximate image inspiration; boats/people/particles/unique fantasy objects
may be omitted with notes. Legacy Morph/Ledger/HumanLens remain unconnected.

Next action: owner acceptance and authorized deployment/video/submission today.
Do not restart development or repeat successful tests without an affected defect.

`;
for(const file of ['RESUME.md','rescue/ORANGE_HANDOFF.md','rescue/YELLOW_INTEGRATION.md']){const old=await fs.readFile(file,'utf8');await fs.writeFile(file,note+'---\n\n'+old);}
await fs.appendFile('rescue/ENGINEERING.md','\n'+note);
await fs.appendFile('README.md','\nCreative generation now retains supported components and discloses omitted details.\nA seeded multi-tower castle landmark reuses the original architecture. Exact image\nreconstruction, arbitrary objects and simulations remain outside the catalog.\n');
