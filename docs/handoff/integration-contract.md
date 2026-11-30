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

## Persistence
- WorldStore (src/core/store) + blueprints (src/persistence/blueprints). Save/reopen/rename/import/export verified (persistence.spec.ts 7/7).
- Keep Featured Worlds separate from My Creations.

## Export
- Native world file: existing. GLB: pending (Three.js GLTFExporter). Public link: optional.

## Error states
- INVALID_PROPOSAL (Director only, deferred), UNSUPPORTED, TRUNCATED, NO_KEY, NOT_LIVE, LOCAL_RATE_LIMITED.

## Backward compat
- All APIs unchanged from dc9b78c. No new deps.
