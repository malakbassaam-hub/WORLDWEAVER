# HumanLens Visual Review — Feasibility Investigation

Date: 2026-11-26/27. Branch: `integration/quality-gate-1125`.

This document separates what is **implemented and tested**, what is **researched but
unverified**, and what is a **genuine external blocker**, per the sprint's explicit requirement
not to discover this at the end.

## 1. Can Gemini accept image input at all?

**Researched, not independently live-confirmed this session.** Google's public API
documentation (`https://ai.google.dev/gemini-api/docs/image-understanding`, redirecting to
`https://aistudio.google.com/docs/image-understanding`) confirms Gemini models are built
multimodal and accept images via URL, inline base64 data, or the Files API. The REST
`generateContent` endpoint (the one this proxy already calls for every other Director feature)
accepts `contents[].parts[]` entries of the form `{ inlineData: { mimeType, data } }` alongside
`{ text }` entries in the same array — this is long-standing, stable, well-documented REST API
shape, independent of today's doc tooling limitation below.

**Tooling limitation hit while researching:** the current `/docs/api-reference/generate-content`
and `/docs/models` pages are client-rendered app shells with no static content this session's
fetch tool could execute JavaScript for, so the exact current field names could not be re-confirmed
byte-for-byte against the live page today. The implementation here follows the stable, long-established
REST shape (`inlineData`, not `inline_data`) that WORLDWEAVER's existing proxy architecture assumes
elsewhere; it has not been exercised against the real endpoint.

## 2. Does `gemini-3.5-flash-lite` (the configured model) specifically support image input?

**NOT VERIFIED.** The model name suggests a lightweight/fast tier; "flash-lite" models in the
Gemini family have historically supported multimodal input, but this project's specific
configured model was not confirmed against a live call. **No `GEMINI_API_KEY` is available in
this session** (confirmed: `[Environment]::GetEnvironmentVariable("GEMINI_API_KEY")` returns
empty). This is the actual, immediate, documented blocker — established now, not at the end of
the sprint, per the sprint's explicit instruction.

## 3. What is actually implemented and unit-tested (no live call)

| Component | File | Status |
|---|---|---|
| Finding/review schema, strict validation | `src/director/humanlens.ts` | DONE, 10/10 unit tests |
| Repair-as-validated-operation (delegates to the existing proposal validator) | `src/director/humanlens.ts` | DONE, tested: valid repairs pass, an invented operation shape is rejected |
| Request validation (prompt, requirements, world, images: count, size, base64 shape) | `server/director/humanlens.ts` | DONE |
| Gemini request body builder (system instruction + image parts) | `server/director/humanlens.ts` | DONE |
| `/api/director/humanlens` endpoint (recorded-mode NOT_LIVE, live-mode call, response validation) | `server/director/handler.ts` | DONE, 8/8 integration tests with the upstream Gemini call mocked |
| Safety: no network code, no eval, no key exposure in this module | `src/director/safety.test.ts` | DONE, passes automatically (no fetch/eval/storage code exists in `humanlens.ts`) |

All of the above is tested with the upstream `fetch` call **mocked**. None of it has been
exercised against the real Gemini API.

## 4. What is NOT done (blocked on a live key)

- Whether a real call with real screenshots returns parseable, *useful* structured findings at
  all (vs. generic text, vs. a refusal, vs. an empty findings list every time).
- Whether `gemini-3.5-flash-lite` can actually identify the defects listed in the sprint
  (museum-looks-residential, incorrectly split open-plan rooms, wrong furniture, weak
  architectural identity, poor materials, unnatural lighting, missing features, blocked
  circulation, wrong proportions) at a useful true-positive rate, or only produces generic
  aesthetic commentary.
- Actual request latency and image payload size with real screenshots (the request-size limit
  chosen, 6 MB body / 2 MB per image, is a reasoned upper bound, not a measured one).
- Quota/free-tier behavior under the existing project-wide rate limiting
  (`DIRECTOR_MIN_INTERVAL_MS`, shared with every other Director endpoint).
- Image capture itself: no renderer-side screenshot method exists yet in `src/render/**`
  (Kilo's ownership area). This document defines the request contract
  (`HumanLensImage { label, mimeType, data }`, base64, no `data:` prefix) that whatever capture
  method is built must produce; it does not implement capture.

## 5. Smallest owner-assisted feasibility test (once a key is available)

1. Set `GEMINI_API_KEY` in the server environment (never commit it, never log it — the existing
   Director proxy conventions already enforce this).
2. Build one engine world with a known, specific defect (for example: a `museum` plan whose
   `style.glazing` was accidentally left `standard` instead of `glass-walls`, so it visibly
   lacks glass walls and pedestals).
3. Capture one overhead screenshot (any ad-hoc method is fine for this feasibility check; it
   does not need to be the production capture path).
4. POST it to `/api/director/humanlens` with `prompt` set to the original request and
   `requirements: ["glass walls", "pedestals", "sculptures"]`.
5. Check: did the review's `findings` mention the missing glass walls specifically (a true
   positive), or only generic commentary (a miss)? Record the result here.
6. Repeat with a world that has NO defect, to measure false positives (findings invented where
   nothing is wrong).

Until this test runs, HumanLens's *live* quality is **BLOCKED**, honestly reported as such in
every acceptance report. The *pipeline* around it (validation, the repair-as-operation
contract, the endpoint, the progress-UI event integration with Kilo's `HumanLensProgress`) is
DONE and independently testable without a key, which is what this checkpoint delivers.

## 6. Degraded-mode behavior (already implemented)

- Recorded mode: `/api/director/humanlens` returns `503 NOT_LIVE` and calls Gemini zero times —
  it never fabricates a review, matching every other Director endpoint's honesty rule.
- A review with `degraded: true` is a valid, accepted response: the model itself reports when
  the review could not be completed properly (not when the world merely has problems). The
  bounded-repair orchestration (not yet wired to an actual generation pipeline event sequence
  this checkpoint — see "Remaining work" below) must treat `degraded: true` as "skip repair,
  report degraded," per the sprint's explicit instruction.

## 7. Update (2026-11-26, later checkpoint): orchestration is now DONE, still fixture-only

The end-to-end orchestration loop described as "remaining work" above was built and tested in a
later checkpoint this sprint: `src/director/humanlensOrchestrator.ts`, `runHumanLensReview()`.

| Item | Status |
|---|---|
| Full loop (capture → submit → validate → translate+apply → revalidate → bounded repeat → final event) | DONE, `src/director/humanlensOrchestrator.ts` |
| Repair applied through the real validated pipeline (`translateProposal`/`applyTranslation`, same as a normal Director edit; one undo step) | DONE, exercised end-to-end with fixture findings |
| Bounded cycle count (`HUMANLENS_LIMITS.maxRepairCycles`) enforced by the loop | DONE |
| Progress events driving Kilo's real `HumanLensProgress` class | DONE (structural `ProgressSink` interface, proven compatible by direct assignment of a real instance) |
| Pinned entities / mandatory requirements provably preserved under a HumanLens-proposed repair | DONE — a repair targeting a pinned entity is rejected and the entity is proven byte-for-byte unchanged (same object reference); a mixed batch (one valid + one pinned-target repair) is rejected as a WHOLE, not half-applied |
| Repair status accurately reflects whether anything was actually dispatched, not just whether its own dry run passed | DONE — a real reporting bug here (a sibling-rejected batch could report an individually-dry-run-clean operation as "applied" when nothing was written) was found by this verification and fixed |
| Live image capture | still BLOCKED on Kilo's `CaptureProvider` implementation (contract: `docs/engine/HUMANLENS_CAPTURE_HANDOFF.md`) |
| Live Gemini image understanding quality (sections 1-2, 4-5 above) | still BLOCKED, no `GEMINI_API_KEY` in this environment |

Every orchestrator test uses explicitly labeled `FIXTURE_*` data (see the file's own header
comment). This update does not change the live-quality blocker status in sections 1, 2, 4 and 5
above: the pipeline AROUND HumanLens is now completely built and independently verified; HumanLens
itself (real image understanding) remains unverified against the real API.

See `docs/HUMANLENS_LIVE_SESSION_PREP.md` for the consolidated live acceptance session plan
covering model availability, image-input compatibility, structured findings quality, defect
detection rate, repair application, final verification, latency and API usage — the single
session this and the Director's own live runbook (`docs/LIVE_TEST_RUNBOOK.md`) both feed into.
