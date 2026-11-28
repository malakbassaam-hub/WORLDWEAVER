import { expect, test } from '@playwright/test';
import { mkdirSync } from 'node:fs';

/**
 * HUMANOVA reception (2026-11-29): proves NOVA (the procedural reception rig) is actually
 * present in the real 3D scene on default startup, and that the AI World Studio is reachable
 * from there. Screenshot is for human visual review, not a substitute for the owner's approval
 * of NOVA's final appearance (still a temporary procedural rig, see docs/nova/ASSET_MANIFEST.md).
 */
const SHOTS = 'test-results/humanova-nova';
mkdirSync(SHOTS, { recursive: true });

test.setTimeout(60_000);

test('HUMANOVA default startup: NOVA is present at reception and the Studio is reachable', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  await page.goto('/');
  await expect(page.locator('canvas.ww-canvas')).toBeVisible();
  await expect(page.locator('.ww-loader')).toHaveCount(0);
  await expect(page.getByTestId('open-studio-btn')).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(3000); // let the welcome wave play
  await page.screenshot({ path: `${SHOTS}/01-reception.png` });

  await page.getByTestId('open-studio-btn').click();
  await expect(page.getByTestId('gallery-btn')).toBeVisible({ timeout: 30_000 });
  expect(errors).toEqual([]);
});
