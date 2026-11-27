# HumanLens Live Acceptance Session — Consolidated Prep

Priority 3 of the 2026-11-26/27 intelligent-engine sprint. This document prepares ONE
owner-assisted session that answers every open HumanLens question in one pass, reusing the
secure key-handling workflow already established in `docs/LIVE_TEST_RUNBOOK.md` and
`docs/LIVE_ACCEPTANCE.md` and `scripts/start-live.ps1`. It does not duplicate those documents'
startup mechanics; it adds the HumanLens-specific checks they do not cover (those two documents
are about world CREATION and EDIT through `/api/director` and `/api/director/scene`; HumanLens is
a third, separate endpoint, `/api/director/humanlens`, that sends IMAGES, not just text).

**Status at the time of writing: every step below is BLOCKED.** No `GEMINI_API_KEY` is available
in this agent's environment, and no image-capture implementation exists yet (`CaptureProvider` is
Kilo's `src/render/**` responsibility — see `docs/engine/HUMANLENS_CAPTURE_HANDOFF.md`). This
document is the complete, ready-to-run plan for when both become available; it is not a report of
results, because none exist.

## What this session must answer

1. **Model availability for image input.** Does `gemini-3.5-flash-lite` (the one model this
   project is configured to use everywhere) accept `inlineData` image parts in
   `generateContent` at all, and does it return a normal response rather than a refusal or an
   error for an image-plus-structured-output request?
2. **Image-input compatibility with the existing request shape.** Does the exact request body
   `server/director/humanlens.ts` builds (system instruction + `requirements` + world context +
   up to 3 images, `responseMimeType: application/json`, `responseSchema`) work end to end, or
   does something about combining images with a strict JSON schema need adjustment?
3. **Structured findings quality.** When HumanLens is shown a scene with a KNOWN, specific,
   named defect, does its `findings` array name that defect (a true positive), or only produce
   generic aesthetic commentary that doesn't actually describe what's wrong?
4. **Defect detection rate.** Across a small deliberately varied set of known-defect scenes
   (see "Test scenes" below), how many defects are correctly identified? How many false
   positives appear on a scene with NO known defect?
5. **Repair application.** When a finding includes a `repair` operation, does
   `runHumanLensReview()` apply it correctly through the real validated pipeline, and does the
   world actually look better afterward (not just "no validator errors")?
6. **Final verification.** After repairs, does `revalidateLive()` report clean, and — the part
   no automated check can answer — does the SCENE actually look right to a human looking at the
   second round of screenshots?
7. **Latency.** How long does one full review cycle take in practice (capture + request +
   model latency + parse + repair + revalidate), end to end, for a human waiting on it?
8. **API usage.** How many requests, how much data per request (image payload size in
   practice, not just the 2 MB/image ceiling), and whether this fits inside the project's
   existing `DIRECTOR_MIN_INTERVAL_MS` pacing without the owner needing to wait unreasonably
   long between cycles.

## Preconditions (must all be true before starting)

- [ ] Kilo has implemented a `CaptureProvider` (the function type in
      `src/director/humanlensOrchestrator.ts`) satisfying the contract in
      `docs/engine/HUMANLENS_CAPTURE_HANDOFF.md`: PNG or JPEG, base64, no `data:` prefix, under
      2 MB per image, honors `AbortSignal`, confirms `worldId`.
- [ ] A `GEMINI_API_KEY` is available to the owner, from a project without billing enabled if
      possible (this session makes real API calls; see cost note below).
- [ ] `npm run build` and `npm test` both pass on the branch being tested (do not start a live
      session against a broken build).
- [ ] The owner has 30-45 minutes free and is at the keyboard throughout (the key is typed with
      hidden input and lives only in that PowerShell window, per the existing runbook's rules;
      nothing in this document changes that).

## Session structure (reuses the existing secure startup)

1. Follow `docs/LIVE_TEST_RUNBOOK.md` Step 1 exactly (hidden-input key entry, in one PowerShell
   window, never typed in plain text, never logged).
2. Start the dev server (`npm run dev`); confirm the startup log shows
   `mode=LIVE · model=gemini-3.5-flash-lite · key=configured`, exactly as the existing runbook
   describes, before doing anything HumanLens-specific.
3. Run the HumanLens-specific checks below, in the SAME window, using the SAME key.
4. Follow `docs/LIVE_TEST_RUNBOOK.md` Step 4 to remove the key when done.

## Test scenes (small, deliberately varied set)

Each scene is built from an existing engine fixture with ONE specific, named, verifiable defect,
so a true/false positive can be judged objectively rather than by impression.

| Scene | Base plan | Deliberate defect | What a correct finding should say |
|---|---|---|---|
| A: Museum, missing glazing | `museum` plan from `src/engine/acceptance.test.ts`, with `style.glazing` changed from `glass-walls` to `standard` | No glass walls, despite the prompt asking for them and the catalog clearly having pedestals/sculptures around | Should mention glass walls or large windows are missing/expected |
| B: Research lab, no defect (false-positive control) | `researchLab` plan, unmodified | None — this scene should be reported clean or with only minor findings | Should NOT invent a defect; if it does, that is a measured false positive, recorded as such |
| C: Family home, wrong room identity | `familyHome` plan, with the living room's `wallColor` changed to a bright clinical white and furniture limited to just a bed (simulating a bedroom mistakenly furnished and labeled as a living room) | Room reads as the wrong type for its label | Should mention the room does not look like what it is labeled |
| D: Pediatric exam room, blocked circulation (deliberately placed too close to the door) | `examRoom` plan, with one `family-seating` item's anchor moved to sit directly in front of the door opening (bypassing the coordinator's own door-clearance check by constructing the `PlacedRecord` directly for this test only — the normal pipeline would reject this, which is the point: this tests whether HumanLens ALSO catches it visually, as defense in depth) | An item visually blocks the door | Should mention something is blocking the entrance/doorway |

Scenes A, B, C use `specFromPlan`/`buildWorld` exactly as shipped. Scene D requires a hand-built
`CoordinatorResult` bypassing the real coordinator on purpose, to test HumanLens as a second,
independent check beyond the deterministic validator — it is not a claim that the deterministic
pipeline would ever produce this itself.

## Procedure per scene

1. Build the scene, get its `EngineResult`.
2. Load it into a running `WorldStore` (or the live app, if Kilo's capture only works through the
   full UI).
3. Call `runHumanLensReview()` with the real `requestHumanLensReview` client function (not a
   fixture), the real `CaptureProvider`, and `requirements` set to the specific features the
   scene's prompt asked for (for scene A: `["glass walls", "pedestals", "sculptures"]`).
4. Record, for this document's results table (to be filled in during the session, not now):
   - Whether the request succeeded at all (model availability, question 1-2).
   - The exact `findings` returned (structured findings quality, question 3).
   - Whether the named defect was mentioned (true positive) or missed (false negative).
   - For scene B: whether anything was incorrectly flagged (false positive).
   - If a `repair` was proposed and applied: before/after screenshots, and whether
     `revalidateLive()` reported clean.
   - Wall-clock time from calling `runHumanLensReview()` to it resolving (latency, question 7).
   - Request/response payload sizes from the browser dev tools network tab (API usage,
     question 8).

## Results (fill in during the session — currently empty, nothing has run)

| Scene | Request succeeded | Defect found | False positives | Repair applied | Revalidation clean | Latency | Notes |
|---|---|---|---|---|---|---|---|
| A | — | — | — | — | — | — | not yet run |
| B | — | — | — | — | — | — | not yet run |
| C | — | — | — | — | — | — | not yet run |
| D | — | — | — | — | — | — | not yet run |

## Cost and rate-limit note

Each scene is at most 2 HumanLens requests (initial review + one post-repair revalidation
review), so 4 scenes is at most 8 requests, well under the kind of volume that would matter even
on a billed project, and the existing `DIRECTOR_MIN_INTERVAL_MS` (≥5000ms) pacing already shared
by every Director endpoint applies here too — no separate rate-limit configuration is needed for
this session.

## After the session

Whatever the actual results are, record them honestly in this document's results table and in
`status.md`, including negative results (HumanLens frequently wrong, or image input not
supported by the configured model at all). A session that disproves the approach is still a
successful session: it answers the open question instead of leaving it BLOCKED indefinitely.
