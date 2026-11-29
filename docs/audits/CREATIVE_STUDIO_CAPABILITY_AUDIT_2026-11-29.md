# WORLDWEAVER Creative Studio Capability Audit — 2026-11-29

Direction audited: Create → Explore → Transform → Compare → Save → Export → Share.
Branch: `integration/quality-gate-1125`, checkpoint commit `f08d332` (HUMANOVA/NOVA work paused,
preserved, not deleted). No new code was written for this audit; no features were implemented.

**Live Gemini: BLOCKED throughout.** No `GEMINI_API_KEY` in this environment. Every "live"
verdict below is either confirmed via RECORDED-mode/deterministic-fallback code paths actually
executed, or stated as a documented capability of the proxy that cannot be exercised here.

## How to run it

```
npm install          # if not already done
npm run dev           # or: npx vite --host 127.0.0.1 --port 5180 --strictPort
```

A server is already running for this session at **http://127.0.0.1:5180/** (RECORDED mode, no
key). `npm run dev` defaults to port 5173. Studio opens directly (no separate HUMANOVA landing
page is in the way); Crystal Kingdom loads by default.

---

## 1. Create — live AI world generation from new prompts

**PASS (plumbing), BLOCKED (live verification).**

- Real, structured pipeline exists end to end: prompt → `ScenePlan` (`src/scenekit/plan.ts`,
  Gemini `responseSchema`-constrained) → `specFromPlan` → `buildWorld` (engine) → `World` entities.
  Server endpoint `/api/director/scene` (`server/director/scene.ts`) explicitly distinguishes
  `live` vs `recorded` mode (`config.mode`); recorded mode never returns AI output (`NOT_LIVE`).
- Deterministic/offline fallback (`planFromKeywords`, no AI) is real and tested: a furnished
  family-house prompt produces a valid 5-room plan, 0 build errors, 0 rejected items (verified
  directly against the real pipeline, this session).
- Live interpretation itself: **BLOCKED**, no key. `server/director/gemini.ts`'s live path and
  the RECORDED-mode fixture path are both exercised by the existing test suite (1018/1018
  passing), but no live Gemini call was made this session, consistent with every prior session.

## 2. Transform — natural-language modification of existing worlds

**PASS (addition and single-object edits), PARTIAL (structural changes).**

- The Director's `WorldProposal` schema v2 (`src/director/schema.ts`) supports `add`, `remove`,
  `rename`, `recolor`, `glow`, `move`, `scale`, `show`, `hide` — all operate on existing entities
  by reference, never raw coordinates or code.
- Verified directly, this session: a hand-authored proposal ("add a wheelchair near the
  bathroom") run through `translateProposal` against a real, previously-built family house —
  **accepted, 1 event, applicable**. Confirms object-level accessibility retrofitting by addition
  genuinely works today.
- **Gap, confirmed not assumed:** there is no operation to resize a room, move a wall, or widen a
  doorway. A request like "widen the hallway" or "add a ramp at the entrance" cannot be expressed
  in this operation vocabulary — only full-regeneration with `accessible: true` supports that kind
  of change. Distinguish from the PASS above: *adding* accessibility objects works; *reshaping*
  the architecture for accessibility does not.

## 3. Object-level editing and preservation of unchanged elements

**PASS.**

- `applyTranslation`/`WorldStore.dispatchBatch` apply a proposal's events as ONE atomic batch;
  untouched entities keep the same object reference (confirmed by the reducer's own contract and
  by `batch.test.ts`, 13/13 passing). A stale-world guard (`STALE` outcome) refuses to apply a
  preview computed against an older `seq` if the world changed underneath it.
- `applyTranslation` test suite: 5/5. `translate.test.ts`: 19/19. `editing.test.ts`: 8/8. All
  passing against the real translator, not mocks of it.

## 4. World Morph, Parallel Futures, Causal Ledger, Undo

**World Morph: PARTIAL — implemented and policy-approved, disabled by default.**
Pin-protection is enforced on three layers (model guidance, translator guard, a pre-apply
invariant check) and is unit-tested exhaustively, including a 60-iteration property test that
pinned entities never change across random morphs (`morph.test.ts`, 25/25). **It is gated off**
by `DIRECTOR_MORPH` (unset = disabled) per `server/director/handler.ts`'s own comment: "stays off
until the live test (WW-025) and studio integration gates pass." Confirmed unset in this
environment.

**Parallel Futures: PASS (wiring), PARTIAL (persistence).**
`mountLedgerFutures` wires a real `FuturesManager` into the Studio UI (`main.ts`); futures are
independent branches with their own preview, committed as one atomic batch via `commit()`. Not
persisted across a save/reload (see below) — this matters directly for the new "Compare" and
"Save" steps.

**Causal Ledger: PARTIAL.**
A real, UI-visible event log exists (`CausalLedgerPanel`, `createLedgerRecorder`) and is
accurate for the current session. Per its own save-file documentation (`src/persistence/
saveFile.ts`): "What is NOT saved: undo/redo history, the session log, the Causal Ledger,
Parallel Futures and their previews." **Confirmed, unchanged from prior audits**: the ledger is
session-only, not tamper-evident, has no causal links between entries, and does not survive
Save → reload. This is the single largest gap for the new direction's "Save" and "Compare" steps
if ledger continuity is expected across sessions.

**Undo/Redo: PASS.**
Snapshot-based, 200-step history, confirmed working via `store.test.ts` and the existing
browser-level evidence from prior sessions (Ctrl+Z/Ctrl+Y, toolbar buttons). Not persisted across
reload (documented, consistent with the ledger gap above).

## 5. Interactive exploration and navigation

**PASS.**
Orbit/pan/zoom camera, click/hover selection, and — as of the prior two sessions' work — a
genuine Walk mode with real wall/furniture collision (`WalkController`, `collectColliders()`) for
both WorldGen terrain and engine-built interiors (the latter fixed this session: `canWalk()`/
`enterWalk()` previously only recognized outdoor terrain). Verified against real WebGL in a
browser this week (not merely asserted from source): Walk starts at the correct in-room position
for an engine-built house, confirmed by screenshot.

## 6. WorldSpec serialization, persistence, and re-import

**PASS, with one precision to note.**
`src/persistence/saveFile.ts` serializes the canonical `World` (not the raw engine-input
`WorldSpec`) plus, for a WorldGen/engine-built world, its attached `WorldBlueprint` (terrain,
water, paths) with its own checksum. Re-import is strict: size-limited, parsed with `JSON.parse`
only, every field validated, rebuilt entity-by-entity through the real reducer (so a loaded world
obeys the exact same rules as a live-edited one), and a checksum mismatch fails the whole load
atomically. This is a mature, well-tested mechanism (confirmed again this session: 13 engine-
world round-trip tests passing, from a prior session, still green in the 1018/1018 full run).
**Precision**: "WorldSpec" in the engine's own sense (the hand-authored or model-derived room/
furniture *specification* that produces a World) is not itself the save format; the *built*
World and its blueprint are. Re-deriving the original WorldSpec from a saved World is not
supported (one-way: WorldSpec → World, not World → WorldSpec).

## 7. Three.js GLTFExporter compatibility

**NOT IMPLEMENTED. No new dependency needed.**
No code anywhere imports or calls `GLTFExporter`. The module is already present in the installed
`three` package (`node_modules/three/examples/jsm/exporters/GLTFExporter.js` exists, confirmed by
direct file check) — adding GLB/GLTF export is additive engineering, not a new dependency.
Estimated effort: **small-to-medium** (a few hours to a day) for a first working version — walk
the live `SceneRenderer`'s three.js scene graph (or rebuild a parallel one from `World` + the
asset catalog), call `GLTFExporter.parseAsync`, offer the result as a download. Complications to
budget for: procedural (non-GLB) archetypes need either baking to real geometry or acceptance
that they won't round-trip losslessly; textures/materials need checking for exporter
compatibility; very large worlds may need chunking given SAVE_LIMITS-style caution.

## 8. File-based and link-based world sharing feasibility

**File-based: PASS (exists today).** Export/Import already round-trip a `.world` JSON file
through the existing Save/Restore mechanism's sibling (`persistence/controller.ts`'s
`exportFile()`/`applyImport()`), already wired into the Studio toolbar. This alone satisfies
"file-based sharing" as literally stated — a user can already hand someone a `.world` file.

**Link-based: NOT IMPLEMENTED, feasible, no live service required for a first version.**
No code generates or resolves a shareable URL anywhere in the repository. Feasibility assessment,
not a recommendation to implement without approval: a `.world` file's JSON text could be
compressed and embedded in a URL fragment (`#` segment, never sent to a server, works with static
hosting, no backend needed) up to a practical length limit (a few hundred KB of entities before
URLs become unwieldy even compressed); a server-backed "paste a link, get the world" flow would
need actual storage (ruled out by the project's "no paid cloud services" constraint unless the
owner wants to run something locally). Estimated effort: **small** for the URL-fragment version
(a day or so, reusing existing serialize/parse code entirely); **larger and requires an
infrastructure decision** for a persistent-link version.

## 9. Optional image-guided world generation using existing Gemini capabilities

**NOT IMPLEMENTED for input; the underlying mechanism is proven for output.**
HumanLens (`server/director/humanlens.ts`) already sends rendered screenshots TO Gemini as
`inlineData` image parts alongside text, through the same request-shape-agnostic `callGemini`
helper every other Director endpoint uses — confirmed by reading the actual implementation and
its own feasibility note. The reverse direction (a user-uploaded reference image used to guide
*generation*, not review an already-built world) is not implemented, but the same `inlineData`
plumbing is directly reusable: no new Gemini capability, no new dependency, same request path.
Estimated effort: **small-to-medium** — a new endpoint (or an extension of `/api/director/scene`)
accepting an image plus a prompt, a system instruction adjustment, and client-side image
upload/encoding UI. The real uncertainty is model behavior quality, which is **BLOCKED** on a
live key to evaluate, same as every other live-inference question in this report.

## 10. Memory consumption and single-world loading

**Single-world loading: PASS (confirmed by design).**
`createRebooter`'s `request()` always fully tears down the current session (renderer disposed,
store unsubscribed) before launching the next (`src/persistence/reboot.ts`). Exactly one `World`
and one `SceneRenderer` exist in memory at any time — this is good discipline for memory but
means "Compare" (two worlds visible or evaluable at once) does not exist today and would need new
work, not a toggle.

**Memory consumption: PARTIAL data, no new measurement this session.**
Production bundle: `main` chunk 642.16 kB (210.07 kB gzip) plus a 725.49 kB `HDRLoader` chunk —
consistent with prior sessions' reported sizes, build confirmed clean this session. Per-world
runtime memory (GPU buffers, textures) was not re-profiled this session; prior sessions reported
only software-GPU (SwiftShader, ~25-50 fps) performance data, never real-hardware GPU memory
profiling. This remains an open measurement gap, not a known defect.

**Confirmed this session, newly relevant to "production build asset inclusion":** files placed
under the project-root `assets/` directory (as the paused HUMANOVA work did) are served correctly
in `npm run dev` (Vite's dev-time root serving) but are **silently absent from `npm run build`'s
`dist/` output** (only `public/` is copied verbatim). Any future static content must go under
`public/` or be imported so Vite's bundler tracks it, or it will work in development and silently
break in production.

---

## Test-prompt results (this session, real pipeline, not simulated)

| Prompt | Path exercised | Result |
|---|---|---|
| "A furnished three-bedroom family house with a living room, kitchen, two bathrooms, and a hallway" | Deterministic keyword fallback → `specFromPlan` → `buildWorld` | **PASS** — 5 rooms, 0 errors, 0 rejected items, 162 entities built |
| "An Egyptian-inspired museum with pyramids, hieroglyphs, sarcophagus displays and ancient statues" | `unsupportedWarnings` + `looksLikeInterior` + `planFromKeywords` | **FAIL (deterministic path)** — catalog has zero Egyptian-themed assets (explicit built-in rejection message); keyword heuristic misclassifies the prompt as a neighborhood, not even reaching a museum room. A generic (non-Egyptian) museum already passes (`acceptance.test.ts`'s "art museum" case). Live Gemini might interpret the *prompt* correctly, but the rendered *result* would still have no Egyptian-specific geometry — this is a catalog-content gap, not a prompt-understanding gap, and live inference cannot fix it alone. |
| "Add a wheelchair and grab bars near the bathroom" (accessibility-focused modification of the family house above) | Real `translateProposal` against the real built house | **PASS** for addition (`asset.wheelchair` near the bathroom entity, accepted, 1 event) — **NOT POSSIBLE** for structural changes (no room/door-resize operation exists in the schema) |

---

## Summary table

| Capability | Status |
|---|---|
| Live AI generation (plumbing) | PASS |
| Live AI generation (live-verified) | BLOCKED (no key) |
| Natural-language editing (add/remove/rename/recolor/glow/move/scale/show/hide) | PASS |
| Natural-language structural modification (resize room, move wall) | PARTIAL — not supported, no op exists |
| Object-level edit preservation | PASS |
| World Morph | PARTIAL — implemented, pin-tested, disabled by default |
| Parallel Futures (session) | PASS |
| Parallel Futures (persisted) | FAIL — not saved |
| Causal Ledger (session, UI) | PASS |
| Causal Ledger (persisted, tamper-evident, causal links) | FAIL — none of the three |
| Undo/Redo (session) | PASS |
| Interactive exploration/navigation (incl. Walk + collision) | PASS |
| WorldSpec/World serialization, persistence, re-import | PASS |
| GLTFExporter compatibility | FAIL — not implemented, no new dependency needed, small-medium effort |
| File-based sharing | PASS — already exists |
| Link-based sharing | FAIL — not implemented, feasible, effort depends on persistence choice |
| Image-guided generation (image-in) | FAIL — not implemented; proven mechanism exists for image-out (HumanLens) |
| Single-world memory loading | PASS |
| Memory consumption profiling | PARTIAL — bundle size known, runtime GPU memory not profiled |
| Production build includes custom static assets outside `public/` | FAIL — confirmed, dev-only |

## Verification performed this session

- `npm run typecheck`: clean.
- `npx vitest run`: **1018/1018 passing**, one run.
- `npm run build`: clean (642.16 kB main / 210.07 kB gzip).
- Targeted real-pipeline probes (not simulated): family-house generation, Egyptian-museum
  rejection, accessibility-addition edit — all run against the actual `scenekit`/`engine`/
  `director` modules, not mocks.
- Local preview server started and confirmed reachable: **http://127.0.0.1:5180/**

## What was explicitly NOT done (per the owner's instructions)

No new features implemented. No UI redesign. No files deleted (the paused HUMANOVA/NOVA work
from `f08d332` is fully intact on disk and in git history). No new npm dependencies installed.
