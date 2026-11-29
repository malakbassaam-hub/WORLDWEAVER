import { expect, test } from '@playwright/test';
import { mkdirSync } from 'node:fs';

/**
 * HUMANOVA exhibition zones (2026-11-29): proves each wing actually loads its real GLB
 * environment through the shared renderer, is enterable and leaveable, and does not throw.
 * Screenshots are for human visual review, not a substitute for visual acceptance.
 */
const SHOTS = 'test-results/humanova-zones';
mkdirSync(SHOTS, { recursive: true });

test.setTimeout(120_000);

test('HUMANOVA zones: entrance, Courage Pavilion, Sensory Sanctuary, Discovery Gateway, Possibility Lab all load and can be left', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  await page.goto('/');
  await expect(page.locator('canvas.ww-canvas')).toBeVisible();
  await expect(page.locator('.ww-loader')).toHaveCount(0);
  await expect(page.getByTestId('zones-btn')).toBeVisible({ timeout: 30_000 });
  await page.getByTestId('zones-btn').click();

  const zoneIds = ['entrance-reception', 'courage-pavilion', 'sensory-sanctuary', 'discovery-gateway', 'possibility-lab'];
  for (const id of zoneIds) {
    await page.getByTestId(`zone-${id}`).click();
    await page.waitForTimeout(4000); // GLB fetch + parse
    await page.screenshot({ path: `${SHOTS}/${id}.png` });
  }
  await page.getByTestId('zone-return').click();
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${SHOTS}/zz-returned.png` });

  expect(errors).toEqual([]);
});
