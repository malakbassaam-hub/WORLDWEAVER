# Design: Photoreal Alpine Village slice

## Decisions

| Topic | Choice | Rejected and why |
|---|---|---|
| Engine | Keep three.js 0.187 (existing engine) | Engine migration: not authorised |
| Page | Separate `photoreal.html` + `src/photoreal/` | Replacing the studio default (R7) |
| Lighting | Poly Haven `alps_field` 4k HDRI for IBL and background; DirectionalLight aligned to the HDRI sun with 4096 shadow map; ACES tone mapping | Procedural Sky only: flat, no real reflections |
| Vegetation | Poly Haven fir_tree_01 (3 variants), simplified 465 MB → 6.4 MB with gltf-transform (meshopt, WebP), drawn with InstancedMesh | pine_tree_01: 905 MB, simplifier exceeded its 4 GB WASM memory |
| Buildings | Procedural chalets from real-scale parts with CC0 PBR textures (plaster, dark timber, roof tiles, rustic stone) | No free, licence-clear alpine chalet GLB reachable without a login (Sketchfab/Fab need accounts) |
| Water | three.js `Water2` (reflection + refraction + flow maps, MIT) | Flat transparent plane |
| Terrain | Heightfield with slope/height texture splatting (grass, rock, snow) in a patched MeshStandardMaterial | Single texture |

## Risks
- Machine: 7.7 GB RAM, about 0.8 GB free during work; headless capture uses
  SwiftShader, so frame rates are not hardware numbers.
- Procedural buildings are the largest realism risk; they are judged on the
  rendered screenshots, not on intent.
