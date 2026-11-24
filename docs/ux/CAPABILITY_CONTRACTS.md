# Capability contracts for the five-tool UX (sprint 2026-11-24)

Audience: the UX agent building "AI World Studio — Create and Edit",
"Living Characters", "Parallel Futures", "Causal Ledger (with Timeline)" and
"Explore". Kiro owns everything below this line of the API; the UX owns layout,
copy placement and styling. Branch: `integration/worldgen-ux-1122`.

Rules for every tool:

- Never call `fetch` from UI code. Use the functions named here; they talk only
  to the same-origin proxy (`/api/director`, `/api/director/worldgen`,
  `/api/director/character`, `/api/director/health`).
- Label provenance honestly. Use the status objects returned here; never
  present recorded or deterministic output as live AI. Never describe the 3D
  objects as AI-generated meshes: Gemini interprets text, deterministic code
  builds the procedural geometry.
- The world changes only through `WorldStore` (one undo step per applied
  proposal). Nothing here applies a change without an explicit user action.

## 1. AI World Studio — Create

| Call | Module | Returns |
|---|---|---|
| `runAiGeneration(prompt, seedText, interpret, signal)` | `src/ui/worldgenModel.ts` | `{ view, buildable, status }` |
| `interpret = (p, s) => requestAiInterpretation(p, { signal: s })` | `src/worldgen/aiClient.ts` | |
| `runGeneration(prompt, seedText)` | same | deterministic only (no network) |
| `buildShowcase()` | `src/worldgen/showcase.ts` | Verdant Village, deterministic, not AI |

`status.state` decides the label:

| `state` | Show |
|---|---|
| `ai-success` | `AI_LABEL` ("Gemini interpretation · deterministic layout") plus `status.model` |
| `fallback` | Gemini not available here (recorded mode or no key). Results are `GENERATOR_LABEL` (not AI) |
| `api-error` | Gemini tried and failed. `status.message` already says how many attempts were made and quotes Google's reason. Offer retry after `retryAfterSec` if present |
| `validation-failure` | Gemini output was rejected (`issues`); deterministic results shown |
| `cancelled` | Nothing |

`view.warnings` (strings) must be visible. This sprint added
"Not built (outside the WorldGen vocabulary): …" for words such as lava,
caves, boats and creatures. Do not hide it.

Building a candidate replaces the session world (`main.ts → buildBlueprint`).
Undo history, the ledger and futures start fresh; say so (the toast text exists).

## 2. AI World Studio — Edit (Director)

`DirectorController` (`src/director/controller.ts`), state via `subscribe`:
`status ∈ idle | loading | preview | error | applied`.

- `generate(prompt, 'create' | 'edit')`, `generateMorph(prompt)` (only if
  `health.morphEnabled`), `apply()`, `discard()`, `cancel()`, `retry()`,
  `refreshPreview()` (when `preview.stale`).
- Operations the model can propose: add, remove, rename, recolor, glow, move,
  **scale** (new: factor 0.25 to 4, size clamped 0.05 to 40), show, hide.
  `describeOperations(world, ops)` gives one line per operation for the review
  card (for example "Enlarge “Mill” × 2").
- Not editable by any operation: time of day, weather, sky, fog, terrain shape,
  water, camera. Gemini is told to reply with no operations, and the proxy
  then returns `error.code === 'UNSUPPORTED'` (not retryable) whose message
  starts "The Director cannot do this yet. Nothing was changed." Show it as
  information, not as a failure of the user's input.
- Pinned entities are never changed; rejected operations come back in
  `preview.translation.outcomes[]` with `status: 'rejected'` and a `reason`.
  A proposal is all-or-nothing: if any operation is rejected, Apply must be
  disabled (`translation.applicable === false`).
- Placement on generated terrain is automatic (Director, Morph and Futures
  share the session ground function).

## 3. Living Characters

Module `src/director/characterTalk.ts` (new this sprint):

| Call | Returns |
|---|---|
| `listCharacters(world)` | `{ id, ref, name, role, traits }[]` (entities of kind `character`) |
| `observedMemories(world, ledgerView, characterId)` | memories (newest last, at most 12) |
| `talkToCharacter(world, ledgerView, characterId, message, request, signal)` | `{ ok, reply, translation, memories, model }` or `{ ok: false, code, message, retryAfterSec? }` |
| `request = (body, s) => requestCharacterTurn(body, { signal: s })` | from `src/director/client.ts` |

Truth in labelling:

- Memory is deterministic observation: applied changes still in effect within
  40 units of the character. Undone changes are forgotten. Say "remembers what
  it saw", not "learns".
- Speech needs live Gemini. Recorded mode returns `code: 'NOT_LIVE'`. Show
  "Characters need live Gemini", never a scripted line.
- `translation` (if any) is a proposal for review. Apply it through the same
  review UI as the Director (`applyTranslation`). The character cannot apply it.
- Characters do not act on their own. No schedules, no autonomous agents.

## 4. Parallel Futures

`mountLedgerFutures(deps)` (`src/ui/ledgerFutures.ts`) returns
`{ manager, futures, ledger, … }`. `FuturesManager` (`src/core/futures.ts`):
`fork`, `apply`, `commit`, `discard`, `list`, `get`, `state`, `compare`.

- A future is a scenario the user builds, not a prediction. Use "what if",
  never "will happen".
- Director and Morph requests inside a future: `requestFutureProposal(...)`.
  It now accepts `{ ground }` (passed by `main.ts`), so added objects stand on
  generated terrain.
- The original world changes only on `commit`, which is one undo step.

## 5. Causal Ledger and Timeline

`createLedgerRecorder(initial, store).view()` → `CausalLedgerView`
(`src/core/ledger.ts`).

- `entry.status ∈ applied | rejected | malformed`. Render `rejected` and
  `malformed` visibly as not applied, and show `entry.reason`.
- `entry.summaryOrigin === 'model'` means the text was written by Gemini:
  mark it as model text.
- `entry.cause` is exactly what was logged (event source, or proposal with
  mode and recording id). Do not add causes. `consequences[]` lists only the
  derived rules `inherited-world-pose` and `inherited-visibility`. Scale
  changes produce none, because children do not inherit scale.
- `inEffect` lists the indexes currently in effect (undo removes them).
- `explainEntity` and `traceEntity` give per-object history.

## 6. Explore

`SceneRenderer`: `playIntro`, `getAtmosphereLabel()`, `getQuality()`,
`getStats()`, `getGpuInfo()` (new). `<html data-ww-gpu>` is `software`,
`hardware` or `unknown`. If software, any FPS shown must say "software WebGL".

## 7. Persistence (World File)

`createPersistence(...)` (`src/persistence/controller.ts`). Saves and exports
carry the generated terrain blueprint. **Not saved:** undo/redo history, the
session log, the Causal Ledger, futures, selection and camera. After a load,
the ledger starts from the loaded world. The panel must say this; tested in
`src/persistence/sprint.test.ts`.

## 8. Toolbar audit (findings for the UX agent, no change made by Kiro)

Tools currently registered in `main.ts`: Scene Hierarchy, AI World Director,
World Generator, Inspector, World File, Timeline, plus the Ledger and Futures
panels. Overlaps against the five-tool plan:

- "AI World Director" and "World Generator" are both "Create". Suggest one
  Create/Edit tool with two modes: Generate a new world (WorldGen) and
  Change this world (Director).
- "Timeline" and "Causal Ledger" read the same store log. The plan already
  merges them.
- Hierarchy and Inspector serve Explore and Edit and can stay secondary.
- Nobody displays Living Characters yet; it needs a new panel built on §3.

## 9. Known UI test failures (pre-existing, layout)

On SwiftShader at 1600×900, at least 8 tests (6 in `director.spec.ts`, 2 in
`webgl-recovery.spec.ts`) time out with "element is outside of the viewport"
(`.ww-generate`, the Morph segment button, `.ww-tree-row`). The same failure
reproduces at the sprint baseline `73d37d2` (the merged UX freeze), so it is
a layout issue for the UX branch, not an engine regression.
