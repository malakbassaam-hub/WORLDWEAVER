# Structural Editing Feasibility (Priority 3)

Date: 2026-11-30. Branch `integration/quality-gate-1125`.
Scope: object-level transformations (DONE, deterministic) vs. structural
transformations (room dimensions, doorway/window size). This document records the
exact feasibility and limitations **before** any scope reduction, per the mission
rule "do not silently abandon structural editing".

## 1. Object-level transformations — SUPPORTED and verified

All already-implemented deterministic operations work through the existing
validated pipeline (`src/director/translate.ts` → `applyTranslation`), preserve
the original world, and are undoable via `WorldStore`:

| Operation | Event | Status |
|---|---|---|
| add | `entity/added` (collision-aware in interiors via `src/engine/editPlace.ts`) | PASS |
| remove | `entity/removed` (pinned/child protected) | PASS |
| move | `entity/transformed` (position) | PASS |
| scale | `entity/transformed` (clamped, non-inherited) | PASS |
| recolor | `entity/visualChanged` (palette) | PASS |
| glow | `entity/visualChanged` (emissiveIntensity) | PASS |
| show / hide | `entity/visualChanged` (visible) | PASS |
| rename (entity) | `entity/renamed` | PASS |
| rename (world) | `world/renamed` (added 2026-11-30, identity preserved) | PASS |

Evidence: `src/director/translate.test.ts`, `src/engine/edit.test.ts`,
`src/director/apply.test.ts`, `src/core/reducer.test.ts`, `src/core/store.test.ts`
(62 + 208 tests green). The original world is never mutated in place; every
operation is dry-run through the reducer and committed as one undoable step.

## 2. Structural transformations — NOT safely supported at runtime

### 2.1 How architecture is represented
The engine writes architecture as ordinary entities (`src/engine/worldQuery.ts`):
- `arch.slab` — one per room; position = centre; tag `wg-dims:w,d`; tag `rm:<type>`.
- `arch.pwall` — one per wall segment; position = centre, yaw; tags
  `o:<kind>:<at>:<width>:<height>:<sill>`, `ext:f|b|fb`, `ph:<height>`.
- `arch.opening-marker` — invisible handle per window/door.

These are the **built result** of `ArchitectureSpec` (rooms + openings) processed
by `src/engine/architecture.ts` (`deriveSegments` → `pascalProvider`/`boxProvider`
→ `assemble`). The live `World` does **not** retain the spec or a rebuild function.

### 2.2 Why tag mutation alone is unsafe (exact evidence)
- `src/render/engine-archetypes.ts` `pwall()` reads `readDims(entity)`,
  `ph:`, and `openingsOf(entity)` **once at archetype creation** and bakes the
  wall mesh (with door/window holes) from them. Its returned
  `applyVisual()` is a **no-op** (`{ body: g, applyVisual() {} }`).
- `arch.slab` is likewise built once from `wg-dims`.
- `SceneRenderer.sync()` only rebuilds a binding when an entity is added/removed;
  `applyEntity()` updates transform/visual/light, never geometry.

Consequence: changing a room's `wg-dims` or a wall's `o:` tag at runtime would
**desync the rendered mesh from the data** (the mesh keeps the old size/openings),
and would break the derived queries (`roomsOf`, `openingsOf`, `footprintsOf`) that
collision, Walk mode and HumanLens rely on. There is no reducer event that mutates
tags, and `applyVisual` cannot rebuild geometry.

### 2.3 Structural cases and status
| Structural edit | Blocked by | Risk if forced |
|---|---|---|
| Room width/depth change | slab + all bounding walls baked; walls are separate entities | floating/overlapping walls, broken collision |
| Doorway width/height | `o:` tag baked into wall mesh; `applyVisual` no-op | door leaf/frame mismatch, wall hole unchanged |
| Window size | same as doorway | glass/frame mismatch |
| Move/resize a whole room | walls do not follow the slab | walls left behind |

## 3. Safe implementation paths (not done in this pass)

### Path A — rebuild-on-change (smaller, renderer-side)
1. Add reducer events to change structure data (e.g. `entity/dimsChanged`,
   `entity/openingsChanged`) that only touch tags/dims.
2. Add a renderer capability `rebuildEntity(id)` that destroys and recreates one
   binding from the current entity (the building block already exists inside
   `rebuildResources()`), and call it for affected entities after such an event.
3. Re-derive dependent entities (walls around a resized room) — this is the hard
   part: walls are separate and must be re-derived, which needs the spec.

### Path B — re-run the architecture provider (correct, larger)
1. Keep the originating `ArchitectureSpec` alongside the world (already available
   at build time in `src/engine/session.ts`/`orchestrator.ts`).
2. On a structural edit, mutate the spec, re-run `assemble()`, and atomically
   replace the room's slab/wall/marker entities in one validated batch.
3. Re-run `revalidateLive` and HumanLens capture afterward.

Path B is the only one that keeps geometry, collision and Walk mode consistent,
because it regenerates walls from the same source the engine used originally.

## 4. Scope decision (explicit, not silent)
- **Kept and shipped:** every object-level deterministic transformation
  (add/remove/move/scale/recolor/glow/show/hide/rename), original-world
  preservation and undo/redo.
- **Deferred with a concrete path:** structural editing (room/door/window
  dimensions). It is **not** abandoned; it requires Path B (spec retention +
  provider re-run) or Path A (rebuild-on-change + wall re-derivation), both of
  which are new engine/renderer capabilities beyond the deterministic op set and
  carry real desync risk if done partially.
- **Explicitly avoided:** the failed prompt-only Director repair strategy.
  Structural work will use the same validated, deterministic, undoable pipeline
  as object edits, never free-form model output.