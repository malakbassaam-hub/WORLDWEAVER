import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';

/**
 * User-side generation through the real command bar and the shared engine. The test server is RECORDED
 * (no Gemini), so these worlds come from the labelled OFFLINE keyword plan: they prove the engine path and the
 * walkthrough, not live AI. Live evidence is tests/live and the owner's run (docs/LIVE_ACCEPTANCE.md).
 */
const SHOTS = 'test-results/engine-generation';
mkdirSync(SHOTS, { recursive: true });

const PROMPTS = {
  home: 'An accessible home for a wheelchair user with an open kitchen, wide corridors, a bedroom and an accessible bathroom.',
  clinic: 'A welcoming pediatric clinic interior with reception, waiting area, examination rooms and a play area.',
} as const;

type Hook = { walk: () => void; step: (f: number, r?: number) => void; turn: (a: number) => void };
const w = (page: Page) => ({
  walk: () => page.evaluate(() => (window as unknown as { __ww: Hook }).__ww.walk()),
  step: (f: number, r = 0) => page.evaluate(([a, b]) => (window as unknown as { __ww: Hook }).__ww.step(a as number, b as number), [f, r]),
  turn: (a: number) => page.evaluate((x) => (window as unknown as { __ww: Hook }).__ww.turn(x), a),
});

test.setTimeout(900_000);

for (const [name, prompt] of Object.entries(PROMPTS)) {
  test(`engine generation from one sentence: ${name}`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('/');
    await expect(page.locator('canvas.ww-canvas')).toBeVisible();
    await expect(page.locator('.ww-loader')).toHaveCount(0);
    await page.locator('#ww-cmd-input').fill(prompt);
    await page.getByTestId('cmd-go').click();
    await expect(page.locator('.ww-viewport')).toHaveAttribute('data-worldgen-layer', /^wg-composition-first-/, { timeout: 120_000 });
    await expect(page.locator('html')).toHaveAttribute('data-ww-models', /^pending:0 /, { timeout: 120_000 });
    await expect(page.getByTestId('cmd-status')).toContainText(/Offline plan|not AI/);
    await page.waitForTimeout(7000);
    await page.screenshot({ path: `${SHOTS}/${name}-00-overview.png` });
    const k = w(page);
    await k.walk();
    await page.waitForTimeout(3000);
    await page.screenshot({ path: `${SHOTS}/${name}-01-entry.png` });
    await k.step(3.5);
    await page.waitForTimeout(2500);
    await page.screenshot({ path: `${SHOTS}/${name}-02-inside.png` });
    await k.turn(1.3);
    await page.waitForTimeout(2500);
    await page.screenshot({ path: `${SHOTS}/${name}-03-turned.png` });
    expect(errors).toEqual([]);
  });
}
