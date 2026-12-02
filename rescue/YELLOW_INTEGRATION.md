# Yellow: product-quality integration contract

Source branch: `rescue/product-quality-v1`; final verified engine **`e94e5ff`**
(initial quality recovery `dffba94`).
Read root `RESUME.md` for newer fixes and final acceptance. Stable rescue remains
recoverable at `26cc1d1` / `fb36fdf`. Approved studio `cd4a42d` and workspace
`WORLDWEAVER-URGENT-UX` must remain unchanged until owner acceptance. Integrate in
an isolated checkout. No push, publication or deployment is authorized.

## Exact integration point, inspected against approved cd4a42d

The approved preview entries are `studio-product-preview.html` and
`studio-alpine-preview.html`. Both load `src/photoreal/main.ts`; their inline
`createButton` / `imageInput` handlers currently report "Prototype only".
Do not confuse this approved interface with the different `index.html` /
`src/studio/main.ts` application. `src/preview/imagination-studio-preview.ts` is
another prototype, not the approved photoreal renderer.

The next implementation step after owner art acceptance is an ISOLATED staging
checkout of cd4a42d: replace only those placeholder handler behaviors with the
validated adapters below. Retain the HTML/CSS/layout and the original photoreal
build/default camera/cinematic path byte-for-byte until the first user generation.
Do not edit the approved workspace. Keep approved renderer/scene/camera/controls
ownership in photoreal/main.ts; expose a narrow adapter rather than a second
canvas or the rescue harness UI. Preserve a reversible original-scene visibility
and presentation snapshot for "Home". Do not dispose original homepage objects.

Before activating a generated world, pause the original cinematic route, build
and audit the candidate, then switch only the generated layer. Replace original
`heightAt` navigation assumptions with `candidate.walkHeight` and measured bounds
for generated worlds. Returning Home restores the original background, lights,
camera, visible objects and cinematic controls exactly. One RAF loop owns renders;
do not leave a second rescue loop competing with original main.ts's frame().

Map existing import/export/explore/Futures/gallery controls to the tested rescue
document/controller behaviors. The existing image picker calls prepareReference;
its selected image remains local until the existing Create action. Add no new
product layout or alternate homepage. Re-run the acceptance matrix in the staging
checkout and compare the initial approved screen before any owner-approved merge.

## Attach one world to the existing renderer

```ts
import {validateSpec,interpretScene} from './rescue/src/spec';
import {buildWorld,auditWorld} from './rescue/src/world';
import {loadTree,plant,animateVegetation,vegetationAssets} from './rescue/src/vegetation';
import {loadFarVegetation,plantFarVegetation,updateFarVegetation} from './rescue/src/far-vegetation';
import {animateWater,waterReady} from './rescue/src/water';

await loadTree(); // once per renderer/session
await loadFarVegetation();
const spec=validateSpec(await interpretScene(prompt,useGemini,signal));
const candidate=buildWorld(spec);
try {
  plant(candidate,lowPower,isSoftwareRenderer);
  plantFarVegetation(candidate,vegetationAssets(),lowPower,isSoftwareRenderer);
  const audit=auditWorld(candidate); // include all native and far instances
  if(!audit.ok)throw new Error(audit.errors.join('; '));
} catch(error) {candidate.dispose();throw error;}
scene.add(candidate.root);
previous?.dispose();
previous=candidate;
// Each paced visible frame:
animateWater(seconds);
animateVegetation(seconds);
if(previous&&updateFarVegetation(previous,camera.position))renderer.shadowMap.needsUpdate=true;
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
models in both modes. Native Intel UHD D3D11 was actually measured: about 30
balanced / 29.7 high normal frames/s including final flush in two 1440x900 fixtures,
median interval ~33 ms. See performance-before/final/high.json. Physical display/owner review
remains separate; synchronous per-frame readback is only a diagnostic and must
not be added to normal hardware rendering. Mirror the current RAF deadline
scheduler: wait from frame START, cap native animation at 30 Hz in both modes,
suspend when hidden. High increases geometry/shadow quality, not submission rate.
Mirror the zero-timeout WebGL2 fence gate in studio.ts: poll before advancing an
animated frame, yield if TIMEOUT_EXPIRED, delete completed fences, then fence/flush
after rendering. Do not block clientWaitSync or issue native readPixels each frame.
Clear the invalid fence on context loss and delete the live fence on teardown.
A timer alone was insufficient: high forest queued 1.4 seconds even at 30 Hz.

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
Image-to-World has its own tested adapter above; its live semantic quality remains
unverified. Do not claim integration of Morph, Causal Ledger or HumanLens.

Serve exact paths/case from `package-rescue.mjs`: selected Poly Haven PBR/HDR,
both Three water normals, Quaternius GLBs/licenses/manifest and three sand maps.
Preserve source hashes and licenses. Unused diagnostic background files are not
production dependencies. Do not load the huge raw Poly Haven fir source.
Preserve rescue/assets/.gitattributes: licensed assets/metadata retain exact bytes
on Windows checkouts. Acceptance source hashes normalize CRLF to LF; licensed
asset, bundle and evidence hashes record exact bytes.

## Acceptance

Run the 82 focused tests, 40 browser workflow checks, 17 recorded-vision workflow
checks and 14 transformation checks after integration. Require ten
seeds, exact footprint support, all twelve coastal homes, no silent rejections,
actual camera movement/bridge crossing, future edit/return, save/reload, JSON
roundtrip and GLB reimport/cleanup. Inspect A-D frames and rendered motion, not
counts alone. Evidence is under `rescue/evidence/quality`. Owner visual approval,
physical display responsiveness and secure live text/image Gemini generations
remain separate gates. Native headless GPU measurements do not replace them.
