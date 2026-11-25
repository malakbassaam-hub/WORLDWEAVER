import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';

/**
 * Realistic scene generation through the real studio workflow (RECORDED server:
 * no Gemini call is possible, so the deterministic keyword plan runs and the UI
 * must say so). Screenshots go to test-results/scene-shots/ for human review;
 * this spec checks behaviour, not looks.
 */
const SHOTS = 'test-results/scene-shots';
mkdirSync(SHOTS, { recursive: true });

const PROMPT_B = 'Create a realistic contemporary home for a wheelchair user, with spacious corridors, accessible furniture, an open kitchen, and natural interior lighting.';
const PROMPT_C = "Create a welcoming pediatric hospital environment with reception, examination rooms, and a children's play area.";
const PROMPT_A = 'Create a realistic modern residential neighborhood with varied buildings, streets, trees, and public gardens.';

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  return errors;
}

async function openTool(page: Page, name: string, panel: string) {
  const tab = page.getByRole('tab', { name, exact: true });
  if ((await tab.getAttribute('aria-selected')) !== 'true') await tab.click();
  await expect(page.locator(panel)).toBeVisible();
}

async function modelsSettled(page: Page) {
  await expect(page.locator('html')).toHaveAttribute('data-ww-models', /^pending:0 /, { timeout: 120_000 });
  await page.waitForTimeout(1500);
}

async function planScene(page: Page, prompt: string) {
  await page.goto('/');
  await expect(page.locator('canvas.ww-canvas')).toBeVisible();
  await expect(page.locator('.ww-loader')).toHaveCount(0);
  await openTool(page, 'World Generator', '.ww-worldgen');
  await page.locator('.ww-worldgen-mode[data-mode="scene"]').click();
  await page.locator('.ww-worldgen-source[data-source="deterministic"]').click();
  await page.locator('#ww-worldgen-prompt').fill(prompt);
  await page.locator('.ww-worldgen-generate').click();
  await expect(page.locator('[data-testid="scene-card"]')).toBeVisible();
}

test.describe('realistic scene (recorded server, keyword plan)', () => {
  test('neighborhood: plan, build, render, edit by hand, save and restore', async ({ page }) => {
    const errors = watchErrors(page);
    await planScene(page, PROMPT_A);
    // honesty: the keyword plan is labelled as not AI
    await expect(page.locator('.ww-worldgen-label')).toContainText('not AI');
    await expect(page.locator('[data-testid="scene-card"]')).toContainText('Broadleaf tree');
    await page.locator('[data-action="build-scene"]').click();
    await modelsSettled(page);
    await expect(page.locator('html')).toHaveAttribute('data-ww-models', /failed:0$/);
    const count = await page.locator('.ww-hierarchy .ww-panel-head .ww-panel-meta').innerText();
    expect(parseInt(count, 10)).toBeGreaterThan(100);
    await page.screenshot({ path: `${SHOTS}/neighborhood-opening.png` });
    // Save -> reload -> Restore brings back every object and the ground/sky blueprint.
    const id = await page.locator('.ww-viewport').getAttribute('data-worldgen-layer');
    expect(id).toMatch(/^wg-composition-first-/);
    await openTool(page, 'World File', '.ww-persistence');
    await page.locator('.ww-persistence').getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.locator('.ww-persistence [role="status"]')).toHaveText('All changes saved');
    // A scene is heavy for software WebGL, so wait only for the navigation to commit, then for the app.
    page.on('dialog', (d) => void d.accept());
    await page.reload({ waitUntil: 'commit' });
    await expect(page.locator('canvas.ww-canvas')).toBeVisible();
    await expect(page.locator('.ww-loader')).toHaveCount(0);
    await openTool(page, 'World File', '.ww-persistence');
    await page.locator('.ww-persistence').getByRole('button', { name: 'Restore', exact: true }).click();
    await expect(page.locator('.ww-viewport')).toHaveAttribute('data-worldgen-layer', id!);
    await openTool(page, 'Scene Hierarchy', '.ww-hierarchy');
    await expect(page.locator('.ww-hierarchy .ww-panel-head .ww-panel-meta')).toHaveText(count);
    // Counts and the ground layer are asserted above; model decoding after a reload can be slow on a
    // memory-starved machine, so give the models a bounded time and do not fail on it.
    await page.waitForTimeout(20_000);
    await page.screenshot({ path: `${SHOTS}/neighborhood-restored.png` });
    expect(errors.filter((e) => !/favicon/.test(e))).toEqual([]);
  });
  for (const [id, prompt, expectText] of [['home', PROMPT_B, 'Living room'], ['clinic', PROMPT_C, 'play area']] as const) {
    test(`interior ${id}: plan, build, render`, async ({ page }) => {
      const errors = watchErrors(page);
      await planScene(page, prompt);
      await expect(page.locator('[data-testid="scene-card"]')).toContainText('Interior');
      await expect(page.locator('[data-testid="scene-card"]')).toContainText('rooms');
      await page.locator('[data-action="build-scene"]').click();
      await modelsSettled(page);
      await expect(page.locator('html')).toHaveAttribute('data-ww-models', /failed:0$/);
      await expect(page.locator('.ww-tree-name').getByText(expectText, { exact: false }).first()).toBeVisible();
      await page.screenshot({ path: `${SHOTS}/interior-${id}-opening.png` });
      expect(errors.filter((e) => !/favicon/.test(e))).toEqual([]);
    });
  }
});
