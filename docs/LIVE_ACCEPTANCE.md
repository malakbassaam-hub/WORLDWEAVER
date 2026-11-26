# Live acceptance: generate a world with real Gemini through the shared engine

Only you run this. The key is read with hidden input in this window only. It is never printed, logged, committed or written to disk.

## Why yesterday's start was unconfirmed (evidence from this machine, 2026-11-26)

- No Node process was running and nothing listened on port 5173 before today's check: the dev server from yesterday was not alive.
- `npm run dev` itself works here (Vite 8 ready in about 3 s on http://127.0.0.1:5173/, PowerShell 5.1.26100, Node 24.22.1, execution policy RemoteSigned, `npm.cmd` present).
- Before the "ready" line, Vite prints a wall of about 80 lines ("import ... without a file extension"). It is harmless but looks like a failure, and the "ready" line is easy to miss. `scripts/start-live.ps1` silences it.
- Vite is configured with `strictPort: false`: if port 5173 is busy, it silently takes 5174 and the page you opened on 5173 would be an older server. The script refuses to start when 5173 is busy and tells you which process holds it (it never stops anything).
- I could not see your window, so the exact failure yesterday is NOT proven. These are the observed risks.

## Start (one command)

Open Windows PowerShell and paste:

```powershell
powershell -ExecutionPolicy Bypass -File C:\Users\user\WORLDWEAVER-WORLDGEN-UX-1122\scripts\start-live.ps1
```

It checks the folder and branch, checks the port, asks for the key (hidden), sets live mode and starts the server.

Expected output (the last lines):

```
[director] mode=LIVE - model=gemini-3.5-flash-lite - key=configured
  VITE v8.x  ready in ~3000 ms
  Local:   http://127.0.0.1:5173/
```

Open **http://127.0.0.1:5173/** in Chrome. The command bar must say "Gemini is connected". Leave the window open; Ctrl+C stops the server.

If it says `mode=RECORDED` or "Gemini is not configured", the key did not reach the server: close the window and run the command again.

## Try

1. Residential interior with a hall: `A bright three-bedroom family home with an open kitchen, a living room, two bathrooms and a hallway`.
2. Compact studio (single row, archway): `A small studio apartment with one open living and sleeping area and a kitchenette`.
3. Pediatric examination room: `A small pediatric examination room with a child-height couch, a desk, two chairs and a hand basin`.
4. Your own sentence.
5. The chip must read `Gemini plan · shared engine`. `Offline plan · not AI` means Gemini did not answer (the bar offers Retry).
6. Walk: press Walk (or `G`), W A S D, drag to look, Esc leaves.
7. Edit: `Remove the rug and add two plants` (needs Gemini), or use the inspector. Undo with Ctrl+Z, redo with Ctrl+Shift+Z.
8. Save, reload, Restore.

## Report back

The chip text, whether the layouts differ, anything blocked, the Details panel warnings, any error. Never paste the key.

## Known limits today

Sofa and bed headboard styling is placeholder-grade; Adaptive Living awaits your reference images. People are not shown (no licensed character assets). Hospital equipment is reported as unsupported.
