/**
 * Composition point connecting the three pieces built separately this sprint into one callable
 * HumanLens review session against the LIVE app: the real capture adapter
 * (src/director/humanlensCaptureAdapter.ts), the real network client
 * (requestHumanLensReview, src/director/client.ts), and Kilo's real vendored progress UI
 * (src/ui/humanLensProgress.ts) — driving the orchestration loop
 * (src/director/humanlensOrchestrator.ts) that was previously only exercised with FIXTURE data in
 * tests. This module is the "connect the actual CaptureProvider to the HumanLens orchestration
 * pipeline and progress UI" step; it adds no new business logic of its own.
 */
import type { WorldStore } from '../core/store';
import { requestHumanLensReview } from './client';
import type { CaptureRenderer, CreateCaptureAdapterOptions } from './humanlensCaptureAdapter';
import { createCaptureAdapter } from './humanlensCaptureAdapter';
import { runHumanLensReview, type HumanLensApprovalFn, type HumanLensRunResult, type ProgressSink } from './humanlensOrchestrator';

export interface RunLiveHumanLensSessionOptions {
  readonly store: WorldStore;
  readonly renderer: CaptureRenderer;
  readonly worldId: string;
  readonly prompt: string;
  readonly requirements: readonly string[];
  /** Kilo's real HumanLensProgress instance (src/ui/humanLensProgress.ts), or any ProgressSink. Omit for a headless run. */
  readonly progress?: ProgressSink;
  readonly signal?: AbortSignal;
  readonly model?: string;
  readonly captureOptions?: CreateCaptureAdapterOptions;
  /** User-approval gate: when set, each cycle's repairs are proposed and applied only if the user approves. */
  readonly approve?: HumanLensApprovalFn;
}

/**
 * Runs one real HumanLens review session against the live app: captures real images from the
 * live renderer, sends them to the real `/api/director/humanlens` endpoint, and applies any
 * accepted repairs to the live `WorldStore` exactly as a normal Director edit would.
 *
 * This function makes a real network request if `requirements`/`prompt` are supplied and the
 * server is in live mode; in recorded mode the request itself still happens and the server
 * honestly answers `NOT_LIVE` (never fabricating a review), which `runHumanLensReview` already
 * reports as `degraded: true` with a clear `skippedReason` — the same honesty rule as every other
 * Director endpoint.
 */
export function runLiveHumanLensSession(options: RunLiveHumanLensSessionOptions): Promise<HumanLensRunResult> {
  const capture = createCaptureAdapter(options.renderer, options.captureOptions);
  return runHumanLensReview({
    store: options.store,
    worldId: options.worldId,
    prompt: options.prompt,
    requirements: options.requirements,
    capture,
    request: (body, signal) => requestHumanLensReview(body, { signal }),
    ...(options.progress ? { progress: options.progress } : {}),
    ...(options.signal ? { signal: options.signal } : {}),
    ...(options.model ? { model: options.model } : {}),
    ...(options.approve ? { approve: options.approve } : {}),
  });
}
