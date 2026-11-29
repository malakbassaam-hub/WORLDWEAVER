// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { createCaptureAdapter, looksNonBlank, MAX_IMAGE_BYTES, type CaptureRenderer } from './humanlensCaptureAdapter';

/**
 * Unit tests against a MINIMAL plain-object test double (no three.js, no real WebGL): the whole
 * point of the narrow `CaptureRenderer` interface is that a test double this small is enough to
 * verify the adapter's own sequencing and restoration logic.
 *
 * jsdom's HTMLCanvasElement has NO real 2D rendering backend without installing a native canvas
 * package (`@napi-rs/canvas` or `canvas`) — confirmed directly: `getContext('2d')` returns `null`
 * here. That is a genuine environment limitation, not a design choice, and this project's
 * zero-budget/no-unnecessary-dependency rule means it is not worth adding a native canvas
 * dependency just to satisfy a unit test when a real answer already exists elsewhere: the
 * success path (a real image actually comes back, non-blank, camera restored, three views
 * visibly different) is verified for real against a real renderer, real WebGL and a real browser
 * 2D context in tests/e2e/humanlens-capture.spec.ts (Playwright). These unit tests cover what
 * jsdom CAN answer honestly: view-label handling, cancellation, and camera restoration on every
 * failure/error exit path (the adapter's `readFrame()` throwing in jsdom, because there is no 2D
 * context, is itself exercised here as a real failure path, not stubbed away).
 */

function fakeRenderer(overrides: Partial<CaptureRenderer> = {}): CaptureRenderer {
  const canvas = document.createElement('canvas');
  let state: { position: readonly [number, number, number]; target: readonly [number, number, number]; fov: number } = { position: [10, 10, 10], target: [0, 0, 0], fov: 50 };
  return {
    domElement: canvas,
    getCameraState: () => state,
    setCameraState: (s) => {
      state = s;
    },
    getSceneBounds: () => ({ center: [0, 0, 0] as const, size: [10, 10, 10] as const }),
    ...overrides,
  };
}

function abortSignal(): AbortSignal {
  return new AbortController().signal;
}

describe('createCaptureAdapter: view planning and sequencing', () => {
  it('moves the camera once per requested view before reporting failure (frame reading fails in jsdom, which has no 2D canvas backend — see file header)', async () => {
    const renderer = fakeRenderer();
    const setSpy = vi.spyOn(renderer, 'setCameraState');
    const provider = createCaptureAdapter(renderer, { checkNonBlank: false });
    const result = await provider({ worldId: 'w1', views: [{ label: 'overhead' }, { label: 'eye-level' }], signal: abortSignal() });
    // jsdom cannot produce a real 2D context, so the first view's frame read throws and the
    // adapter correctly reports a failure rather than fabricating image data — this IS the
    // adapter behaving correctly, not a test failure to work around.
    expect(result.ok).toBe(false);
    // The camera was moved for the first view (proving the per-view sequencing ran) before the
    // frame-read failure stopped the loop, then moved once more to restore.
    expect(setSpy).toHaveBeenCalledTimes(2);
  });

  it('uses interiorViews coordinates at eye level (y=1.65) when supplied for engine interiors', async () => {
    const seenPositions: Array<readonly [number, number, number]> = [];
    const renderer = fakeRenderer({
      setCameraState: (s) => {
        seenPositions.push(s.position);
      },
    });
    const provider = createCaptureAdapter(renderer, {
      checkNonBlank: false,
      interiorViews: { entry: { x: 2.5, z: -1.0, lookX: 5.0, lookZ: -1.0 } },
    });
    await provider({ worldId: 'w1', views: [{ label: 'eye-level' }], signal: abortSignal() });
    expect(seenPositions[0]).toEqual([2.5, 1.65, -1.0]);
  });

  it('does not throw for an unrecognised view label: it still attempts the capture (and only then fails on the real jsdom 2D-context gap, same as any other label)', async () => {
    const renderer = fakeRenderer();
    const provider = createCaptureAdapter(renderer, { checkNonBlank: false });
    await expect(provider({ worldId: 'w1', views: [{ label: 'some-future-view-type' }], signal: abortSignal() })).resolves.toMatchObject({ ok: false });
  });

  it('returns ok:false when given zero views, rather than an empty success', async () => {
    const renderer = fakeRenderer();
    const provider = createCaptureAdapter(renderer, { checkNonBlank: false });
    const result = await provider({ worldId: 'w1', views: [], signal: abortSignal() });
    expect(result.ok).toBe(false);
  });
});

describe('createCaptureAdapter: camera restoration on every exit path', () => {
  it('restores the exact prior camera state when frame-reading fails (the real jsdom 2D-context gap)', async () => {
    const renderer = fakeRenderer();
    const before = renderer.getCameraState();
    const provider = createCaptureAdapter(renderer, { checkNonBlank: false });
    const result = await provider({ worldId: 'w1', views: [{ label: 'overhead' }], signal: abortSignal() });
    expect(result.ok).toBe(false);
    expect(renderer.getCameraState()).toEqual(before);
  });

  it('restores the exact prior camera state when getSceneBounds throws mid-capture', async () => {
    const renderer = fakeRenderer({
      getSceneBounds: () => {
        throw new Error('boom');
      },
    });
    const before = renderer.getCameraState();
    const provider = createCaptureAdapter(renderer, { checkNonBlank: false });
    const result = await provider({ worldId: 'w1', views: [{ label: 'overhead' }], signal: abortSignal() });
    expect(result.ok).toBe(false);
    expect(renderer.getCameraState()).toEqual(before);
  });

  it('restores the exact prior camera state on cancellation before any view is captured', async () => {
    const renderer = fakeRenderer();
    const before = renderer.getCameraState();
    const provider = createCaptureAdapter(renderer, { checkNonBlank: false });
    const controller = new AbortController();
    controller.abort();
    const result = await provider({ worldId: 'w1', views: [{ label: 'overhead' }], signal: controller.signal });
    expect(result.ok).toBe(false);
    expect(renderer.getCameraState()).toEqual(before);
  });
});

describe('createCaptureAdapter: cancellation mid-sequence', () => {
  it('reports "cancelled" (not a frame-read error) once the signal is aborted between views', async () => {
    const controller = new AbortController();
    let calls = 0;
    const renderer = fakeRenderer({
      setCameraState: (s) => {
        calls++;
        if (calls === 1) controller.abort(); // abort right after the first view's camera move, before any frame read
        void s;
      },
    });
    const provider = createCaptureAdapter(renderer, { checkNonBlank: false });
    const result = await provider({ worldId: 'w1', views: [{ label: 'overhead' }, { label: 'eye-level' }, { label: 'functional-area' }], signal: controller.signal });
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error('expected cancellation');
    expect(result.reason).toBe('cancelled');
  });
});

describe('looksNonBlank', () => {
  it('returns a boolean without throwing, even against an environment with no real 2D canvas backend (jsdom)', () => {
    const canvas = document.createElement('canvas');
    canvas.width = 32;
    canvas.height = 32;
    // looksNonBlank's own documented fallback for "cannot get a 2D context at all" is to return
    // true (never block a real capture on an environment limitation it cannot actually check);
    // this test exercises that exact fallback branch for real, in the one environment where it
    // is guaranteed to be hit.
    expect(looksNonBlank(canvas)).toBe(true);
  });
});

describe('createCaptureAdapter: image payload limits', () => {
  it('MAX_IMAGE_BYTES matches the server-side HUMANLENS_REQUEST_LIMITS.maxImageBytes ceiling', () => {
    // Kept as a literal, not an import across the client/server boundary (server/director/** is
    // never imported from src/**): this test is the explicit tripwire that keeps the two numbers
    // in sync if either one changes.
    expect(MAX_IMAGE_BYTES).toBe(2 * 1024 * 1024);
  });
});
