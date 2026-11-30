# Independent Review — Integrated Product (final gate)

Date: 2026-11-30. Branch `integration/quality-gate-1125`. Reviewer lenses: competition judge, first-time user, professional designer, reliability & security engineer. Method: read the integrated flow + run the browser acceptance suite (`tests/e2e/acceptance.spec.ts`, 3/3 pass in Chrome) and the unit suite (1068 pass).

## A. Competition judge
- **Strengths:** real 3D generation from text/image; deterministic, undoable edits; Parallel Futures with original-world preservation; a derived Causal Ledger that replays to the live state; user-approved HumanLens repairs; real GLB export (verified in-browser); native save/分享 with no cloud.
- **Gaps (honest):** live Gemini verification is owner-key gated; structural editing (room/door dimensions) is deferred with a documented safe path; bundle is ~696 kB (WW-013).
- **Verdict:** genuinely functional and demoable today; not a mock.

## B. First-time user
- **Flow verified:** open → type a sentence → Create → walk/explore → edit → undo → Save → reload → Restore → GLB → Export. Rename is discoverable via the title tooltip (double-click).
- **Confirmed friction fixed/acceptable:** approval dialogs are explicit (HumanLens never auto-applies); recorded mode is clearly labelled "not AI".
- **Residual:** double-click-to-rename is not obvious to everyone; a visible pencil affordance is a possible polish item (not a defect).

## C. Professional designer
- **Strengths:** glass panels, consistent icon set, top toolbar (Save/Restore/Export/GLB/Import/Undo/Redo), inspector, ledger/futures panels, Alpine photoreal viewer as a separate iframe.
- **Confirmed defect fixed this pass:** the inline rename input had no styling; added `.ww-world-rename` styling so it matches the topbar.
- **Residual:** large bundle; some panels dense. No functional defects.

## D. Reliability & security engineer
- **Save/load:** v2 envelope; world + optional verified history; checksum; unknown-key rejection; API-key-like strings refused; atomic (no partial). History is validated by replay and is **best-effort** (omitted when absent/too large).
- **Confirmed defect fixed this pass:** an over-long but well-shaped history previously failed the whole load (could brick a valid large world). Now omitted (world still loads); shape/replay tampering remains fatal.
- **Renderer lifecycle:** one studio renderer; suspended while the Alpine iframe viewer is open (no dual heavy renderers). GLB export uses the live scene read-only.
- **Secrets:** key is server-side only; never serialized (API_KEY_LIKE guard on world, blueprint and history).
- **Residual risks:** structural editing deferred; live path untested here (no key); `ResizeObserver loop` is a benign browser warning, not an app error.

## Defects confirmed and repaired
1. Inline rename input unstyled → added `.ww-world-rename` CSS.
2. Over-long history could fail an otherwise-valid load → now omitted (best-effort), tamper still fatal.

## Non-defects / accepted limitations
- Structural editing (documented path), live Gemini (owner key), bundle size (WW-013), double-click rename discoverability.