# Guided Walk / Walk mode — renderer integration contract

Date: 2026-11-29. For Kilo (`src/render/SceneRenderer.ts` owner). Read-only investigation from
`integration/quality-gate-1125`; `src/render/**` was NOT modified to produce this document.

## The gap, precisely

`SceneRenderer.canWalk()` returns `this.worldgenEnv !== null` — Walk mode (manual or the new
Guided Walk Experience, `src/ui/guidedWalkPlayer.ts`) is gated entirely on a `WorldgenSceneEnvironment`
being set via `setWorldgenEnvironment()`. That only happens for the WorldGen terrain/village
pipeline (`buildBlueprint` in `src/main.ts`). It is **never set** for the shared engine's
interior scenes (homes, clinics, museums, labs — anything built through `buildSceneSession` /
`src/engine/orchestrator.ts`'s `buildWorld`). Concretely: **Walk mode cannot be entered at all for
any engine-generated interior**, including the family-home prompt the owner accepted on
2026-11-27.

## Why this is a small, well-contained fix, not a redesign

Everything Walk mode actually needs already degrades gracefully without `worldgenEnv`:

| Method | Behaviour with `worldgenEnv === null` today |
|---|---|
| `groundHeight(x, z)` | Already returns `0` (flat floor) — this already works for an interior. |
| `collectColliders()` | Already independent of `worldgenEnv`; works off `this.bindings` and `SOLID_KINDS`, which already cover engine-built furniture/walls. |
| `enterWalk()` | The ONLY place `worldgenEnv` is actually required: `const env = this.worldgenEnv; if (!env || ...) return ...;` and the walk-start fallback `w?.position ?? [env.home.target[0] + 14, ...]`, which reads `env.home` only when there is no explicit walk point. |
| `canWalk()` | `return this.worldgenEnv !== null;` — the one-line gate. |

## Proposed minimal change (for Kilo to implement/approve; not applied here)

Loosen `canWalk()`/`enterWalk()` to also accept an **engine-built interior** world, detected with
`isEngineWorld(world)` (`src/engine/worldQuery.ts`, pure, read-only, already used by
`revalidateLive` and `buildGuidedRoute`). The world's own `WorldSpec.walk` point (already present
on every engine spec: `{ x, z, lookX, lookZ }`, see `src/engine/spec.ts`) is the natural
replacement for `env.walk`/`env.home` when there is no `worldgenEnv`.

Sketch (illustrative only — Kilo's call on the exact implementation and whether `SceneRenderer`
should take the current `World` or a small pre-computed `{ start: {x,z}, lookAt: {x,z} }` to avoid
pulling `src/engine/**` into `src/render/**`'s own dependency graph):

```ts
canWalk(): boolean {
  return this.worldgenEnv !== null || this.hasFlatFloor; // hasFlatFloor set alongside sync()
}
enterWalk(): boolean {
  if (this.walkCtl.active) return true;
  const env = this.worldgenEnv;
  const eye = env?.walk?.position
    ?? this.interiorWalkStart // supplied by main.ts from WorldSpec.walk when there is no WorldGen env
    ?? [env?.home.target[0] ?? 0 + 14, 0, env?.home.target[2] ?? 0 + 14];
  ...
}
```

The exact mechanism (a new constructor/sync parameter carrying the engine's walk point, vs. a
public setter alongside `setWorldgenEnvironment`) is Kilo's decision; this document only
establishes WHAT is needed and WHY the existing ground/collider code already supports it.

## What Kiro has already done on its own side (no renderer change)

- `src/ui/guidedWalkPlayer.ts` and `src/engine/guidedWalk.ts` already work correctly for engine
  interiors (15 + 9 unit tests passing against real home/museum/lab fixtures) and will start
  working immediately, with zero further changes on the `src/engine/**`/`src/ui/**` side, the
  moment `canWalk()`/`enterWalk()` recognize an engine world.
- `src/main.ts`'s walk-button handler now reports the SPECIFIC limitation ("Walking in a generated
  interior is not available yet — a renderer-side limitation, tracked for Kilo") instead of the
  generic "needs a generated world with ground" message, so the gap is visible and attributed
  correctly rather than looking like a missing feature on the engine side.

## Status

**BLOCKED on Kilo.** No `src/render/**` file was edited to investigate or document this. Proposed
change is additive and backward-compatible (WorldGen terrain worlds are unaffected either way).
