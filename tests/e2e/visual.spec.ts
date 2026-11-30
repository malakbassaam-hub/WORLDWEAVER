import { mkdirSync } from 'node:fs';
import { test, type Page } from '@playwright/test';

/**
 * Visual verification (rescue): generate representative worlds with the REAL
 * pipeline in recorded/offline mode and capture genuine browser screenshots.
 * Label: deterministic/recorded (NOT live AI). Screenshots -> test-results/visual/.
 */
const OUT = 'test-results/visual';
mkdirSync(OUT, { recursive: true });

const CASES: Array<[string, string]> = [
  ['castle', 'a magical medieval castle with five towers on a green hill'],
  ['island', 'a tropical mountainous island surrounded by the sea with a waterfall and a forest'],
  ['forest', 'a misty pine forest with a lake and a waterfall'],
  ['home', 'a realistic modern family home with a garden and a park'],
];

test.setTimeout(600_000);

async function create(page: Page, prompt: string): Promise<void> {
  await page.goto('/');
  await page.locator('canvas.ww-canvas').waitFor({ state: 'visible', timeout: 120_000 });
  await page.locator('.ww-loader').waitFor({ state: 'detached', timeout: 120_000 });
  await page.locator('#ww-cmd-input').fill(prompt);
  await page.locator('[data-testid="cmd-go"]').click();
  await page.locator('.ww-viewport[data-worldgen-layer^="wg-composition-first-"]').waitFor({ timeout: 180_000 });
  await page.waitForTimeout(1500); // let the first frames render
}

for (const [name, prompt] of CASES) {
  test(`visual: ${name}`, async ({ page }) => {
    await create(page, prompt);
    await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: false });
  });
}