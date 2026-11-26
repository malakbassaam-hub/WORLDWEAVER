# HumanLens Image Capture — Handoff to Kilo (render layer)

The HumanLens orchestration loop (`src/director/humanlensOrchestrator.ts`, `runHumanLensReview`)
is implemented and tested end-to-end with fixture captures. It needs one real implementation of
the `CaptureProvider` function type from the renderer (`src/render/**`, Kilo's ownership area).
This document is the complete, minimal contract — nothing in the orchestrator needs to change
once this exists; it is passed in as a plain function.

## The type to implement

```ts
// src/director/humanlensOrchestrator.ts — already defined, import it, do not redefine it.
export interface CaptureView {
  readonly label: string;
}
export interface CaptureRequest {
  readonly worldId: string;
  readonly views: readonly CaptureView[];
  readonly signal: AbortSignal;
}
export interface CapturedImage {
  readonly label: string;
  readonly mimeType: 'image/png' | 'image/jpeg';
  readonly data: string; // base64, NO "data:" prefix
}
export type CaptureResult =
  | { readonly ok: true; readonly images: readonly CapturedImage[] }
  | { readonly ok: false; readonly reason: string };

export type CaptureProvider = (request: CaptureRequest) => Promise<CaptureResult>;
```

## Exact requirements

| Requirement | Value |
|---|---|
| Image format | `image/png` or `image/jpeg`, base64, **no** `data:image/png;base64,` prefix |
| Max size per image | 2 MB decoded (`server/director/humanlens.ts`, `HUMANLENS_REQUEST_LIMITS.maxImageBytes`) |
| Max images per call | 3 (`HUMANLENS_REQUEST_LIMITS.maxImages`) |
| Camera viewpoints requested | `request.views` — currently `[{label:'overhead'}, {label:'eye-level'}, {label:'functional-area'}]` (`DEFAULT_VIEWS` in the orchestrator). You decide the actual camera placement for each label; return one `CapturedImage` per view you could produce, using the SAME `label` string back so the orchestrator and HumanLens's system instruction can refer to "the overhead view" etc. |
| Capture timing | Called once per review cycle, after the world (and any previous cycle's repair) has settled. Do not call it mid-animation or before the scene has rendered at least one real frame. |
| World identity | `request.worldId` — confirm you are capturing the world the orchestrator thinks is current; if your renderer is showing a different/stale world, return `{ ok: false, reason: 'stale world' }` rather than screenshot the wrong thing. |
| Cancellation | `request.signal` — if it aborts mid-capture, resolve promptly with `{ ok: false, reason: 'cancelled' }`. Do not hang. |
| Error handling | Any failure (WebGL context lost, renderer not mounted, timeout) → `{ ok: false, reason: '<short description>' }`. Never throw; never return a partial/corrupt image. |
| Minimum to proceed | At least 1 image. Returning fewer than requested is fine (the orchestrator treats 0 images as a degraded review, 1+ as enough to proceed). |

## What happens on your side is entirely up to you

The orchestrator does not care how you render the frame, whether you use the main canvas or an
offscreen one, what resolution you choose, or what encoder you use for PNG/JPEG — only the
returned shape above. A reasonable approach: render each requested view to an offscreen canvas at
a modest resolution (960×540 is plenty for a vision model and keeps payload size well under the
2 MB limit), `canvas.toBlob('image/jpeg', 0.85)`, then base64-encode.

## How it gets used (for context, not something you need to implement)

```ts
import { runHumanLensReview } from '../director/humanlensOrchestrator';
import { requestHumanLensReview } from '../director/client';

const result = await runHumanLensReview({
  store, // the live WorldStore
  worldId: world.id,
  prompt: originalUserPrompt,
  requirements: extractedRequirements,
  capture: yourCaptureFunction, // <-- this is the only piece missing
  request: (body, signal) => requestHumanLensReview(body, { signal }),
  progress: humanLensProgressInstance, // Kilo's HumanLensProgress; already compatible, see
                                        // src/director/humanlensProgressAdapter.test.ts
});
```

## Current status

- Orchestration logic: DONE, 10/10 tests (`src/director/humanlensOrchestrator.test.ts`), all
  using explicitly labeled fixture captures and fixture Gemini responses — this proves the
  sequencing, repair-application, and progress-event logic, not real visual intelligence.
- Progress-event wiring: DONE, verified at compile time AND run time that a real
  `HumanLensProgress` instance satisfies the orchestrator's `ProgressSink` interface with zero
  adapter code (`src/director/humanlensProgressAdapter.test.ts`).
- Capture: **NOT IMPLEMENTED**. This is the one piece blocking an actual end-to-end run with real
  images (live Gemini visual-review quality is a separate, also-unverified question — see
  `docs/engine/HUMANLENS_FEASIBILITY.md`).

Once a `CaptureProvider` exists, running the loop against a real `GEMINI_API_KEY` is the single
remaining step to move HumanLens from "pipeline verified with fixtures" to "visual review
verified live."
