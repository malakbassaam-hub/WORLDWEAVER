# Structural Editing — Path B Investigation (90-minute timebox)

Date: 2026-11-30. Branch `integration/quality-gate-1125`.
Goal: smallest SAFE structural editing (doorway widening first) via Path B
(retain spec → mutate → re-run `assemble` → atomic replace). Timebox: 90 min.
Outcome: **deferred with an exact blocker and a minimal plan; the stable engine is
preserved (no half-baked structural path shipped).** This is not a silent
abandonment — it is the "report the exact blocker" path the mission allows.

## What is already true (evidence)
- The renderer rebuilds geometry for **new entity IDs** and destroys removed ones
  in `SceneRenderer.sync()` (`createBinding`/`destroyBinding`, lines ~356–378).
  So an atomic architecture replace (remove old `arch.*`, add new `arch.*` with
  new IDs) WOULD rebuild walls/slabs correctly **without** touching the no-op
  `applyVisual()`.
- Architecture is derived from an `ArchitectureSpec` by `assemble()`
  (`src/engine/architecture.ts`) from a `WorldSpec` at build time.
- `revalidateLive`, `footprintsOf`, `openingsOf`, `roomsOf` and Walk mode all
  derive from the live entities, so they stay consistent **if** the entity set is
  internally consistent after a replace.

## The exact blocker (why Path B is not safe to ship now)
1. **The spec is not retained at runtime.** `SessionStart` carries world/blueprint/
   history/futures, not the `WorldSpec`/`ArchitectureSpec` (see the explicit note
   in `src/main.ts`: "interiors do not carry a `WorldSpec` forward today"). Without
   the spec there is nothing to mutate and re-`assemble`.
2. **A full re-`buildWorld` regenerates everything** (furniture, lights, markers),
   which would discard user edits. Path B must replace **only** `arch.*` entities
   and keep all others — new engine capability, not a deterministic op.
3. **Child/parent re-derivation.** Furniture/placements are positioned relative to
   rooms/walls; resizing a room or widening a door orphans or misplaces children.
   Re-deriving them safely needs the layout pass, not just the wall.
4. **Pins & atomicity.** A replace is remove-many + add-many; it must be one
   validated, undoable batch, and must not violate the pinned-entity invariant.
5. **Verification cost.** Geometry, collision, navigation and undo/redo must all be
   re-verified for the generated result; the existing acceptance suite covers the
   engine but not a new structural mutation path.

## Minimal safe plan (for a future, non-timeboxed pass)
1. Retain the originating `WorldSpec` (and derived `ArchitectureSpec`) on the
   session (additive, optional; v2 already carries history/futures).
2. Add a structural event (e.g. `architecture/doorwayWidened`) that mutates the
   spec's opening width for one wall.
3. Re-run `assemble()` for the affected room; compute the delta of `arch.*`
   entities (remove old, add new with fresh IDs).
4. Re-derive only the placements that reference the changed wall/room; keep all
   other entities and their edits.
5. Emit ONE validated batch (remove+add) through the reducer; the renderer's
   `sync()` rebuilds the new bindings automatically.
6. Re-run `revalidateLive` + collision/nav checks; add a browser acceptance test
   (doorway visibly wider, walkable, undo restores, original preserved).

## Scope decision (explicit)
- **Shipped and stable:** all deterministic object ops, persistent history,
  persistent futures, GLB, HumanLens approval, acceptance suite (1073 unit tests).
- **Deferred (not abandoned):** structural editing. The blocker is spec retention
  plus selective, child-aware architecture replacement; both are new engine
  capabilities. Shipping a partial version would desync mesh/collision, so it is
  deliberately not done.
- **Accessibility:** no accessibility certification is claimed or implied; a
  wider doorway is a geometry change only, not a compliance guarantee.