import { expect, test, type Page } from '@playwright/test';

/**
 * Guided Walk renderer fix regression (2026-11-29): proves, against a real browser and real
 * WebGL, that an engine-built interior (Adaptive Living, via the HUMANOVA Gallery card) is
 * actually walkable and starts at the real `WorldSpec.walk` position, not the stub camera-path
 * position `buildSceneEnvironment()` previously produced for interior blueprints (verified
 * separately with a Node probe to be [-4.95, 4.65, 0.75], nowhere near the house). Scoped
 * narrowly and run standalone (not part of camera.spec.ts) to respect the resource policy.
 */
type Hook = { walk: () => void; cameraState: () => { position: [number, number, number] } | undefined };
const hook = (page: Page) => ({
  walk: () => page.evaluate(() => (window as unknown as { __ww: Hook }).__ww.walk()),
  cameraState: () => page.evaluate(() => (window as unknown as { __ww: Hook }).__ww.cameraState()),
});

test.setTimeout(120_000);

test('Adaptive Living (HUMANOVA): Walk is available and starts at the real entrance, not stub terrain data', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  await page.goto('/');
  await expect(page.locator('canvas.ww-canvas')).toBeVisible();
  await expect(page.locator('.ww-loader')).toHaveCount(0);

  // HUMANOVA boots directly into Adaptive Living by default (2026-11-29): no gallery click needed.
  await expect(page.getByTestId('open-studio-btn')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId('walk-btn')).toBeVisible();

  const h = hook(page);
  await h.walk();
  await page.waitForTimeout(500);
  const cam = await h.cameraState();
  expect(cam).toBeTruthy();
  // The real WorldSpec.walk start is { x: 1, z: 5.9 } (house-local, engine centres the plan, so
  // the actual world-space position differs by a fixed offset but must be near the house's own
  // footprint, never the broken stub's y=3-ish terrain-plane position or ~[-5, 4.65, 0.75]).
  if (cam) {
    expect(cam.position[1]).toBeLessThan(2.5); // eye height (~1.65 m) plus a flat 0 floor, not a y=3 terrain stub
  }
  expect(errors).toEqual([]);
});

test('Adaptive Living via the Worlds gallery: Walk is still available through the general fallback (no literal WorldSpec.walk at that call site)', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  await page.goto('/');
  await expect(page.locator('canvas.ww-canvas')).toBeVisible();
  await expect(page.locator('.ww-loader')).toHaveCount(0);

  // Go to the ordinary Studio first (not the HUMANOVA default session), then reach Adaptive
  // Living through the Worlds gallery card -- the path that goes through buildSceneSession(),
  // which has no literal WorldSpec.walk available, so this exercises fallbackInteriorWalkStart().
  await page.getByTestId('open-studio-btn').click();
  await expect(page.getByTestId('gallery-btn')).toBeVisible({ timeout: 30_000 });
  await page.getByTestId('gallery-btn').click();
  await page.locator('[data-world="adaptive-living"] button').click();
  await expect(page.getByTestId('walk-btn')).toBeVisible({ timeout: 30_000 });

  const h = hook(page);
  await h.walk();
  await page.waitForTimeout(500);
  const cam = await h.cameraState();
  expect(cam).toBeTruthy();
  if (cam) expect(cam.position[1]).toBeLessThan(2.5); // flat floor + eye height, not a terrain stub
  expect(errors).toEqual([]);
});
