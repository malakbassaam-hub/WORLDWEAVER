import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';

/**
 * HUMANOVA exhibits built by the shared engine, opened through the real gallery. Screenshots for human review
 * go to test-results/humanova/. This is a visual-review harness plus structural checks; passing it is not
 * visual acceptance (that is the owner's call).
 */
const SHOTS = 'test-results/humanova';
mkdirSync(SHOTS, { recursive: true });

/** Spec coordinates (house-local metres) -> world coordinates (the engine centres the plan on the origin). */
const CX = 6;
const CZ = 5.2;

type Hook = { walk: () => void; place: (x: number, z: number, lx: number, lz: number) => void; context: () => { name: string }[] };
const hook = (page: Page) => ({
  walk: () => page.evaluate(() => (window as unknown as { __ww: Hook }).__ww.walk()),
  place: (x: number, z: number, lx: number, lz: number) => page.evaluate(([a, b, c, d]) => (window as unknown as { __ww: Hook }).__ww.place(a as number, b as number, c as number, d as number), [x - CX, z - CZ, lx - CX, lz - CZ]),
});

async function enter(page: Page, id: string) {
  await page.goto('/');
  await expect(page.locator('canvas.ww-canvas')).toBeVisible();
  await expect(page.locator('.ww-loader')).toHaveCount(0);
  await page.getByTestId('gallery-btn').click();
  await page.locator(`[data-world="${id}"] button`).click();
  await expect(page.locator('.ww-viewport')).toHaveAttribute('data-worldgen-layer', /^wg-composition-first-/, { timeout: 120_000 });
  await expect(page.locator('html')).toHaveAttribute('data-ww-models', /^pending:0 /, { timeout: 120_000 });
  await page.waitForTimeout(3000);
}

test.setTimeout(900_000);

test('HUMANOVA Adaptive Living: opens from the gallery and can be photographed from several places', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  await enter(page, 'adaptive-living');
  await page.waitForTimeout(6000);
  await page.screenshot({ path: `${SHOTS}/living-00-overview.png` });
  await expect(page.locator('html')).toHaveAttribute('data-ww-models', /failed:0/);

  const h = hook(page);
  await h.walk();
  await page.waitForTimeout(2500);
  const views: [string, [number, number, number, number]][] = [
    ['01-entry', [1.0, 5.9, 3.2, 3.0]],
    ['02-living-sofa', [1.2, 4.4, 4.4, 2.0]],
    ['03-living-kitchen', [2.2, 1.0, 9.0, 3.0]],
    ['04-kitchen-run', [7.4, 4.3, 10.5, 0.4]],
    ['05-kitchen-table', [11.2, 1.0, 7.5, 3.2]],
    ['06-hall', [0.9, 5.9, 11.0, 5.9]],
    ['07-bedroom', [1.0, 7.6, 3.0, 9.8]],
    ['08-bathroom', [6.3, 7.4, 5.2, 9.6]],
    ['09-bathroom-basin', [5.8, 9.4, 7.4, 6.9]],
    ['10-guest', [9.0, 7.5, 11.0, 9.8]],
    ['11-outside-front', [-6.0, 5.9, 0.0, 5.9]],
  ];
  for (const [name, v] of views) {
    await h.place(...v);
    await page.waitForTimeout(2500);
    await page.screenshot({ path: `${SHOTS}/living-${name}.png` });
  }
  expect(errors.filter((e) => !/favicon/.test(e))).toEqual([]);
});
