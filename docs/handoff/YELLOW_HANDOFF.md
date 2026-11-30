# WORLDWEAVER — YELLOW Handoff (ENGINE FROZEN)

Checkpoint: `4e2ec29` (freeze). Branch `integration/quality-gate-1125`.
Status: **ENGINE_READY_FOR_INTEGRATION**. No new features; integration support only.
Companion docs: `INTEGRATION_READINESS.md`, `integration-contract.md`,
`../engine/LIVE_VERIFICATION.md`, `../engine/STRUCTURAL_EDITING_PATH_B.md`.

> Rescue update (2026-11-30 night): image-guided generation now builds a real
> WorldGen world via `POST /api/director/image-world` (`runWorldFromImage`), a
> semantic acceptance gate rejects unrelated worlds, a semantic asset registry
> with runtime retrieval was added, an optional OpenRouter adapter
> (`OPENROUTER_API_KEY`, server-only) is available, and genuine recorded-mode
> screenshots are in `test-results/visual/`. Full suite 1107+ tests green. See
> `docs/journal/RESCUE_2026-11-30.md`.

## 1. Launch (owner-side, exact)
- Free / offline (no quota, recorded inference):
  ```powershell
  npm run dev
  ```
  Open the printed URL (default `http://localhost:5173`).
- Live (server-side key only; never in the client or saves):
  ```powershell
  $env:GEMINI_API_KEY = "<owner-key>"; $env:DIRECTOR_MODE = "live"; npm run dev
  ```
- Production-like: `npm run build; npm run preview` (serves `dist/`; live still needs the server env).

## 2. Required files / deps / assets
- Dev: this branch's repo + `npm install` (three.js MIT; vendored `pascal-wall` MIT).
- Prod: `dist/` = `index.html` + `assets/` + `photoreal/` (166 assets, Poly Haven CC0).
- Server (dev only): `vite.config.ts` + `server/director/vite-plugin.ts` (Gemini proxy; key server-side).
- Entry: `src/main.ts`; UI: `src/ui/shell.ts`; renderer: `src/render/SceneRenderer.ts`.
- Save format: `src/persistence/saveFile.ts` (v2; v1 files still load).

## 3. Interfaces YELLOW calls
- `StudioActions` (`src/ui/actions.ts`): edit / undo / redo / rename / select / focus.
- `TopbarHandlers` (`src/ui/shell.ts`): exportWorld / exportGlb / importWorld / renameWorld / save / restore.
- `SceneRenderer.exportGlb()` → GLB Blob download; `setSuspended()` for the Alpine iframe.
- `runLiveHumanLensSession({ store, renderer, worldId, prompt, requirements, approve })` — `approve` gates repairs.
- `createPersistence(...)` (save/restore/export/import, v2 history+futures); `mountLedgerFutures(...)`.
- Contract details: `integration-contract.md`.

## 4. Acceptance checklist (expected behavior)
| Feature | Expected |
|---|---|
| Text creation (unseen prompt) | New world renders in 3D; status not "not AI" in live; walk/explore works |
| Image creation (new drawing) | Drawing → plan → build; new world renders; editable entities |
| 3D render/explore | Canvas visible; orbit + walk; no console errors |
| Deterministic transform | Add/remove/move/scale/recolor/glow/show/hide/rename apply; original preserved |
| Undo/redo | Each edit is one step; undo/redo restores exact state |
| Parallel Futures | Create/compare; original unchanged until explicit commit; stale → rebase/discard |
| Causal Ledger | One entry per change with cause/effect; replays to live state |
| HumanLens | Capture live world → recommendations → **approval required** → applied (or declined, unchanged) |
| Gallery save/rename/reopen | Save → rename (topbar dblclick) → close → reopen → Restore keeps id/name/history |
| Import/export | `.worldweaver.world` round-trips; bad files rejected atomically |
| GLB | Real binary download (magic `glTF`, v2) + reimport |
| Persistence of history/futures | Ledger+undo survive reload; open futures rehydrate (rebase before commit) |
| Build | `npm run build` green; `npm test` 1078 green (low concurrency) |

## 5. Quota-conscious live tests (about 3 paid calls)
1. **Text creation (1 call):** new prompt → Create; confirm render + "not AI" gone.
2. **Image creation (1 image + 1 plan):** upload a new sketch in the AI World Studio → Build.
3. **HumanLens (1 vision call):** run on the generated world → approve/decline → verify + undo.
Then stop. Offline (no key) all three degrade honestly and spend nothing.

## 6. Known limitations (explicit)
- **Structural editing** (room/door/window dimensions) is deferred: the `WorldSpec`/
  `ArchitectureSpec` is not retained at runtime; safe Path B needs spec retention +
  selective child-aware `arch.*` replacement + pins + atomic undo
  (`docs/engine/STRUCTURAL_EDITING_PATH_B.md`). No accessibility certification is claimed.
- **Restored futures** are exploration-only (`fromSnapshot`): **rebase before commit**
  if the world moved since the fork; a future whose base is not in history is dropped.
- **Live inference** requires the owner's server-side key; recorded mode is labelled "not AI".
- **Bundle** ~698 kB (225 kB gzip) — known WW-013, not a blocker.
- **Test flakiness**: the full suite can hit a 5s timeout under high parallel load;
  it passes 1078/1078 at `--maxWorkers=1` (verified at freeze).

## 7. Integration support
YELLOW consumes this branch via the running app/contract; no merges, no remote pushes,
YELLOW's worktree untouched. Confirmed integration defects will be fixed here as
targeted commits on `integration/quality-gate-1125`.