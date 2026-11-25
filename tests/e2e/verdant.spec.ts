import { expect, test, type Page } from '@playwright/test';

/**
 * Verdant Village showcase in the real studio (SwiftShader WebGL):
 * golden-hour look, cinematic opening, editing + undo, camera, Export and
 * Import into a FRESH browser context (empty storage = another device), and
 * a clean return to the Crystal Kingdom.
 *
 * Screenshots are written to test-results/verdant-shots/ for human review.
 * This spec checks that the scene renders and behaves; it does not judge
 * visual quality.
 */

const KINGDOM_ENTITIES = 27;
const SHOTS = 'test-results/verdant-shots';

/** SwiftShader logs this benign depth-material validation message; anything else is a real error. */
const BENIGN = /VALIDATE_STATUS false[\s\S]*MeshDepthMaterial/;

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error' && !BENIGN.test(m.text())) errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  return errors;
}

const viewport = (page: Page) => page.locator('.ww-viewport');
const entityCount = (page: Page) => page.locator('.ww-living-characters .ww-panel-head .ww-panel-meta');
const gen = (page: Page) => page.locator('.ww-worldgen');
const row = (page: Page, name: string) => page.locator('.ww-tree-row').filter({ has: page.locator('.ww-tree-name').getByText(name, { exact: true }) });

async function waitForSession(page: Page) {
  await expect(page.locator('canvas.ww-canvas')).toBeVisible();
  await expect(page.locator('.ww-loader')).toHaveCount(0);
}

const TOOL_ID: Record<string, string> = {
  'Advanced generator': 'aiWorldStudio',
  'World Generator': 'aiWorldStudio',
  'Living Characters': 'livingCharacters',
  'Scene Hierarchy': 'livingCharacters',
  'Inspector': 'livingCharacters',
  'Parallel Futures': 'parallelFutures',
  'Causal Ledger': 'causalLedger',
};

async function openTool(page: Page, name: string) {
  const id = TOOL_ID[name];
  if (!id) throw new Error(`Unknown tool: ${name}`);
  const tab = page.locator(`.ww-tool-btn[data-tool="${id}"]`);
  if ((await tab.getAttribute('aria-selected')) !== 'true') await tab.evaluate((btn: HTMLElement) => btn.click());
  await expect(tab).toHaveAttribute('aria-selected', 'true');
}

async function closeTools(page: Page) {
  const active = page.locator('.ww-tool-btn[aria-selected="true"]');
  if ((await active.count()) > 0) await active.first().click();
  await expect(page.locator('.ww-tool-btn[aria-selected="true"]')).toHaveCount(0);
}

async function shot(page: Page, name: string, settleMs = 2500) {
  await closeTools(page);
  await page.waitForTimeout(settleMs);
  await viewport(page).screenshot({ path: `${SHOTS}/${name}.png` });
}

async function loadVerdant(page: Page) {
  await openTool(page, 'World Generator');
  const button = gen(page).locator('[data-action="showcase-verdant"]');
  await expect(button).toHaveText('Load Verdant Village (showcase)');
  await button.click();
  const confirm = gen(page).locator('[data-action="confirm-replace"]');
  if (await confirm.isVisible().catch(() => false)) await confirm.click();
  await waitForSession(page);
  await expect(viewport(page)).toHaveAttribute('data-worldgen-layer', /^wg-composition-first-[0-9a-f]{8}$/);
  await expect(viewport(page)).toHaveAttribute('data-atmosphere', 'Golden hour');
}

test.describe('Verdant Village showcase', () => {
  test('golden hour, cinematic opening, editing, undo and camera', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/');
    await waitForSession(page);
    await expect(viewport(page)).toHaveAttribute('data-atmosphere', 'luminous-night');
    await shot(page, '00-crystal-kingdom-before');

    await loadVerdant(page);
    await expect(page.locator('.ww-top-toolbar')).toContainText('Verdant Village');
    // The opening glide lasts 5 s; capture after it lands.
    await shot(page, '10-verdant-establishing', 7000);

    await openTool(page, 'Scene Hierarchy');
    await expect(entityCount(page)).toHaveText(/^\d+ entities$/);
    await expect(row(page, 'Windmill')).toHaveCount(1);
    await row(page, 'House').first().click();
    await openTool(page, 'Inspector');
    const name = page.locator('.ww-name-input');
    await expect(name).toHaveValue('House');
    await name.fill('Miller Cottage');
    await name.press('Enter');
    await openTool(page, 'Scene Hierarchy');
    await expect(row(page, 'Miller Cottage')).toHaveCount(1);
    await closeTools(page);
    await page.keyboard.press('Control+z');
    await openTool(page, 'Scene Hierarchy');
    await expect(row(page, 'Miller Cottage')).toHaveCount(0);
    await closeTools(page);
    await page.keyboard.press('Control+Shift+z');
    await openTool(page, 'Scene Hierarchy');
    await expect(row(page, 'Miller Cottage')).toHaveCount(1);

    // Camera: orbit and zoom, then a second review shot.
    await closeTools(page);
    const box = (await page.locator('canvas.ww-canvas').boundingBox())!;
    await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.5 - 220, box.y + box.height * 0.5 + 30, { steps: 10 });
    await page.mouse.up();
    await page.mouse.wheel(0, -500);
    await shot(page, '11-verdant-orbit', 3000);

    // Reset view returns to the establishing shot.
    await page.locator('.ww-top-toolbar .ww-btn', { hasText: 'Reset view' }).first().click();
    await shot(page, '12-verdant-reset-view', 3000);
    expect(errors).toEqual([]);
  });

  test('Export, then Import on another device (fresh storage) brings back objects AND terrain', async ({ page, browser }, info) => {
    // Two browser contexts and three world loads on software WebGL: give it 3x the default budget.
    test.slow();
    const errors = watchErrors(page);
    await page.goto('/');
    await waitForSession(page);
    await loadVerdant(page);
    const id = await viewport(page).getAttribute('data-worldgen-layer');
    await openTool(page, 'Scene Hierarchy');
    const count = await entityCount(page).textContent();
    await openTool(page, 'World File');
    const [download] = await Promise.all([page.waitForEvent('download'), page.locator('.ww-persistence').getByRole('button', { name: 'Export', exact: true }).click()]);
    const file = info.outputPath(download.suggestedFilename());
    await download.saveAs(file);
    expect(download.suggestedFilename()).toMatch(/^worldweaver-verdant-village-\d{14}\.worldweaver\.world$/);

    // Another device: a new browser context has empty localStorage.
    const other = await browser.newContext({ baseURL: info.project.use.baseURL, viewport: { width: 1600, height: 900 } });
    const page2 = await other.newPage();
    const errors2 = watchErrors(page2);
    await page2.goto('/');
    await waitForSession(page2);
    expect(await page2.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('worldweaver.worldgen.')).length)).toBe(0);
    await openTool(page2, 'World File');
    await page2.locator('.ww-persistence input[type="file"]').setInputFiles(file);
    const dialog = page2.locator('.ww-persistence [role="alertdialog"]');
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Import', exact: true }).click();
    await waitForSession(page2);
    await expect(viewport(page2)).toHaveAttribute('data-worldgen-layer', id!);
    await expect(viewport(page2)).toHaveAttribute('data-atmosphere', 'Golden hour');
    await openTool(page2, 'Scene Hierarchy');
    await expect(entityCount(page2)).toHaveText(count!);
    await openTool(page2, 'World Generator');
    await expect(page2.getByTestId('worldgen-notice')).toHaveCount(0); // terrain present, no warning
    await shot(page2, '20-verdant-imported-on-fresh-device', 7000);

    // Back to the hand-built showcase: the Luminous Night look returns.
    await openTool(page2, 'World Generator');
    await gen(page2).locator('[data-action="crystal-kingdom"]').click();
    const confirm = gen(page2).locator('[data-action="confirm-replace"]');
    if (await confirm.isVisible().catch(() => false)) await confirm.click();
    await waitForSession(page2);
    await expect(viewport(page2)).toHaveAttribute('data-atmosphere', 'luminous-night');
    await openTool(page2, 'Scene Hierarchy');
    await expect(entityCount(page2)).toHaveText(`${KINGDOM_ENTITIES} entities`);
    await shot(page2, '30-crystal-kingdom-after', 3500);
    await other.close();
    expect(errors).toEqual([]);
    expect(errors2).toEqual([]);
  });
});
