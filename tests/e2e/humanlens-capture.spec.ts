import { expect, test, type Page } from '@playwright/test';

/**
 * Real HumanLens capture (Objective 2 of the 2026-11-27 integration sprint): verifies the actual
 * `createCaptureAdapter()` function (src/director/humanlensCaptureAdapter.ts) against a real
 * renderer, a real WebGL canvas and a real browser 2D canvas context — none of which exist in the
 * unit-test (jsdom) environment, which is why this is a browser test rather than a unit test for
 * the parts that need real pixels. The adapter logic itself (view planning, byte-limit checks,
 * restore-on-every-exit-path) is unit-tested in humanlensCaptureAdapter.test.ts with a plain
 * object test double; this file is the real-renderer complement, not a duplicate.
 *
 * SwiftShader (software WebGL) proves CORRECTNESS of the capture pipeline end to end: real images
 * come back, they are not blank, the camera returns to where it was. It does not prove what the
 * images look like to a human, and this file makes no claim about HumanLens's actual review
 * quality — that remains BLOCKED on a live GEMINI_API_KEY (docs/HUMANLENS_LIVE_SESSION_PREP.md).
 */

async function open(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  await page.goto('/');
  await expect(page.locator('canvas.ww-canvas')).toBeVisible();
  await expect(page.locator('.ww-loader')).toHaveCount(0);
  await page.waitForTimeout(4000); // let the intro camera flight and first real frames settle
  return errors;
}

type CaptureResult =
  | { readonly ok: true; readonly images: readonly { readonly label: string; readonly mimeType: string; readonly data: string }[] }
  | { readonly ok: false; readonly reason: string };
type CameraState = { readonly position: readonly [number, number, number]; readonly target: readonly [number, number, number]; readonly fov: number };
type Hook = {
  capture: (views: readonly { label: string }[]) => Promise<CaptureResult>;
  captureCancelled: (views: readonly { label: string }[]) => Promise<CaptureResult>;
  cameraState: () => CameraState | undefined;
};
const getCameraState = (page: Page) => page.evaluate(() => (window as unknown as { __ww: Hook }).__ww.cameraState());
const runCapture = (page: Page, views: readonly { label: string }[]) =>
  page.evaluate((v) => (window as unknown as { __ww: Hook }).__ww.capture(v), views) as Promise<CaptureResult>;
const runCaptureCancelled = (page: Page, views: readonly { label: string }[]) =>
  page.evaluate((v) => (window as unknown as { __ww: Hook }).__ww.captureCancelled(v), views) as Promise<CaptureResult>;

test('captures three real, non-blank views and leaves no visible trace afterward', async ({ page }) => {
  const errors = await open(page);
  const before = await getCameraState(page);
  const result = await runCapture(page, [{ label: 'overhead' }, { label: 'eye-level' }, { label: 'functional-area' }]);

  expect(result.ok).toBe(true);
  if (!result.ok) throw new Error(result.reason);
  expect(result.images).toHaveLength(3);
  expect(result.images.map((i) => i.label)).toEqual(['overhead', 'eye-level', 'functional-area']);

  for (const image of result.images) {
    expect(image.mimeType).toBe('image/png');
    expect(image.data.length).toBeGreaterThan(0);
    // Real pixel check, not a length check alone: decode the returned base64 PNG in the page and
    // confirm it is not a single uniform colour (the thing a failed/empty render would produce).
    const nonBlank = await page.evaluate(async (b64) => {
      const img = new Image();
      const loaded = new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('image failed to decode'));
      });
      img.src = `data:image/png;base64,${b64}`;
      await loaded;
      const c = document.createElement('canvas');
      c.width = 32;
      c.height = 32;
      const ctx = c.getContext('2d')!;
      ctx.drawImage(img, 0, 0, 32, 32);
      const { data } = ctx.getImageData(0, 0, 32, 32);
      let first = -1;
      for (let i = 0; i < data.length; i += 4) {
        const v = data[i]! + data[i + 1]! + data[i + 2]!;
        if (first === -1) first = v;
        else if (Math.abs(v - first) > 2) return true;
      }
      return false;
    }, image.data);
    expect(nonBlank, `${image.label} image decoded but every sampled pixel was the same colour`).toBe(true);
  }

  // Camera restoration: the live view must be back exactly where it was before capture ran, so a
  // HumanLens review is never visible to someone watching the viewport.
  const after = await getCameraState(page);
  expect(after).toEqual(before);

  expect(errors).toEqual([]);
});

test('three captured views use visibly different camera framing (not three copies of the same shot)', async ({ page }) => {
  await open(page);
  const result = await runCapture(page, [{ label: 'overhead' }, { label: 'eye-level' }, { label: 'functional-area' }]);
  expect(result.ok).toBe(true);
  if (!result.ok) throw new Error(result.reason);
  const [a, b, c] = result.images;
  // A cheap but real distinctness check: the three base64 payloads must not be byte-identical.
  // Three genuinely different camera angles over a non-trivial scene essentially never encode to
  // the exact same PNG bytes; three copies of the same frame (a capture bug) would.
  expect(a!.data).not.toBe(b!.data);
  expect(b!.data).not.toBe(c!.data);
  expect(a!.data).not.toBe(c!.data);
});

test('cancellation stops the capture and still restores the camera', async ({ page }) => {
  await open(page);
  const before = await getCameraState(page);
  // __ww.captureCancelled runs the SAME createCaptureAdapter()-built provider against the SAME
  // live renderer as the real capture path, with an AbortController that is already aborted
  // before the call starts (src/main.ts) — proving the real cancellation branch, not a mock of it.
  const result = await runCaptureCancelled(page, [{ label: 'overhead' }]);

  expect(result.ok).toBe(false);
  if (result.ok) throw new Error('expected cancellation to report ok:false');
  expect(result.reason).toBe('cancelled');

  const after = await getCameraState(page);
  expect(after).toEqual(before);
});
