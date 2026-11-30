# Live Verification (owner-side, quota-conscious)

Date: 2026-11-30. Branch `integration/quality-gate-1125`.
Goal: let the owner personally verify the integrated product today with minimal Gemini quota.
**Never paste an API key into the client, a save file, or this doc.** The key is read only by the local server from the environment.

## 1. One launch command (PowerShell)
```powershell
$env:GEMINI_API_KEY = "<owner-key>"; $env:DIRECTOR_MODE = "live"; npm run dev
```
Then open the printed URL (default `http://localhost:5173`).
- Recorded/offline (no key, no quota): omit the key and use `npm run dev` (defaults to recorded) — nothing is ever sent to Gemini.
- Production-like: `npm run build; npm run preview` (still needs the server env for live; `npm run preview` serves `dist/`).

## 2. Quota-conscious live sequence (about 3 paid calls total)
1. **Text-guided create (1 call).** Type a new prompt in the command bar → Create. Confirm the world renders and the status no longer says "not AI".
2. **HumanLens review (1 vision call).** Open the AI World Studio and run HumanLens on the generated world. Read the recommendations, then **approve or decline** in the dialog (approval is required; nothing is applied without it).
3. **One deterministic edit (0–1 call).** Move/recolor/scale an object; undo/redo. These are deterministic and free.
4. **GLB download (0 calls).** Click **GLB**; open the `.glb` in any glTF viewer to confirm real geometry.
5. **Save / Export (0 calls).** Save, reload, Restore; export a `.worldweaver.world` file and re-import it.

Stop here. Do not loop creation/HumanLens; each iteration spends quota.

## 3. Live vs recorded — never conflate
- **Live**: `DIRECTOR_MODE=live` + a server-side key; the status drops "not AI" and results come from Gemini.
- **Recorded**: no key / `DIRECTOR_MODE=recorded`; the UI labels results "not AI" and the HumanLens endpoint answers `NOT_LIVE` (review is honestly degraded). Recorded runs never represent recorded inference as live.

## 4. What to check (acceptance)
- Text create → real 3D render + walk/explore.
- Deterministic transform + undo/redo + Causal Ledger entry.
- Parallel Futures: create/compare; original world unchanged until an explicit commit.
- HumanLens: capture → recommendations → **approval** → applied (or declined, world unchanged).
- Gallery: save, rename (topbar double-click), close, reopen, import/export.
- GLB: real binary download + reimport.
- `npm test` and `npm run build` green (already verified on this branch).