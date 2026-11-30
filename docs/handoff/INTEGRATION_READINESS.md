# Integration Readiness — YELLOW (final gate)

Date: 2026-11-30. Branch `integration/quality-gate-1125` (checkpoint `51aa6ed` + later commits).
This is the authoritative map for YELLOW. It preserves both worktrees and the approved Alpine studio.

## 1. Entry points
| Concern | File | Symbol |
|---|---|---|
| Page load / boot | `index.html` → `src/main.ts` | `boot()`, `studioSessionStart()`, `humanovaSessionStart()`, `rebooter` |
| Dev server (API + HMR) | `vite.config.ts`, `server/director/vite-plugin.ts` | Vite plugin middleware |
| Production build | `package.json` → `npm run build` | `tsc` + `vite build` → `dist/` |
| Studio UI shell | `src/ui/shell.ts` | `StudioShell`, `TopbarHandlers` |
| User actions | `src/ui/actions.ts` | `StudioActions` |
| Renderer | `src/render/SceneRenderer.ts` | `SceneRenderer` |

## 2. Handlers YELLOW calls (via `StudioActions` / `TopbarHandlers`)
| Action | Handler | Notes |
|---|---|---|
| Create (text/image) | `AIWorldStudio` (`src/ui/aiWorldStudio.ts`) → `replaceSession` | text + image guided |
| Edit / transform | `actions.edit(event)` / `actions.applyProposal` | deterministic, undoable |
| Undo / redo | `actions.undo()` / `actions.redo()` | |
| Rename world | `actions.rename(name)` | `world/renamed`, identity preserved |
| Save / restore | `persistence.save()` / `restoreLocal()` | v2 file, optional history |
| Export / import | `persistence.exportFile()` / `checkImport`+`applyImport` | `.worldweaver.world` |
| GLB download | `TopbarHandlers.exportGlb` → `SceneRenderer.exportGlb()` | Blob download |
| HumanLens | `runLiveHumanLensSession({ approve })` | approval gate |
| Futures / ledger | `mountLedgerFutures({ store, initial })` | |
| Gallery | `src/ui/gallery.ts` | Featured vs My Creations |
| Walk / explore | `SceneRenderer.toggleWalk()` / `setSuspended()` | |

## 3. Components and dependencies
- three.js (MIT), vendored `pascal-wall` (MIT, `src/vendor/pascal-wall/NOTICE.md`).
- Photoreal assets: `public/assets/photoreal/**` (Poly Haven CC0, `docs/photoreal/ASSET_MANIFEST.json`).
- No cloud infra required; native `.worldweaver.world` file sharing.
- Optional live inference: Gemini via the dev server (`GEMINI_API_KEY` server-side only; never in the client or saves).

## 4. Required files for YELLOW
- Dev: run this branch's `npm run dev`; point YELLOW at the printed URL (default `http://localhost:5173`).
- Prod: ship this branch's `dist/` (`index.html` + `assets/` + `photoreal/`).
- Contract: this file + `docs/handoff/integration-contract.md`.
- Save format: `src/persistence/saveFile.ts` (v2; v1 files still load).

## 5. Safe integration sequence (no merges, no remote pushes)
1. Owner runs the app on THIS branch only (`npm run dev` or `npm run preview` after `npm run build`).
2. YELLOW consumes the running app via the documented handlers/contract; it does not edit this worktree.
3. Both worktrees stay independent; checkpoints are local commits on `integration/quality-gate-1125` only.
4. Any cross-worktree change is a new local commit here, never a merge into YELLOW's worktree.
5. The Alpine studio (`photoreal.html`) is unchanged and remains a separate iframe; the studio renderer is suspended while it is open.

## 6. Verified status (this branch)
- `npm run build` PASS; `npm test` 95 files / 1068 tests PASS (plus new history tests).
- GLB export→reimport proven in jsdom; real-browser click is the only manual step.
- HumanLens live visual verification BLOCKED on the owner's key; recorded mode is the offline fallback.
- Structural editing deferred with a documented safe path (`docs/engine/STRUCTURAL_EDITING_FEASIBILITY.md`).