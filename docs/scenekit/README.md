# Realistic scene generation (scenekit)

Natural-language prompt -> realistic 3D scene, inside the existing studio.
Branch `integration/worldgen-ux-1122`. Not merged.

## Pipeline

```
prompt --(Gemini, /api/director/scene)--> ScenePlan   (asset ids + counts + rooms; NO coordinates)
       --(parseScenePlan, strict)------> validated plan, warnings for every dropped/clamped item
       --(layoutNeighborhood / layoutInterior, deterministic)--> placed objects
       --(buildScene)------------------> core WorldEvents (entities) + ground/sky blueprint
       --(WorldStore / replaceSession)-> studio (undo, ledger, futures, Director edits, save file)
```

- Gemini only chooses from the catalog (`src/scenekit/catalog.ts`): 56 entries,
  each with semantic tags, environment (exterior/interior), placement kind,
  real height and footprint, and rooms it belongs in.
- Every object is an ordinary core entity with archetype `asset.<id>` (CC0
  Poly Haven glTF, optimised) or `arch.<id>` (procedural PBR: textured
  buildings with windows, doors, roofs; room shells with openings; kitchen
  counters, reception counter, exam couch, fixtures).
- The ground/sky/sun/fog come from a flat blueprint (same `BlueprintStore`
  and save-file path as WorldGen worlds).
- Gemini never produces meshes. The 3D objects are existing models and
  deterministic procedural geometry. The UI labels this ("Gemini plan ·
  deterministic layout"). A keyword plan is labelled "Keyword plan · not AI".

## Use it (no agent needed)

1. `npm run dev`, open http://127.0.0.1:5173
2. Dock: **World Generator** -> **Realistic scene** -> source **Gemini AI**
   (needs the key, below) or **Deterministic** -> type a prompt -> **Plan scene**
   -> read the card and the "Not shown or adjusted" list -> **Build this scene**.
3. Explore: orbit/zoom, **Explore World** (top bar), click objects, Inspector.
4. Edit in words: **AI World Director** tab -> Edit -> e.g. "add two benches
   near the first house", "remove the nearest tree", "make the apartment
   building twice as big" (needs live Gemini).
5. Save: **World File** -> Save; reload; Restore.

### Live Gemini (PowerShell 5.1, key never echoed or stored)

```powershell
cd C:\Users\user\WORLDWEAVER-WORLDGEN-UX-1122
$sec = Read-Host 'Gemini API key' -AsSecureString
$env:GEMINI_API_KEY = [Runtime.InteropServices.Marshal]::PtrToStringBSTR([Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec))
$env:DIRECTOR_MODE = 'live'
npm run dev
```

One-call live check (writes `test-results\live-scene.json`; max 3 upstream attempts):

```powershell
npx vitest run --config vitest.live.config.ts tests/live/scene.live.test.ts
```

The key lives only in that window. Do not paste it anywhere.

## What the assets support (honest matrix)

| Scenario | Supported | Not supported (reported in the UI, never faked) |
|---|---|---|
| A. Modern residential neighborhood | Yes: street grid, 5 building types, trees, lamps, hydrants, bins, parked cars, public gardens (paths, benches, pavilion, planting) | People, playground, fountains |
| B. Accessible home | Yes: rooms, 1.8 m corridor, 1.1 m doors, wheelchair, open kitchen with counters/island/fridge/stove, accessible bathroom fixtures, big windows | No ceiling (so the plan is visible from above); no walk-through camera |
| C. Pediatric hospital | Partly: reception counter, waiting area, examination couches, play room with mats, small furniture, toys | Hospital beds, monitors, scanners, medical equipment |
| D. Ancient Egyptian | **No**: no pyramids, columns, statues, sandstone architecture in the catalog | everything specific to the setting |

## Known limits

- Lighting is the studio's sun + hemisphere + fog (no image-based lighting
  yet); interiors are lit from above, not by baked light.
- Trees are 3 % simplified; they look sparse close up.
- On a software GPU a scene with ~300 objects is slow; test on real hardware.
- Ledger, undo history and futures are not in the save file (see status.md).
- Asset acquisition: `node scripts/fetch-scene-assets.mjs` then
  `node scripts/measure-assets.mjs` (licences: `docs/photoreal/SCENE_ASSET_MANIFEST.json`, all CC0).
