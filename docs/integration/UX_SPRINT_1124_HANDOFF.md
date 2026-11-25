# UX Sprint 1124 — Integration Handoff

Branch: `ux-sprint-1124`, commit `6f62916` (HEAD). Prepared by Kiro, 2026-11-25.

This document specifies what the UX sprint delivered, the exact UI→engine
dependencies that remain, and the potential file conflicts with the engine
(agent) owner. Nothing was committed; all changes are uncommitted in the
worktree. The engine agent must not edit UI-owned files; the UX agent must not
edit engine-owned files.

## 1. Changes delivered (uncommitted)

| File | Change | Status |
|---|---|---|
| `src/ui/shell.ts` | Tagline `Studio` → `Experience before you commit.` (`ww-brand-sub`, line 79) | Done |
| `src/director/characterClient.ts` | New — typed integration boundary: `CharacterTurnRequest`, `CharacterTurnResult`, `CharacterClient` interface. No implementation. | Done |
| `src/ui/characterConversation.ts` | New — conversation UI: history, input, send, loading/error/unavailable states, proposal card with explicit Accept/Reject, one undoable `applyTranslation`, never auto-applies. | Done |
| `src/ui/livingCharacters.ts` | New `LivingCharactersOptions` (`actions` + `characterClient`); `CharacterConversation` shown in Details mode when a `CHARACTER_KIND` character is selected. | Done |
| `src/ui/styles.css` | `.ww-character-conversation`, `.ww-chat-history`, `.ww-chat-message`, `.ww-chat-input-row`, `.ww-chat-status`, `.ww-chat-proposal`, plus `.ww-worldgen-examples`/`.ww-worldgen-example`. | Done |
| `src/main.ts` | `new LivingCharacters({ actions, characterClient: null })` — documents dependency; UI shows unavailable until wired. | Done |
| `src/director/safety.test.ts` | Added `'./characterClient.ts'` to expected production module list. | Done |
| `src/ui/worldgenPanel.ts` | Compact optional prompt-example mechanism: 6 categories (Accessible living, Pediatric healthcare familiarization, Sensory-friendly environments, Immersive education, Conceptual community reconstruction, Senior-friendly environments). Each one-click fills the prompt textarea. Never presented as AI output. | Done |

Verification: `npx tsc --noEmit` clean; `npx vitest run` = 56 files / 709 tests pass.

## 2. Task 4 review — Parallel Futures, Causal Ledger, Explore

Reviewed `src/ui/futuresPanel.ts`, `src/ui/ledgerPanel.ts`, `src/ui/causalLedgerPanel.ts`, `src/ui/ledgerFutures.ts`, `src/ui/shell.ts` (immersive mode). Finding: **no UX gaps**. All three areas are complete:

- Parallel Futures: preview/apply split, error states, busy states with spinner, stale/rebase, side-by-side comparison table, cancel support, per-future undo/redo, empty state, Director prompt with recorded/live distinction.
- Causal Ledger: loading spinner, error state ("History unavailable"), empty state, filtering with counts, roving-tablist keyboard nav, focus-entity integration, model-written labels quoted and flagged "AI-written label · not a verified fact", integrity issues visible but never hidden.
- Explore / immersive mode: enter/exit toggle, exit/reset/help buttons, camera-controls help popover, hides topbar+panels, shows immersive controls, clears active tool on entry.

Nothing to implement for Task 4.

## 3. UI→engine dependencies that remain (engine agent owns these)

### 3.1 Living Characters — `/api/director/character` (BLOCKED until wired)

The UI is built and shows an "unavailable" state until the engine wires a
`CharacterClient`. `src/director/characterClient.ts` defines the contract:

```ts
export interface CharacterClient {
  /** Send one turn. Returns the character's proposal; never mutates the world. */
  turn(req: CharacterTurnRequest): Promise<CharacterTurnResult>;
}
```

The engine agent must:
1. Implement `CharacterClient` backed by `POST /api/director/character` (same
   proxy/validator/stale-future guard as `requestProposal`).
2. Construct `new LivingCharacters({ actions, characterClient: <impl> })` in
   `src/main.ts` (currently `characterClient: null`).
3. Safety: `src/director/characters.ts` already has `admitCharacterTurn` and
   `CHARACTER_KIND`; `src/director/apply.ts` `applyTranslation` applies a
   proposal as one undoable batch. The UI calls `applyTranslation` on explicit
   Accept only — never auto-applies.

Files the engine agent may touch: `src/director/characterClient.ts` (add impl),
`src/main.ts` (wire it). Files the engine agent must NOT touch:
`src/ui/characterConversation.ts`, `src/ui/livingCharacters.ts`, `src/ui/styles.css`.

### 3.2 AI World Studio — already wired (no engine work)

`runAiGeneration` / `runGeneration` in `src/ui/worldgenModel.ts` are backed by
`requestAiInterpretation` (`./worldgen/aiClient`) → server Gemini. Feedback
states (LIVE inference, explicit FALLBACK, generation failure, Retry, AI
unavailable) all exist and correctly never present fallback as live. The new
prompt-example mechanism is UI-only (fills the textarea; the user still hits
"Plan worlds").

## 4. Potential file conflicts with the engine agent

| File | UX owns | Engine may touch | Conflict risk | Resolution |
|---|---|---|---|---|
| `src/main.ts` | yes (wiring) | yes (wire `characterClient`, other engine deps) | **High** — both append to `boot()` and the `actions`/`StudioActions` object | Single owner edits `main.ts`; the other reviews. UX already added `livingCharacters` line 277 and registers 5 tools lines 298-301. |
| `src/director/characterClient.ts` | yes (interface only) | yes (implementation) | **Low** — interface is stable; impl is additive | Engine adds impl behind the same exported interface; no signature change. |
| `src/ui/*` (all) | yes | no | — | Engine must not edit UI files. |
| `src/director/*` (except `characterClient.ts`) | no | yes | — | UX must not edit director files except `characterClient.ts` interface and `safety.test.ts` module list. |
| `src/ui/styles.css` | yes | no | — | Engine must not add CSS here. |

### 4.1 `src/main.ts` conflict detail

UX additions in `boot()`:
- Line 277: `const livingCharacters = new LivingCharacters({ actions, characterClient: null });`
- Lines 298-301: `shell.registerTool(...)` for all 5 tools including `livingCharacters`.

Engine additions needed:
- Import and construct the `CharacterClient` impl.
- Pass it to `new LivingCharacters({ actions, characterClient: impl })` (replace `null`).

If both edit `main.ts`, the merge is mechanical (different lines in `boot()`). No semantic conflict as long as `actions` (already defined line 150) is shared.

## 5. What the engine agent must NOT do

- Do not create a fake backend / fabricate AI responses / auto-apply proposals.
- Do not auto-apply character conversation proposals; Accept/Reject is explicit in the UI.
- Do not edit `src/ui/characterConversation.ts`, `src/ui/livingCharacters.ts`,
  `src/ui/worldgenPanel.ts`, `src/ui/styles.css`, `src/ui/shell.ts`,
  `src/ui/ledgerPanel.ts`, `src/ui/futuresPanel.ts`, `src/ui/causalLedgerPanel.ts`,
  `src/ui/ledgerFutures.ts`, `src/ui/aiWorldStudio.ts`, `src/ui/director.ts`.
- Do not change the `CharacterClient` interface in `src/director/characterClient.ts`
  without agreeing with the UX owner first (it is the UI/engine boundary).

## 6. Gates before handoff is complete

1. `npx tsc --noEmit` — clean (verified).
2. `npx vitest run` — 709 pass (verified; one worldgen diversity test flaky under
   parallel load, passes in isolation; unrelated to these changes).
3. Engine agent wires `CharacterClient` and replaces `characterClient: null` in
   `src/main.ts`.
4. Re-run `npx tsc --noEmit` and `npx vitest run` after wiring.

## 7. Files summary (UX-owned, created or modified)

Created: `src/director/characterClient.ts`, `src/ui/characterConversation.ts`.
Modified: `src/ui/shell.ts` (tagline), `src/ui/livingCharacters.ts` (options +
conversation integration), `src/ui/styles.css` (conversation + example styles),
`src/main.ts` (LivingCharacters wiring with `characterClient: null`),
`src/director/safety.test.ts` (module list),
`src/ui/worldgenPanel.ts` (prompt-example constant + UI row).
