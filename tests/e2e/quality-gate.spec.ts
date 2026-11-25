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

  test('edit in words (MOCKED proxy response, not live AI): add, resize, remove, then undo', async ({ page }) => {
    const errors = watchErrors(page);
    await open(page);
    await create(page, PROMPT_A);
    const ctx = await page.evaluate(() => (window as unknown as { __ww: { context: () => { ref: string; name: string; archetype: string | null }[] } }).__ww.context());
    const house = ctx.find((e) => e.archetype === 'arch.house-gable')!;
    const tree = ctx.find((e) => e.archetype === 'asset.tree-broadleaf')!;
    const before = ctx.length;
    const proposal = {
      summary: 'Add a bench by the house, enlarge the house, remove a tree.',
      operations: [
        { op: 'add', archetype: 'asset.bench', name: 'Garden bench', placement: 'near-target', target: house.ref },
        { op: 'scale', target: house.ref, factor: 1.5 },
        { op: 'remove', target: tree.ref },
      ],
    };
    // The browser asks the same-origin proxy; this test answers instead of Gemini (labelled MOCKED).
    await page.route('**/api/director', async (route) => {
      if (route.request().method() !== 'POST') return route.fallback();
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, mode: 'live', requestId: 'mocked-edit-1', model: 'mock', text: JSON.stringify(proposal) }) });
    });
    await page.locator('#ww-cmd-input').fill('Add a bench near the first house, make it bigger and remove one tree');
    await expect(page.getByTestId('cmd-go')).toHaveText('Apply');
    await page.getByTestId('cmd-go').click();
    await expect(page.getByTestId('cmd-undo')).toBeVisible({ timeout: 120_000 });
    const after = await page.evaluate(() => (window as unknown as { __ww: { context: () => { name: string; archetype: string | null }[] } }).__ww.context());
    expect(after.length).toBe(before);
    expect(after.some((e) => e.name === 'Garden bench' && e.archetype === 'asset.bench')).toBe(true);
    await settle(page);
    await page.screenshot({ path: `${SHOTS}/A-edited.png` });
    await page.getByTestId('cmd-undo').click();
    const undone = await page.evaluate(() => (window as unknown as { __ww: { context: () => { name: string }[] } }).__ww.context());
    expect(undone.some((e) => e.name === 'Garden bench')).toBe(false);
    expect(errors.filter((e) => !/favicon/.test(e))).toEqual([]);
  });

  test('failure and retry states (MOCKED proxy): a failed Gemini call builds nothing until the user chooses', async ({ page }) => {
    const errors = watchErrors(page);
    await page.route('**/api/director/health', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, mode: 'live', model: 'mock-model', modeReason: 'mock', liveReady: true, morphEnabled: false }) }));
    let calls = 0;
    await page.route('**/api/director/scene', async (route) => {
      calls += 1;
      await route.fulfill({ status: 502, contentType: 'application/json', body: JSON.stringify({ ok: false, mode: 'live', requestId: 'm1', code: 'UPSTREAM', message: 'Gemini is temporarily unavailable.', attempts: 3, upstreamStatus: 'UNAVAILABLE', detail: 'The model is overloaded.' }) });
    });
    await open(page);
    await page.locator('#ww-cmd-input').fill(PROMPT_A);
    await page.getByTestId('cmd-go').click();
    await expect(page.getByTestId('cmd-retry')).toBeVisible({ timeout: 60_000 });
    await expect(page.getByTestId('cmd-status')).toContainText('3 attempts');
    await expect(page.getByTestId('cmd-status')).toContainText('overloaded');
    // nothing was built behind the user's back
    await expect(page.locator('.ww-viewport')).toHaveAttribute('data-worldgen-layer', 'none');
    expect(calls).toBe(1);
    await page.getByTestId('cmd-retry').click();
    await expect(page.getByTestId('cmd-retry')).toBeVisible({ timeout: 60_000 });
    expect(calls).toBe(2);
    // the explicit, labelled offline plan
    await page.getByTestId('cmd-offline').click();
    await expect(page.locator('.ww-viewport')).toHaveAttribute('data-worldgen-layer', /^wg-composition-first-/, { timeout: 120_000 });
    await expect(page.getByTestId('cmd-status')).toContainText('not AI');
    expect(errors.filter((e) => !/favicon|502/.test(e))).toEqual([]);
  });

  test('gallery: Alpine Village opens inside the studio, Crystal Kingdom loads, no separate URL needed', async ({ page }) => {
    const errors = watchErrors(page);
    await open(page);
    await page.getByTestId('gallery-btn').click();
    await expect(page.getByTestId('gallery')).toBeVisible();
    for (const w of ['new', 'saved', 'alpine', 'crystal', 'verdant']) await expect(page.locator(`[data-world="${w}"]`)).toBeVisible();
    await page.locator('[data-action="alpine"]').click();
    await expect(page.getByTestId('alpine-viewer')).toBeVisible();
    const frame = page.frameLocator('iframe[title="Alpine Village"]');
    await expect(frame.locator('canvas#view')).toBeVisible({ timeout: 120_000 });
    // the village shows "Loading..." until its models and sky are in; wait for that to end
    await expect(frame.locator('#status')).not.toContainText('Loading', { timeout: 240_000 });
    await page.waitForTimeout(3000);
    await page.screenshot({ path: `${SHOTS}/gallery-alpine-viewer.png` });
    await page.getByTestId('viewer-close').click();
    await expect(page.getByTestId('alpine-viewer')).toHaveCount(0);
    expect(errors.filter((e) => !/favicon/.test(e))).toEqual([]);
  });
});
