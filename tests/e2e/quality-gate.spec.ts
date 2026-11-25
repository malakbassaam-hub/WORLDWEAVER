import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';

/**
 * Quality gate through the real, simplified studio: ONE sentence box, one button.
 * The test server is RECORDED (no Gemini), so creation uses the labelled offline
 * keyword plan; that is how the renderer is developed cheaply. It is NOT live-AI
 * evidence. Screenshots go to test-results/quality-gate/ for human review.
 */
const SHOTS = 'test-results/quality-gate';
mkdirSync(SHOTS, { recursive: true });

const PROMPT_A = 'A realistic modern residential neighborhood with two-story houses, paved roads, gardens, sidewalks, trees and a community park.';
const PROMPT_B = 'An elegant realistic furnished interior with a living room, accessible kitchen, windows, ceiling, natural lighting and walkable spaces.';

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  return errors;
}

async function open(page: Page) {
  await page.goto('/');
  await expect(page.locator('canvas.ww-canvas')).toBeVisible();
  await expect(page.locator('.ww-loader')).toHaveCount(0);
  await expect(page.getByTestId('cmd-bar')).toBeVisible();
}

async function create(page: Page, prompt: string) {
  await page.locator('#ww-cmd-input').fill(prompt);
  await expect(page.getByTestId('cmd-go')).toHaveText('Create');
  await page.getByTestId('cmd-go').click();
  await expect(page.locator('.ww-viewport')).toHaveAttribute('data-worldgen-layer', /^wg-composition-first-/, { timeout: 120_000 });
  await expect(page.getByTestId('cmd-bar')).toBeVisible();
  await settle(page);
}

async function settle(page: Page) {
  await expect(page.locator('html')).toHaveAttribute('data-ww-models', /^pending:0 /, { timeout: 120_000 });
  await page.waitForTimeout(2500);
}

const walk = (page: Page) => page.evaluate(() => (window as unknown as { __ww: { walk: () => void } }).__ww.walk());
const step = (page: Page, f: number, r = 0) => page.evaluate(([a, b]) => (window as unknown as { __ww: { step: (f: number, r: number) => void } }).__ww.step(a as number, b as number), [f, r]);
const turn = (page: Page, a: number) => page.evaluate((x) => (window as unknown as { __ww: { turn: (a: number) => void } }).__ww.turn(x), a);

test.setTimeout(900_000);

test.describe('quality gate (recorded server, offline plan)', () => {
  test('layout is clean: one sentence box and one button, no horizontal scroll, bar inside the viewport', async ({ page }) => {
    const errors = watchErrors(page);
    await open(page);
    await expect(page.getByTestId('cmd-go')).toBeDisabled();
    // the technical generator lives in the closed side dock, not in the normal flow
    await expect(page.locator('.ww-panel-area.is-open')).toHaveCount(0);
    const box = await page.getByTestId('cmd-bar').boundingBox();
    const vp = page.viewportSize()!;
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(vp.width);
    expect(box!.y + box!.height).toBeLessThanOrEqual(vp.height);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    expect(overflow).toBe(false);
    await page.screenshot({ path: `${SHOTS}/00-studio-default.png` });
    expect(errors.filter((e) => !/favicon/.test(e))).toEqual([]);
  });

  test('A neighborhood: create from one sentence, overview + eye level, save and restore', async ({ page }) => {
    const errors = watchErrors(page);
    await open(page);
    await create(page, PROMPT_A);
    // honesty: nothing here is a Gemini result
    await expect(page.getByTestId('cmd-status')).toContainText('not AI');
    await expect(page.locator('html')).toHaveAttribute('data-ww-models', /failed:0$/);
    await page.screenshot({ path: `${SHOTS}/A-overview.png` });
    // eye level
    await walk(page);
    await page.waitForTimeout(7000);
    await page.screenshot({ path: `${SHOTS}/A-eye-1-street.png` });
    await step(page, 14);
    await turn(page, -Math.PI / 2);
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `${SHOTS}/A-eye-2-houses.png` });
    await page.keyboard.press('Escape');
    // save / restore
    const id = await page.locator('.ww-viewport').getAttribute('data-worldgen-layer');
    await page.getByRole('button', { name: 'Save world' }).click();
    await page.waitForTimeout(500);
    page.on('dialog', (d) => void d.accept());
    await page.goto('/', { waitUntil: 'commit' });
    await expect(page.locator('canvas.ww-canvas')).toBeVisible();
    await expect(page.locator('.ww-loader')).toHaveCount(0);
    await page.getByRole('button', { name: 'Restore world' }).click();
    await expect(page.locator('.ww-viewport')).toHaveAttribute('data-worldgen-layer', id!, { timeout: 60_000 });
    await page.waitForTimeout(4000);
    await page.screenshot({ path: `${SHOTS}/A-restored.png` });
    expect(errors.filter((e) => !/favicon/.test(e))).toEqual([]);
  });

  test('B interior: create, overview + eye level', async ({ page }) => {
    const errors = watchErrors(page);
    await open(page);
    await create(page, PROMPT_B);
    await expect(page.getByTestId('cmd-status')).toContainText('not AI');
    await page.screenshot({ path: `${SHOTS}/B-overview.png` });
    await walk(page);
    await page.waitForTimeout(7000);
    await page.screenshot({ path: `${SHOTS}/B-eye-1-living.png` });
    await turn(page, Math.PI / 2);
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${SHOTS}/B-eye-2-turn.png` });
    expect(errors.filter((e) => !/favicon/.test(e))).toEqual([]);
  });
});
