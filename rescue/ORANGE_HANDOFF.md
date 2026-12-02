# Orange: finish the submission from the stable rescue

Branch: `rescue/principal-stable-worlds`. Tested engine checkpoint: `26cc1d1`.
Earlier foundation checkpoint: `3555746`. Use `26cc1d1` plus the subsequent handoff
documentation commit at branch HEAD. All 37 production browser checks and 28
focused unit checks pass; root typecheck and production packaging also pass.

## Working product

Production preview: http://127.0.0.1:6189/rescue/studio.html?lite
Development: http://127.0.0.1:6188/rescue/studio.html?lite

```
npm.cmd ci                              # fresh clone only
node scripts/fetch-rescue-assets.mjs    # missing public assets only; free CC0
node scripts/package-rescue.mjs
node node_modules/vite/bin/vite.js preview --config rescue/stable.vite.config.ts --port 6189 --strictPort
```

Keep the preview terminal running. For development use:
`node node_modules/vite/bin/vite.js --config rescue/stable.vite.config.ts`.
`dist-rescue/` is a complete static frontend with a 15.6 MiB selected asset set,
hash manifest, CC0 attribution/license and Three.js MIT license. Gemini needs the
existing server-side Director; static hosting alone supplies local generation only.
No publication or remote push has been authorized.

## Verified architecture and protected boundaries

- Standard Three.js only; approved PBR chalet/church builders, HDR/PMREM and ACES.
- `HeightField` is the actual rendered triangle surface. Raycaster independently
  agrees with its interpolation. Pads cover measured eaves/balconies as well as walls.
- One candidate world is built/audited before replacing the visible world.
- Instanced vegetation and static geometry are disposed on replacement. No LOD
  morphing, GPU-only terrain displacement or external terrain renderer in this core.
- Three-dimensional export is ordinary GLB; world JSON preserves editable specs.
- Keep `rescue/src/spec.ts`, `terrain-core.ts`, placement audit, export and tests
  intact. Do not reintroduce absolute `/tmp` dependencies or centre-only grounding.
- Approved studio and its Git checkpoint remain unchanged. Yellow contract is separate.

## Supported scope

Validated `SceneSpec` v1 controls seed, alpine/temperate/coastal biome, valley/hills/
coast relief, chalet/courtyard architecture, 0–12 homes, optional church and bridge,
river/sea/no water, vegetation density, day/dawn/sunset/night, clear/fog conditions.
The local English/Arabic interpreter is explicitly labelled non-AI. Gemini reuses
`POST /api/director/worldgen` and validates its structured output again in the client.
Unsupported main structures are rejected; omitted secondary features are listed.

Parallel Futures is an implemented small subset: branch into a quieter design,
edit the branch with new prompts/seeds, save/export it, return to its intact original.
It is a design alternative, not a forecast or the full old WorldStore futures system.

## Checks (run sequentially on the 8 GB laptop)

```
npm.cmd run typecheck
node node_modules/vitest/vitest.mjs run --config rescue/vitest.config.ts
node scripts/package-rescue.mjs
node scripts/verify-rescue.mjs http://127.0.0.1:6189/rescue/studio.html?lite
```

Evidence: `rescue/evidence/browser-verification.json`, initial/alternative-angle/
street/regenerated/coastal/forest/parallel-future/export-reimport PNGs. Compilation
and numeric checks do not replace inspecting these images. Current geometry and
workflow checks pass; owner art acceptance and hardware FPS are still pending.
The stylized conifers are deliberate: old simplified needle geometry failed visual
review. Do not describe this as photoreal vegetation.
The automated script uses the installed Playwright headless shell. A fresh machine
needs that browser installed once before running the script; product browsing uses
its normal WebGL browser. Keep browser/build/unit runs sequential.

## Exact remaining actions

1. Owner reviews the preview and art direction on the actual laptop; record hardware
   responsiveness separately from the software-WebGL test measurements.
2. Start the server in the owner's existing Gemini-configured environment. Keep the
   key server-side; never put it in VITE variables, chat, screenshots or Git.
   Run `node scripts/rescue-live-check.mjs`, then generate once in Gemini mode and
   verify the visible requested count/biome/time. Current environment has no key.
3. Integrate through Yellow's contract in an isolated studio branch. Do not overwrite
   the approved workspace. Re-run the browser workflow after integration.
4. Refine composition/vegetation only with screenshot comparisons; preserve support
   planes, shared world coordinates, camera collision and disposal. The approved
   reference's river material/landscaping is the highest-value art reference; its
   captured 10M-triangle scene cannot simply become the laptop generation default.
5. Prepare real Kiro-use evidence from `.kiro` and `docs/submission/KIRO_EVIDENCE_PACK.md`.
   This rescue was done with Codex; do not relabel it as new Kiro work.
6. Owner approves any external publication/push. Rehearse the complete demo with no
   manual repairs. Consult `SUBMISSION.md` for verified official requirements.
