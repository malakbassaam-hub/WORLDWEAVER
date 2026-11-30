# Engine-to-Studio Integration Contract (ORANGE)

Branch: integration/quality-gate-1125 @ fcf92b9
Owner: ORANGE (core engine). Consumer: YELLOW (Creative Studio frontend).

## Text creation
- POST /api/director/scene { prompt } -> ScenePlan (validated). Client: src/scenekit/aiClient requestAiScene; src/ui/sceneModel runSceneFromScenePlan.
- Deterministic fallback: planFromKeywords(prompt) when no key / live failure.
- Events: none beyond HTTP response; studio progress stages Understanding→Planning→Building→Validation→HumanLens are client-derived.

## Image creation
- POST /api/director/image-scene { prompt?, image:{mimeType,data} } -> ScenePlan. Verified live (2026-11-30).
- Client: requestAiImageScene; runSceneFromImage. Upload encoder: src/ui/imageUpload encodeImageForUpload (max 6MB input, 2MB decoded, JPEG 0.82, max 2048px).

## Exploration
- Engine world is a World object (src/core/types). Renderer: src/render/sceneRenderer. Dispose previous via renderer.dispose() before loading new.

## Transformations (deterministic, no Director)
- src/director/translate translateProposal; src/engine/editPlace; src/engine/worldQuery. Operations: add/remove/rename/recolor/glow/move/scale/show/hide.
- World Morph / Parallel Futures / Causal Ledger: src/director/futures, src/director/morph*. Preserve pinned entities.

## HumanLens
- runLiveHumanLensSession (src/director/humanlensSession) with capture adapter (src/director/humanlensCaptureAdapter). Supports interiorViews for engine interiors.
- Progress sink: createHumanLensSystem (src/ui/humanLensProgress).
- **User-approved repairs (2026-11-30):** pass `approve(proposal) => boolean|Promise<boolean>`;
  repairs are written only when it returns true (decline/throw = nothing applied,
  `result.approval === 'declined'`). main.ts wires this to a confirm dialog.
  Omit `approve` for headless/auto-apply. Evaluates the live generated world
  (posted world context == live store), not a prerecorded scene.

## Persistence
- WorldStore (src/core/store) + blueprints (src/persistence/blueprints). Save/reopen/rename/import/export verified (persistence.spec.ts 7/7).
- Keep Featured Worlds separate from My Creations.
- **Rename (2026-11-30):** `world/renamed` event (reducer-validated, undoable,
  identity `id`/biome/seed/entities preserved) + `StudioActions.rename(name)` +
  double-click inline rename on the topbar title. Save/reload/export keep the
  same `id`/`schemaVersion` and the new name.
- **Persistent history + futures (v2):** the save may embed an optional verified
  `history` (initial world + log → Causal Ledger + undo/redo survive reload) and
  `futures` (open Parallel Futures, base reconstructed from history; a future that
  no longer applies is dropped, never auto-committed). Both best-effort/optional;
  v1 files still load. See `src/persistence/saveFile.ts`,
  `src/core/futures.ts` (`serializeFutures`/`restoreFutures`).
- Not persisted: previews, selection, camera, renderer settings, credentials.

## Export
- Native world file: existing (`.worldweaver.world`, JSON, validated).
- **GLB (2026-11-30):** `SceneRenderer.exportGlb()` → `exportSceneToGltf`
  (`GLTFExporter.parseAsync(input, { binary: true })`); `GLB` toolbar button →
  Blob download in main.ts. Verified end-to-end (export → GLB header → GLTFLoader
  reimport) in jsdom; real-browser download pending a display.
- Public link: optional.

## Transformations
- Deterministic object ops via translateProposal → applyTranslation: add/remove/
  move/scale/recolor/glow/show/hide/rename; original preserved, undoable.
- Structural editing (room/door/window dimensions) deferred with a documented
  safe path: docs/engine/STRUCTURAL_EDITING_FEASIBILITY.md.

## Error states
- INVALID_PROPOSAL (Director only, deferred), UNSUPPORTED, TRUNCATED, NO_KEY, NOT_LIVE, LOCAL_RATE_LIMITED.

## Backward compat
- All APIs unchanged from dc9b78c. No new deps.
