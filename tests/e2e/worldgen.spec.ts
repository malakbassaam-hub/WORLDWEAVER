import { expect, test, type Page } from '@playwright/test';

/**
 * Browser acceptance for the WorldGen -> studio integration: a description is
 * planned in the World Generator, a validated candidate is built into the real
 * studio (3D viewport, hierarchy, inspector, undo), and the world survives
 * Save -> reload -> Restore with its terrain. Screenshots are written to
 * test-results/worldgen-shots/ for visual review; this spec does not judge
 * visual quality.
 */

const KINGDOM_ENTITIES = 27;
const EN_PROMPT = 'A misty coastal village with a lighthouse on the cliffs, a river with a waterfall and a stone bridge';
const AR_PROMPT = 'منارة على جرف بجانب البحر مع قرية صغيرة وشلال وجسر';

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  return errors;
}

const entityCount = (page: Page) => page.locator('.ww-living-characters .ww-panel-head .ww-panel-meta');
const layer = (page: Page) => page.locator('.ww-viewport');
const gen = (page: Page) => page.locator('.ww-worldgen');
const row = (page: Page, name: string) => page.locator('.ww-tree-row').filter({ has: page.locator('.ww-tree-name').getByText(name, { exact: true }) });

async function openStudio(page: Page): Promise<string[]> {
  const errors = watchErrors(page);
  await page.goto('/');
  await waitForSession(page);
  return errors;
}

async function waitForSession(page: Page) {
  await expect(page.locator('canvas.ww-canvas')).toBeVisible();
  await expect(page.locator('.ww-loader')).toHaveCount(0);
}

const TOOL_ID: Record<string, string> = {
  'Advanced generator': 'aiWorldStudio',
  'World Generator': 'aiWorldStudio',
  'Living Characters': 'livingCharacters',
  'Scene Hierarchy': 'livingCharacters',
  'Parallel Futures': 'parallelFutures',
  'Causal Ledger': 'causalLedger',
};

async function openTool(page: Page, name: string, panel: string) {
  const id = TOOL_ID[name];
  if (!id) throw new Error(`Unknown tool: ${name}`);
  const tab = page.locator(`.ww-tool-btn[data-tool="${id}"]`);
  if ((await tab.getAttribute('aria-selected')) !== 'true') await tab.evaluate((btn: HTMLElement) => btn.click());
  await expect(tab).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator(panel)).toBeVisible();
}

/** Plans worlds and builds the recommended candidate. Returns its object count. */
async function planAndBuild(page: Page, prompt: string, seed: string): Promise<number> {
  await openTool(page, 'World Generator', '.ww-worldgen');
  await expect(gen(page).locator('.ww-worldgen-label')).toHaveText(/not AI/);
  await page.locator('#ww-worldgen-prompt').fill(prompt);
  await page.locator('#ww-worldgen-seed').fill(seed);
  await gen(page).locator('.ww-worldgen-generate').click();
  const cards = gen(page).locator('.ww-worldgen-candidate');
  await expect(cards).toHaveCount(2);
  await expect(gen(page).locator('.ww-worldgen-seed-line')).toContainText('not AI inference');
  const preferred = gen(page).locator('.ww-worldgen-candidate.is-preferred');
  await expect(preferred).toHaveCount(1);
  await expect(preferred).toHaveAttribute('data-valid', 'true');
  const text = (await preferred.textContent()) ?? '';
  const objects = Number(/(\d+) editable objects/.exec(text)?.[1]);
  expect(objects).toBeGreaterThan(0);
  await preferred.locator('[data-action="build"]').click();
  const confirm = gen(page).locator('[data-action="confirm-replace"]');
  if (await confirm.isVisible().catch(() => false)) await confirm.click();
  await waitForSession(page);
  await expect(layer(page)).toHaveAttribute('data-worldgen-layer', /^wg-(constraint|composition)-first-[0-9a-f]{8}$/);
  return objects;
}

async function shot(page: Page, name: string) {
  // Let the camera flight settle so screenshots are comparable.
  await page.waitForTimeout(2500);
  await page.locator('.ww-viewport').screenshot({ path: `test-results/worldgen-shots/${name}.png` });
}

test.describe('World Generator integration', () => {
  test('English prompt: plan, build into the 3D studio, edit and undo', async ({ page }) => {
    const errors = await openStudio(page);
    await expect(entityCount(page)).toHaveText(`${KINGDOM_ENTITIES} entities`);
    await expect(layer(page)).toHaveAttribute('data-worldgen-layer', 'none');
    await shot(page, '01-crystal-kingdom');

    const objects = await planAndBuild(page, EN_PROMPT, '9');
    // The build toast (3.8 s) is not asserted: under SwiftShader the new scene's
    // first frames block the main thread long enough to miss it. Honest labelling
    // is asserted on the persistent panel label and seed line in planAndBuild.
    await expect(entityCount(page)).toHaveText(`${objects} entities`);
    await shot(page, '02-generated-en');

    // The generated objects are ordinary editable entities.
    await openTool(page, 'Scene Hierarchy', '.ww-living-characters');
    await expect(row(page, 'Lighthouse')).toHaveCount(1);
    await row(page, 'Lighthouse').click();
    const name = page.locator('.ww-name-input');
    await expect(name).toHaveValue('Lighthouse');
    await name.fill('Harbour Light');
    await name.press('Enter');
    await expect(row(page, 'Harbour Light')).toHaveCount(1);
    const undo = page.locator('.ww-top-toolbar [aria-label="Undo"]');
    await expect(undo).toBeEnabled();
    await page.keyboard.press('Escape');
    await page.keyboard.press('Control+z');
    await expect(row(page, 'Lighthouse')).toHaveCount(1);
    await expect(row(page, 'Harbour Light')).toHaveCount(0);
    await page.keyboard.press('Control+Shift+z');
    await expect(row(page, 'Harbour Light')).toHaveCount(1);

    // Camera controls still work on the generated world.
    await page.locator('.ww-top-toolbar .ww-btn', { hasText: 'Reset view' }).first().click();
    const canvas = page.locator('canvas.ww-canvas');
    const box = (await canvas.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 160, box.y + box.height / 2, { steps: 8 });
    await page.mouse.up();
    await page.mouse.wheel(0, -300);

    expect(errors).toEqual([]);
  });

  test('Arabic prompt: build, Save, reload, Restore brings back objects and terrain; Crystal Kingdom still loads', async ({ page }) => {
    const errors = await openStudio(page);
    const objects = await planAndBuild(page, AR_PROMPT, '3');
    const id = await layer(page).getAttribute('data-worldgen-layer');
    await openTool(page, 'Scene Hierarchy', '.ww-living-characters');
    await expect(entityCount(page)).toHaveText(`${objects} entities`);
    // Names follow the prompt language.
    await expect(row(page, 'منارة')).toHaveCount(1);
    await shot(page, '03-generated-ar');

    await openTool(page, 'World File', '.ww-persistence');
    await page.locator('.ww-persistence').getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.locator('.ww-persistence [role="status"]')).toHaveText('All changes saved');

    await page.reload();
    await waitForSession(page);
    // A reload boots the default world; the save is offered, not applied silently.
    await expect(entityCount(page)).toHaveText(`${KINGDOM_ENTITIES} entities`);
    await expect(layer(page)).toHaveAttribute('data-worldgen-layer', 'none');
    await openTool(page, 'World File', '.ww-persistence');
    await page.locator('.ww-persistence').getByRole('button', { name: 'Restore', exact: true }).click();
    await waitForSession(page);
    await expect(layer(page)).toHaveAttribute('data-worldgen-layer', id!);
    await expect(entityCount(page)).toHaveText(`${objects} entities`);
    await openTool(page, 'World Generator', '.ww-worldgen');
    await expect(page.getByTestId('worldgen-current')).toContainText(id!);
    await expect(page.getByTestId('worldgen-notice')).toHaveCount(0);
    await shot(page, '04-restored-ar');

    // Back to the hand-built showcase world.
    await gen(page).locator('[data-action="crystal-kingdom"]').click();
    const confirm = gen(page).locator('[data-action="confirm-replace"]');
    if (await confirm.isVisible().catch(() => false)) await confirm.click();
    await waitForSession(page);
    await expect(entityCount(page)).toHaveText(`${KINGDOM_ENTITIES} entities`);
    await expect(layer(page)).toHaveAttribute('data-worldgen-layer', 'none');

    expect(errors).toEqual([]);
  });

  test('an older save of a generated world (no terrain section) restores its objects and says the terrain is missing', async ({ page }) => {
    const errors = await openStudio(page);
    await planAndBuild(page, 'A desert temple with an oasis lake and palm trees at sunset', '5');
    await openTool(page, 'World File', '.ww-persistence');
    await page.locator('.ww-persistence').getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.locator('.ww-persistence [role="status"]')).toHaveText('All changes saved');
    // Saves now carry the terrain. Recreate a save made by an older build (no
    // "worldgen" section; its checksum covers the world only, so it stays valid)
    // and drop the separate blueprint store, as on a device that never had it.
    await page.evaluate(() => {
      for (const k of Object.keys(localStorage)) if (k.startsWith('worldweaver.worldgen.')) localStorage.removeItem(k);
      for (const k of ['worldweaver.save.v1.current', 'worldweaver.save.v1.backup']) {
        const raw = localStorage.getItem(k);
        if (!raw) continue;
        const file = JSON.parse(raw) as Record<string, unknown>;
        delete file.worldgen;
        localStorage.setItem(k, JSON.stringify(file));
      }
    });
    await page.reload();
    await waitForSession(page);
    await openTool(page, 'World File', '.ww-persistence');
    await page.locator('.ww-persistence').getByRole('button', { name: 'Restore', exact: true }).click();
    await waitForSession(page);
    await expect(layer(page)).toHaveAttribute('data-worldgen-layer', 'none');
    await openTool(page, 'World Generator', '.ww-worldgen');
    await expect(page.getByTestId('worldgen-notice')).toContainText('without terrain');
    expect(errors).toEqual([]);
  });
});
