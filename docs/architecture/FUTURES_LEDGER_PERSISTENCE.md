# Parallel Futures & Causal Ledger — Persistence Investigation (Priority 4)

Date: 2026-11-30. Branch `integration/quality-gate-1125`.
Scope: verify the existing Parallel Futures + Causal Ledger, connect transformation
history to the ledger, and investigate **backward-compatible** persistence of
alternatives and history. No architectural rewrite is proposed.

## 1. What already works (reused, not rewritten)
- **Parallel Futures** (`src/core/futures.ts`): fork / apply / undo / redo /
  compare / compareAll / rebase / commit / discard. Invariants (tested):
  1. Creating, changing, previewing, comparing or discarding a future never
     mutates the original world or its log.
  2. A future's state is exactly `applyEvents(base, all step events)`.
  3. Commit is refused when stale, when a pinned entity would change, or when
     empty/closed/unknown.
  4. Commit applies only that future's events as ONE atomic, undoable batch;
     other futures become stale and can be rebased or discarded.
  5. Steps are bounded (`FUTURE_LIMITS`), memory ∝ maxFutures × maxSteps ×
     changed entities (unchanged entities are shared).
- **Causal Ledger** (`src/core/ledger.ts`): one entry per log entry with recorded
  cause (event / batch / proposal / undo / redo / future) and observed effects;
  `consistent` + `verifyLedgerChain` prove the ledger replays to the live state.
- **Verification:** 78 futures/ledger tests pass; the new
  `Causal Ledger: deterministic transformation history is connected` test proves a
  move+scale+recolor batch is recorded as one applied proposal entry with per-op
  actions and the transformed entity as its effect, and that the ledger replays to
  the live state.

## 2. Current persistence boundary
`src/persistence/saveFile.ts` (format v1) stores **only the canonical world**
(metadata, seed, seq, entities, order, provenance) plus an optional verified
`worldgen` blueprint. It explicitly does **not** store:
- undo/redo history or the session log,
- the Causal Ledger (it is *derived* from the log),
- Parallel Futures or their previews.

This is deliberate (docs/persistence/PERSISTENCE.md) and keeps saves small and
secret-free. Restore/import therefore start a fresh history, ledger and futures.

## 3. Backward-compatible persistence options (investigation only)

### 3a. History / ledger
- The ledger is a pure function of `(initialWorld, log)` (`buildLedger`). To
  persist it you only need the **log**, not the ledger itself.
- The log is replayable and already validated (`replayLog`, `checkLogEntryShape`).
- **Backward-compatible plan (not implemented):** add an OPTIONAL `history`
  section to the save envelope and bump `SAVE_VERSION` to 2 with a migration
  `MIGRATIONS[1]` that treats a v1 file (no `history`) as an empty history.
  v1 files remain loadable (new code reads old files); v2 files with `history`
  are rejected by old v1 readers only if they contain unknown keys — so the
  `history` section must be gated behind the version bump, exactly as `worldgen`
  is today. Size must be bounded by `SAVE_LIMITS.maxBytes`; the log for a normal
  session is small (KBs), and a hard cap (e.g. 1 MB) keeps it safe.
- **Risk:** low. The log is already validated on load; a corrupt log fails the
  whole load atomically (same rule as the world).

### 3b. Parallel Futures (alternatives)
- Futures reference a base `World` + step events and are in-memory only. They are
  **not** part of the canonical world and must never be silently applied.
- **Backward-compatible plan (not implemented):** persist open futures as an
  OPTIONAL `futures` section (v2): each future's label, source, base fingerprint,
  and step events (already shape-checked). On load, re-verify each future's base
  replays and re-run `tryStep`; a future that no longer applies is dropped with a
  notice, never applied. This reuses `createFuturesManager` + `forkFromSnapshot`
  with no new mutation path.
- **Risk:** medium (more state). Because futures are exploration-only until an
  explicit commit, the safe default is to persist them as **closed/exploration**
  and require the user to re-open/commit; never auto-commit on load.

### 3c. Recommendation
- Ship 3a (history) first: it is small, low-risk, and makes the ledger survive a
  reload — the most valuable "meaningful history" persistence.
- Treat 3b (futures) as a follow-up behind the same v2 migration; do not persist
  previews (derived, large, and re-creatable).
- Both are additive, versioned, and keep v1 files readable — no rewrite of the
  store, ledger or futures.

## 4. Scope decision (explicit)
- **Verified and connected:** futures create/compare/select/commit with
  original-world preservation; transformation history → Causal Ledger.
- **Investigated, not implemented this pass:** versioned persistence of the log
  (3a) and open futures (3b). The exact, backward-compatible migration path is
  recorded above so it can be implemented without an architectural rewrite.