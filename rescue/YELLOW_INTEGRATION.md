# Yellow: product-quality integration contract

Source branch: `rescue/product-quality-v1`; recovery checkpoint `0796701`.
Read root `RESUME.md` for newer fixes and final acceptance. Stable rescue remains
recoverable at `26cc1d1` / `fb36fdf`. Approved studio `cd4a42d` and workspace
`WORLDWEAVER-URGENT-UX` must remain unchanged until owner acceptance. Integrate in
an isolated checkout. No push, publication or deployment is authorized.

## Attach one world to the existing renderer

```ts
import {validateSpec,interpretScene} from './rescue/src/spec';
import {buildWorld,auditWorld} from './rescue/src/world';
import {loadTree,plant,animateVegetation} from './rescue/src/vegetation';
import {animateWater,waterReady} from './rescue/src/water';

await loadTree(); // once per renderer/session
const spec=validateSpec(await interpretScene(prompt,useGemini,signal));
const candidate=buildWorld(spec);
const audit=auditWorld(candidate);
if(!audit.ok){candidate.dispose();throw new Error(audit.errors.join('; '));}
plant(candidate,true,isSoftwareRenderer);
scene.add(candidate.root);
previous?.dispose();
previous=candidate;
// Each paced visible frame:
animateWater(seconds);
animateVegetation(seconds);
renderer.render(scene,camera);
```

Reuse the approved studio's one Three.js instance, scene, camera and renderer.
No second canvas, external terrain runtime or GPU displacement of the ground.
Include rescue sources and existing `src/photoreal/{buildings,pbr,batch}.ts`,
`src/render/scenekit-{buildings,materials}.ts` dependencies and
`src/worldgen` interpretation dependencies with original relative paths. Follow
actual imports rather than selectively copying one builder and omitting helpers.

`World.field.height(x,z)` is the exact rendered CPU triangle surface. Grounding
pads cover complete measured eaves/balconies. `walkHeight` additionally samples
actual bridge support. Keep metres, +Y up, X/Z horizontal and identity root
transform. Use full building bounds for collision and framing. Audit before
replacement; always dispose rejected candidates and old worlds.

## Presentation and animation

Mirror `rescue/src/studio.ts`: ACES exposure .95, approved Alpine HDR/PMREM,
non-Alpine Sky backgrounds, sun/hemisphere, time/fog, cached shadows and camera
clearance. Do not reuse Alpine background for every biome. The isolated renderer
uses `alpinePanorama` to display the SAME approved HDR directly with Three's
official equirect shader, fixing the generated-cube tilt failure in software GL.
Keep the approved initial homepage and interface EXACTLY intact. The rescue UI is
only an engineering harness; do not transplant its layout into the product.

Call both animation functions during exploration. Use bounded cadence, suspend
when hidden, retain a motion pause control, and avoid a tight unbounded RAF loop
on software GL. Native balanced/high tree budgets are 105/165 times density;
software uses 55%, 800px rendering width and basic shadows. Preserve professional
models in both modes. Hardware FPS remains an owner gate; synchronous software
readback is a diagnostic and should not be added to normal hardware rendering.

Await `waterReady()` and all world material images before visual/export capture.
Schedule redraw on texture load in an otherwise idle studio. Water animates only
its own vertices, preserving the CPU terrain and bridge coordinates.

## Scene and AI trust boundary

SceneSpec v1 adds architecture `coastal|cabin|modern` to `chalet|courtyard`, layout
`riverside|harbor|woodland|estate`, and palette `natural|warm|pastel|cool`.
`validateSpec` supplies missing layout/palette defaults to older files and rejects
unknown fields, versions, nonfinite numbers and incompatible water/bridge flags.
Counts are 0-12 homes plus optional church. Preserve explicit written/numeric
counts; expose requested/instantiated/rejected/archetype fulfillment metadata.

Mount both `directorPlugin()` and `sceneDirectorPlugin()` from the rescue Vite
config, or port `createSceneHandler` to the host Node server. The client uses
POST `/api/studio/scene`; the old WorldGen endpoint cannot carry the full catalog.
Use existing server-only credentials/config and bounded retries. The closed
schema controls actual presentation only. Refuse unsupported concepts and bad
model counts. Never execute model code, expose keys, or silently pretend a local
fallback was AI generation. Recorded tests are not live model proof.

Image adapter: `prepareReference(file)` decodes/resizes PNG/JPEG locally;
`interpretReference(prompt,image,signal)` calls `/api/studio/image-world`.
Upload occurs only on user generation. `SceneSpec.reference` defaults null or is
`{sha256,mimeType}`; raw images never persist. Unsupported references fail without
replacing the visible world. Actual upload, two architecture families, persistence,
futures and modern GLB reimport pass 17 checks with recorded vision responses.
Live semantic verification remains an owner gate. Connect the original image UI
to this adapter; preserve its approved appearance.

Transformation adapter: `transformScene(current,instruction,useGemini,signal)`
returns validated partial changes applied to the current spec. Local edits cover
time, fog, counts, architecture, vegetation and palettes; topology needs Gemini.
AI uses `/api/studio/transform` and a closed patch schema. Preserve seed, provenance,
unspecified controls, safe camera/foot pose and the intact original. Fourteen
browser checks prove application/cancel/save/return. This does not integrate the
old WorldStore Morph/Causal Ledger event graph.

Distant forest: await `loadFarVegetation()`, then call
`plantFarVegetation(candidate,vegetationAssets(),lowPower,softwareGPU)` after native
planting and before audit. Each visible render calls `updateFarVegetation(world,
camera.position)`; set `renderer.shadowMap.needsUpdate=true` when it returns true.
Native promotions are capped at 12 software / 32 balanced / 48 high. Cards use CC0
renders of the same models, with native geometry nearby. World disposal covers
owned card materials and cloned geometry; render textures and template geometry
are shared caches. Copy the impostor PNGs and manifest with the original models.

## Save, branch, export and assets

World document: `{format:'worldweaver.world',version:1,spec,original:null|SceneSpec}`.
Validate imports and browser storage; preserve storage/quota errors and the
original during future prompt/seed edits. Parallel Futures is the implemented
alternate-spec branch; it is not the old WorldStore event ledger.

GLTFExporter binary output embeds ordinary geometry/materials with max texture
512 and spec metadata. Exported GLB is a static scene asset; custom water flow and
vegetation wind do not survive as shader animation. JSON restores editable worlds.
Do not claim integration of Morph, Causal Ledger, Image-to-World or HumanLens
without their own adapters and end-to-end tests.

Serve exact paths/case from `package-rescue.mjs`: selected Poly Haven PBR/HDR,
both Three water normals, Quaternius GLBs/licenses/manifest and three sand maps.
Preserve source hashes and licenses. Unused diagnostic background files are not
production dependencies. Do not load the huge raw Poly Haven fir source.

## Acceptance

Run the 69 focused tests and all 37 browser checks after integration. Require ten
seeds, exact footprint support, all twelve coastal homes, no silent rejections,
actual camera movement/bridge crossing, future edit/return, save/reload, JSON
roundtrip and GLB reimport/cleanup. Inspect A-D frames and rendered motion, not
counts alone. Evidence is under `rescue/evidence/quality`. Owner visual approval,
actual GPU responsiveness and one live Gemini generation remain separate gates.
