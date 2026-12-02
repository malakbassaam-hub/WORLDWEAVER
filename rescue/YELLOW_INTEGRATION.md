# Yellow: approved studio integration contract

Source branch: `rescue/principal-stable-worlds`; tested engine commit `26cc1d1`
(plus the subsequent handoff documentation at branch HEAD).
Do all integration in an isolated studio checkout. Approved checkpoint `cd4a42d`
and workspace `WORLDWEAVER-URGENT-UX` must remain recoverable and unmodified until
the owner explicitly approves replacement. No remote pushes or deployment.

## Rendering seam

```ts
import { validateSpec, interpretScene, type SceneSpec } from './rescue/src/spec';
import { buildWorld, auditWorld, type World } from './rescue/src/world';
import { loadTree, plant } from './rescue/src/vegetation';

await loadTree(); // once per renderer/session, before planting
const spec = validateSpec(await interpretScene(prompt, useGemini, signal));
const candidate = buildWorld(spec);
const audit = auditWorld(candidate);
if (!audit.ok) { candidate.dispose(); throw new Error(audit.errors.join('; ')); }
plant(candidate, true); // laptop density
scene.add(candidate.root);
previous?.dispose();
previous = candidate;
```

Copy the `rescue` implementation, `src/photoreal/{buildings,pbr}.ts`, and the
existing `src/worldgen` interpretation dependencies preserving relative imports.
Use one installed Three.js instance (this branch's lockfile). Do not combine the
legacy 0.185 terrain pipeline with this renderer. No second canvas or renderer is
needed: attach `candidate.root` to the studio's existing scene.

`World` exposes `field.height(x,z)` for the exact ground triangles,
`walkHeight(x,z)` for ground plus actual bridge support, `buildings[]` with measured
Box3 bounds/pads, `paths[]`, `spec`, `terrain`, `root`, and explicit resource cleanup
through `dispose()` (call once when replacing a world). Metres; +Y up; X/Z ground;
identity root transform. Do not rescale/recenter the root behind the samplers.
Await PBR texture image loading before declaring visual/export readiness. If the
studio renders on demand, schedule a new frame on `THREE.DefaultLoadingManager.onLoad`;
new texture uploads do not themselves redraw an idle canvas.

Mirror the proven lighting/camera policy in `rescue/src/studio.ts`: ACES exposure
0.95, approved HDR with PMREM for Alpine/forest, sun/hemisphere fill, coastal Sky,
cached shadows, terrain/bridge clearance and building collision. Retain all
generation changes when adjusting time/weather; spec and rendered result must agree.

## UI and persistence seam

- `interpretScene` resolves either local keywords or live Gemini. Failures preserve
  the current world; never silently claim AI fallback. It executes no generated code.
- `validateSpec(unknown)` is mandatory for browser storage, imported JSON, model
  output adapters and integration messages. Unknown fields/versions are rejected.
- Use the existing Director plugin/credentials server-side. `/api/director/health`
  reports `liveReady`. Do not inject credentials into the frontend.
- `SceneSpec` is the portable contract, not the old WorldBlueprint/WorldStore event
  graph. Do not assert compatibility with old Morph/Causal Ledger without an adapter.
- Preserve original+alternate specs for Parallel Futures; new prompt/seed edits
  apply to the active future until the user returns to the original.
- World file: `{format:'worldweaver.world',version:1,spec,original:null|SceneSpec}`.
  Save library entries include id/date/spec/original. Preserve local error handling
  for corrupt files, full storage and quota failures.
- Use `GLTFExporter` with ordinary root geometry, binary output and embedded
  textures (maxTextureSize 512). Preserve `root.userData.spec`. Exported GLB is a
  scene asset; JSON is the editable-world restore format.
- Serve all used assets at `/assets/photoreal/...` and `/rescue/assets/...`, with
  the same origins/path casing in development and production. `package-rescue.mjs`
  is the exact selected asset list; its manifest records hashes and licenses.

## Acceptance after integration

Port/run `scripts/verify-rescue.mjs` against the integrated page, preserving the
`window.__rescue` verification adapter or an equivalent test seam. Require ten
seeds, footprint audits, orbit/street/walk/bridge, future edits+return, reload save,
JSON download/import and GLB reimport; inspect all four required views plus the
reimported scene. Run heavy tests sequentially. Owner approves art and hardware
performance; a live key is still needed for the final Gemini demonstration.
