/**
 * HumanLens capture adapter: implements the `CaptureProvider` function type
 * (`src/director/humanlensOrchestrator.ts`) against a MINIMAL typed renderer interface, not the
 * full `SceneRenderer` class and not any private internals.
 *
 * `CaptureRenderer` below lists exactly the five things capture needs: a canvas to read pixels
 * from, camera-state get/set, and scene bounds. `SceneRenderer` (src/render/SceneRenderer.ts)
 * satisfies this interface structurally through its public `domElement`, `getCameraState()`,
 * `setCameraState()` and `getSceneBounds()` methods — added there (this sprint) specifically so
 * this adapter never needs `(renderer as any).entityRoot` / `.worldgenLayer`, `.camera` or
 * `.controls` the way an earlier capture prototype on another branch did. Depending on the
 * narrow interface, not the concrete class, also means a test double can be a plain object with
 * four methods (see `humanlensCaptureAdapter.test.ts`), with zero three.js/DOM mocking beyond an
 * actual `<canvas>` element.
 *
 * Multi-view sequence per call to `capture()`:
 *   1. Read and remember the current camera state (so it can be restored exactly afterward).
 *   2. For each requested view (in practice `DEFAULT_VIEWS`: overhead, eye-level,
 *      functional-area), compute a camera position/target from the scene's current bounds, move
 *      the camera there instantly (no animated flight: a capture session should not be visible as
 *      a cinematic tour to someone watching the live viewport), wait two animation-frame ticks
 *      (the renderer runs a continuous `requestAnimationFrame` loop; two ticks is enough for the
 *      frame to reflect the new camera state — the same wait Kilo's prototype used), then draw
 *      the renderer's `domElement` onto an offscreen canvas and read it back as base64.
 *   3. Restore the camera to its pre-capture state, always (success, failure, or cancellation),
 *      so a HumanLens review is never visible to someone watching the live viewport and the
 *      user's own camera position is never silently lost.
 *   4. Honour `AbortSignal`: checked before each view; an abort partway through still restores
 *      the camera before returning `{ ok: false, reason: 'cancelled' }`.
 *
 * Image format matches the orchestrator's documented contract exactly: PNG, base64, no "data:"
 * prefix, resized to stay under the server's per-image byte ceiling (`MAX_IMAGE_BYTES` below,
 * matching `HUMANLENS_REQUEST_LIMITS.maxImageBytes` in `server/director/humanlens.ts`).
 */
import type { CaptureProvider, CaptureRequest, CaptureResult, CapturedImage } from './humanlensOrchestrator';

/** Minimal surface a renderer must expose for HumanLens capture. No private internals. */
export interface CaptureRenderer {
  readonly domElement: HTMLCanvasElement;
  getCameraState(): { readonly position: readonly [number, number, number]; readonly target: readonly [number, number, number]; readonly fov: number };
  setCameraState(state: { readonly position: readonly [number, number, number]; readonly target: readonly [number, number, number]; readonly fov: number }): void;
  getSceneBounds(): { readonly center: readonly [number, number, number]; readonly size: readonly [number, number, number] };
}

/** Output image size: smaller than the production viewport, kept well under the server's 2 MB/image ceiling at PNG quality. */
export const CAPTURE_WIDTH = 960;
export const CAPTURE_HEIGHT = 540;
/** Matches `HUMANLENS_REQUEST_LIMITS.maxImageBytes` (server/director/humanlens.ts) exactly: decoded bytes, not base64-encoded length. */
export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;

interface ViewPlan {
  readonly label: string;
  /** Offset from the scene's bounds centre, scaled by the largest bounds dimension. */
  readonly offset: readonly [number, number, number];
  readonly fov: number;
}

/** One geometric recipe per label the orchestrator's `DEFAULT_VIEWS` asks for; unknown labels fall back to the 'overhead' recipe rather than failing the whole capture. */
const VIEW_PLANS: Readonly<Record<string, ViewPlan>> = {
  overhead: { label: 'overhead', offset: [0, 1.4, 0.15], fov: 50 },
  'eye-level': { label: 'eye-level', offset: [0.9, 0.06, 0.9], fov: 60 },
  'functional-area': { label: 'functional-area', offset: [0.5, 0.3, 0.5], fov: 45 },
};

function planFor(label: string): ViewPlan {
  return VIEW_PLANS[label] ?? { label, offset: VIEW_PLANS.overhead!.offset, fov: VIEW_PLANS.overhead!.fov };
}

export interface InteriorCameraView {
  readonly x: number;
  readonly z: number;
  readonly lookX: number;
  readonly lookZ: number;
  readonly fov?: number;
}

export interface CreateCaptureAdapterOptions {
  /** Checked after each view so a non-blank check never blocks a legitimately dark/empty scene from being reported as a real (if unhelpful) capture; defaults to true. */
  readonly checkNonBlank?: boolean;
  /** Optional eye-level viewpoints inside an engine interior so capture sees inside rooms rather than exterior siding. */
  readonly interiorViews?: {
    readonly entry?: InteriorCameraView;
    readonly functional?: InteriorCameraView;
  };
}

function cameraFor(
  plan: ViewPlan,
  bounds: { readonly center: readonly [number, number, number]; readonly size: readonly [number, number, number] },
  interiorViews?: CreateCaptureAdapterOptions['interiorViews'],
): { position: readonly [number, number, number]; target: readonly [number, number, number]; fov: number } {
  const custom = plan.label === 'eye-level' ? interiorViews?.entry : plan.label === 'functional-area' ? interiorViews?.functional : undefined;
  if (custom) {
    return {
      position: [custom.x, 1.65, custom.z],
      target: [custom.lookX, 1.45, custom.lookZ],
      fov: custom.fov ?? plan.fov,
    };
  }
  const [cx, cy, cz] = bounds.center;
  const maxDim = Math.max(bounds.size[0], bounds.size[1], bounds.size[2], 1);
  const distance = Math.max(maxDim * 1.4, 8);
  const [ox, oy, oz] = plan.offset;
  const position: readonly [number, number, number] = [cx + ox * distance, Math.max(cy + oy * distance, cy + 1.6), cz + oz * distance];
  const target: readonly [number, number, number] = [cx, cy + bounds.size[1] * 0.25, cz];
  return { position, target, fov: plan.fov };
}

function waitTwoFrames(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  });
}

/** Draws the renderer's canvas to an offscreen canvas sized for the HumanLens payload budget and returns PNG base64 (no "data:" prefix). */
function readFrame(source: HTMLCanvasElement): string {
  const out = document.createElement('canvas');
  out.width = CAPTURE_WIDTH;
  out.height = CAPTURE_HEIGHT;
  const ctx = out.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('Could not create a 2D context for the capture canvas.');
  ctx.drawImage(source, 0, 0, CAPTURE_WIDTH, CAPTURE_HEIGHT);
  const dataUrl = out.toDataURL('image/png');
  const comma = dataUrl.indexOf(',');
  return comma >= 0 ? dataUrl.slice(comma + 1) : '';
}

/** True if a non-blank frame was actually drawn: at least one pixel differs from uniform black or uniform white, the two results a failed/empty render would produce. */
export function looksNonBlank(source: HTMLCanvasElement): boolean {
  const probe = document.createElement('canvas');
  probe.width = 32;
  probe.height = 32;
  const ctx = probe.getContext('2d', { alpha: false });
  if (!ctx) return true; // cannot check in this environment: do not block capture on it
  ctx.drawImage(source, 0, 0, 32, 32);
  const { data } = ctx.getImageData(0, 0, 32, 32);
  let first = -1;
  for (let i = 0; i < data.length; i += 4) {
    const v = data[i]! + data[i + 1]! + data[i + 2]!;
    if (first === -1) first = v;
    else if (Math.abs(v - first) > 2) return true;
  }
  return false;
}

/** Decoded byte length of a base64 string, without actually decoding it. */
function decodedByteLength(base64: string): number {
  const len = base64.length;
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  return Math.floor((len * 3) / 4) - padding;
}

export function createCaptureAdapter(renderer: CaptureRenderer, options: CreateCaptureAdapterOptions = {}): CaptureProvider {
  const checkNonBlank = options.checkNonBlank ?? true;
  return async (request: CaptureRequest): Promise<CaptureResult> => {
    const before = renderer.getCameraState();
    const images: CapturedImage[] = [];
    try {
      for (const view of request.views) {
        if (request.signal.aborted) return { ok: false, reason: 'cancelled' };
        const bounds = renderer.getSceneBounds();
        const plan = planFor(view.label);
        renderer.setCameraState(cameraFor(plan, bounds, options.interiorViews));
        await waitTwoFrames();
        if (request.signal.aborted) return { ok: false, reason: 'cancelled' };
        if (checkNonBlank && !looksNonBlank(renderer.domElement)) {
          return { ok: false, reason: `Capture for "${view.label}" produced a blank frame (renderer may not be ready).` };
        }
        const data = readFrame(renderer.domElement);
        if (decodedByteLength(data) > MAX_IMAGE_BYTES) {
          return { ok: false, reason: `Capture for "${view.label}" exceeded the ${MAX_IMAGE_BYTES} byte image limit.` };
        }
        images.push({ label: view.label, mimeType: 'image/png', data });
      }
      if (images.length === 0) return { ok: false, reason: 'No views were requested.' };
      return { ok: true, images };
    } catch (error) {
      return { ok: false, reason: error instanceof Error ? error.message : 'Unknown capture error.' };
    } finally {
      // Always restored, on every exit path: success, a reported failure, a thrown error, or a
      // cancellation. A HumanLens review must never be visible in the live viewport and the
      // user's own camera position must never be lost because a review ran.
      try {
        renderer.setCameraState(before);
      } catch {
        /* ignore if WebGL context was lost during capture */
      }
    }
  };
}
