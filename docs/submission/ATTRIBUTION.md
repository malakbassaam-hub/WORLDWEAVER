# Code and asset attribution

WORLDWEAVER project code is MIT; see root `LICENSE`. Keep each third-party license
with redistributed assets. No paid asset was introduced during the rescue sprint.

| Resource | Source and license | Exact local provenance |
| --- | --- | --- |
| Three.js and compatible examples/water normals | [Three.js](https://github.com/mrdoob/three.js), MIT | `node_modules/three/LICENSE`; build emits `THREE-LICENSE.txt`; package-lock pins dependency |
| PBR textures and Alpine HDR environment | [Poly Haven](https://polyhaven.com/license), CC0 | `docs/photoreal/ASSET_MANIFEST.json`, `product/APPROVED_ASSETS.json`, `product/RUNTIME_ASSETS.json` |
| Furniture models in Adaptive Living | Poly Haven, CC0 | Original photoreal manifest and selected `.scene.glb` files under `public/assets/photoreal/models/` |
| Sand material | Poly Haven `sand_01`, CC0 | `rescue/assets/sand_01/` provenance, source metadata and license |
| Native trees, shrubs, ferns, flowers, grass and rocks | [Quaternius Stylized Nature MegaKit](https://quaternius.com/packs/stylizednaturemegakit.html), Standard assets, CC0 | `rescue/assets/quaternius/MANIFEST.json` and `licenses/` |
| Distant vegetation cards | WORLDWEAVER renders of the same Quaternius models, underlying CC0 | `rescue/assets/quaternius/impostors/MANIFEST.json`, bake scripts/source hashes |
| Approved Alpine source, UI and images | Original WORLDWEAVER project, checkpoint `cd4a42d` | `product/APPROVED_MANIFEST.json`, exact source copies and 46 approved asset hashes |
| Crystal Kingdom | Original developer-authored WORLDWEAVER geometry/world | `src/worlds/crystalKingdom.ts`, original archetypes/environment, `product/FEATURED_PROVENANCE.json` |
| Acceptance screenshots | Actual WORLDWEAVER browser renders; underlying licenses above | `product/evidence/`; no generated illustrations substitute for test captures |

The production build distributes only the selected runtime allowlist. Its
`site/ASSET_MANIFEST.json` includes path, byte size, SHA-256, origin and license for
128 files. Runtime source paths are excluded from the public manifest. Assets
outside the allowlist are development/history resources, not implied runtime
dependencies. Quaternius source metadata and licenses are included in the package.

Poly Haven texture IDs include painted plaster, dark wooden planks, brown planks,
rustic stone, cobblestone, grey/clay roof tiles, white plaster, aerial grass/rock,
wood floor and floor tiles. The manifest names every actual selected file rather
than claiming the entire source library is needed. Original homepage assets live
under a separate `approved-photoreal` prefix so later engine materials cannot
silently alter that homepage.

TypeScript, Vite, Vitest, Playwright and their dependencies are development tools;
their resolved versions and packages are in `package-lock.json`. The runtime
server bundle uses Node built-ins. The browser includes Three.js with MIT license.
Gemini is an external service governed by the owner's provider account/terms, not
an open-source component redistributed by this project. API keys are not assets.

Pre-existing work must be disclosed in the submission: the original studio,
Alpine art and castle predate the final rescue sprint. Existing Kiro specs and
historical evidence remain in `.kiro/` and `KIRO_EVIDENCE_PACK.md`. Codex performed
the final rescue/integration and verification; no new Kiro session is claimed.
