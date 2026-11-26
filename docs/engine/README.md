# WORLDWEAVER shared world engine

One engine builds both the developer-written HUMANOVA exhibits and the worlds users describe in words.

```
 sentence --Gemini (one structured request)--> ScenePlan --fromPlan--+
                                                                       v
 HUMANOVA exhibit (written WorldSpec) ---------------------------> WorldSpec
                                                                       |
                       World Orchestrator (src/engine/orchestrator.ts)
   Architecture Provider -> Spatial Coordinator + Environment Provider -> Quality Validator
                                                                       |
                       SceneLayout -> core WorldEvents (reducer) -> three.js renderer
```

| Specialist | Primary | Fallback / failure rule |
|---|---|---|
| Architecture | `pascalProvider`: wall centre lines from room rectangles, corner and T-junction geometry from Pascal Editor's wall code (vendored) | `boxProvider` (butt joints). Used when the primary throws or returns a degenerate wall. |
| Asset Resolver | exact catalog id | word match on id, label and tags; no match means "unsupported", never a stand-in |
| Spatial Coordinator | anchors (wall, corner, centre, beside) with door-swing, window and collision rules, clearances | tries other positions along the wall, other walls, other sides of a table; otherwise rejects with the reason |
| Environment | lawn, patio, path, shrubs, trees, grass | none needed (decor only) |
| Validator | reachability on a 0.8 m route, 1.5 m turning circle (design heuristics, not compliance), walk-start relocation | errors are shown to the user as "Problem: ..." |

`src/scenekit/build.ts` sends every `interior` plan through `planLayout()`. The older room-box layout is used only if the engine throws, and says so in the warnings.

## Provenance labels (command bar and notices)

| Chip | Meaning |
|---|---|
| `Gemini plan · shared engine` | live Gemini produced the plan; the engine built it |
| `Offline plan · not AI` | the keyword planner produced the plan (Gemini not configured or failed); the engine built it |
| `HUMANOVA exhibit` | written by the developers as a `WorldSpec`; no model was used |

## Reuse and licences

| Item | Source | Licence | Use |
|---|---|---|---|
| Wall mitering and footprint (4 files) | https://github.com/pascalorg/editor, `@pascal-app/core` 1.1.6 | MIT, (c) 2026 Pascal Group Inc. | vendored in `src/vendor/pascal-wall/` (see NOTICE.md). The npm package needs React, react-three-fiber and drei, so only dependency-free files were taken. |
| Furniture Pack (OBJ) | Kenney, https://www.kenney.nl | CC0 | **Removed from the product on 2026-11-26** (flat, cartoon-like). `scripts/convert-kenney.mjs` stays as a development-only converter; no Kenney model is in the catalog, the public assets or the Gemini vocabulary (unit-tested). |
| Poly Haven models and textures | https://polyhaven.com | CC0 | existing catalog |
| Holodeck, Infinigen, SceneCraft, Stage, VisuWorld | papers and hackathon pages | not reused | design references only; no source was copied |

## Audit of Kilo's commit b5c106e (branch fix/urgent-ux-repair)

- Six GLBs: ArmChair_01, dining_table, potted_plant_01 and potted_plant_02 are already in the catalog (`assets-src/photoreal`, optimised copies in `public/assets/photoreal/models`). CoffeeTable_01 and modern_coffee_table_02 are new but unneeded now (`modern_coffee_table_01` is in use). **Not imported**, to avoid duplicates and about 14 MB of binaries.
- `assets/humanova/manifest.json`: imported as a planning list. Its own status is BLOCKED and every entry is a "candidate" with a generic Poly Haven URL, not a verified model URL. It records that no public-web licence was verified for the Claudia/Carla characters.
- `batch-acquire.mjs`: duplicates `scripts/fetch-scene-assets.mjs`; not imported.
- `src/ui/possibilityLab.ts`: **not integrated.** Its `generate()` does not generate anything (it sets the status text to "Generated" without calling a planner), explore and edit are empty, and `save()` exports only the prompt. It uses `any` and `innerHTML`. It does not meet the "real generation, preview, exploration, editing, Save to My Device" requirement. The Possibility Lab must be rebuilt on `commandBar` + `engineScene` + persistence export.
- The commit message mentions tests and integration contracts; the commit contains none.

## Known visual limits (owner reference images pending)

Cabinetry, toilet, roll-in shower, wall basin, grab bars, beds and wardrobe are procedural PBR recipes (src/render/engine-archetypes.ts). They are convincing at walking distance but simple; a licensed model could replace any of them once its exact URL, licence, preview and dimensions are verified. Door-head trim picks up green bounce from the sky image. Interiors are lit by image-based daylight without occlusion, so they are as bright as the outdoors.
