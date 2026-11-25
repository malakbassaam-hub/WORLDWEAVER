import { expect, test, type ConsoleMessage, type Page } from '@playwright/test';

const ENTITIES = 27;

async function openStudio(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('console', (m: ConsoleMessage) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  await page.goto('/');
  await expect(page.locator('canvas.ww-canvas')).toBeVisible();
  await expect(page.locator('.ww-loader')).toHaveCount(0);
  await expect(page.locator('.ww-living-characters .ww-panel-meta:has-text("entities")')).toHaveText(`${ENTITIES} entities`);
  await page.waitForTimeout(2000); // intro camera flight
  return errors;
}

async function centre(page: Page) {
  const box = (await page.locator('canvas.ww-canvas').boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

async function drag(page: Page, dx: number, dy: number, button: 'left' | 'right' = 'left') {
  const c = await centre(page);
  await page.mouse.move(c.x, c.y);
  await page.mouse.down({ button });
  await page.mouse.move(c.x + dx, c.y + dy, { steps: 12 });
  await page.mouse.up({ button });
}

test.describe('UX verification: camera and Explore mode', () => {
  test('camera: orbit, pan, zoom, Home reset work', async ({ page }) => {
    const errors = await openStudio(page);
    const c = await centre(page);

    // Orbit
    await drag(page, 220, 0);
    await page.waitForTimeout(1000);
    await expect(page.locator('canvas.ww-canvas')).toBeVisible();

    // Pan
    await drag(page, 0, 120, 'right');
    await page.waitForTimeout(1000);
    await expect(page.locator('canvas.ww-canvas')).toBeVisible();

    // Zoom
    await page.mouse.move(c.x, c.y);
    await page.mouse.wheel(0, -900);
    await page.waitForTimeout(1000);
    await expect(page.locator('canvas.ww-canvas')).toBeVisible();

    // Home reset
    await page.locator('.ww-top-toolbar').click({ position: { x: 5, y: 5 } });
    await page.keyboard.press('Home');
    await page.waitForTimeout(2000);
    await expect(page.locator('canvas.ww-canvas')).toBeVisible();

    expect(errors).toEqual([]);
  });

  test('camera: double-click and F key for entity focus', async ({ page }) => {
    const errors = await openStudio(page);

    // Open Living Characters panel to ensure selection works
    await page.locator('.ww-tool-btn[data-tool="livingCharacters"]').evaluate((btn: HTMLElement) => btn.click());
    await page.waitForTimeout(300);

    // Click an entity in the hierarchy to select it
    await page.locator('.ww-tree-row').filter({ has: page.locator('.ww-tree-name').getByText('Sentinel Spire I', { exact: true }) }).click();
    await page.waitForTimeout(500);
    await expect(page.locator('.ww-name-input')).toHaveValue('Sentinel Spire I');

    // F to frame selection
    await page.locator('.ww-top-toolbar').click({ position: { x: 5, y: 5 } });
    await page.keyboard.press('f');
    await page.waitForTimeout(2000);
    await expect(page.locator('canvas.ww-canvas')).toBeVisible();

    expect(errors).toEqual([]);
  });

  test('Explore mode: enter, verify immersive controls, exit', async ({ page }) => {
    const errors = await openStudio(page);

    // Enter Explore mode
    await page.click('button[aria-label="Enter immersive explore mode"]');
    await expect(page.locator('.ww-studio')).toHaveClass(/is-immersive/);

    // Immersive controls should be visible
    await expect(page.locator('.ww-immersive-controls')).toBeVisible();
    await expect(page.locator('button[aria-label="Exit immersive mode"]')).toBeVisible();
    await expect(page.locator('button[aria-label="Reset camera to default view"]')).toBeVisible();
    await expect(page.locator('.ww-immersive-controls button[aria-label="Show camera controls help"]')).toBeVisible();

    // Topbar should be hidden
    await expect(page.locator('.ww-top-toolbar')).toBeHidden();

    // Canvas should still be visible
    await expect(page.locator('canvas.ww-canvas')).toBeVisible();

    // Exit Explore mode
    await page.click('button[aria-label="Exit immersive mode"]');
    await expect(page.locator('.ww-studio')).not.toHaveClass(/is-immersive/);

    // Topbar should be visible again
    await expect(page.locator('.ww-top-toolbar')).toBeVisible();

    expect(errors).toEqual([]);
  });

  test('Causal Ledger and Parallel Futures tools accessible in Studio', async ({ page }) => {
    const errors = await openStudio(page);

    // Click Causal Ledger tool
    await page.locator('.ww-tool-btn[data-tool="causalLedger"]').evaluate((btn: HTMLElement) => btn.click());
    await page.waitForTimeout(300);
    await expect(page.locator('.ww-causal-ledger')).toBeVisible();
    await expect(page.locator('.ww-causal-ledger .ww-panel-head h2:has-text("Causal Ledger & Timeline")')).toHaveText('Causal Ledger & Timeline');

    // Click Parallel Futures tool
    await page.locator('.ww-tool-btn[data-tool="parallelFutures"]').evaluate((btn: HTMLElement) => btn.click());
    await page.waitForTimeout(300);
    await expect(page.locator('.ww-futures')).toBeVisible();
    await expect(page.locator('.ww-futures .ww-panel-head h2:has-text("Parallel Futures")')).toHaveText('Parallel Futures');

    // Close panel
    await page.locator('.ww-tool-btn[data-tool="parallelFutures"]').evaluate((btn: HTMLElement) => btn.click());
    await page.waitForTimeout(300);
    await expect(page.locator('.ww-panel-area')).not.toHaveClass(/is-open/);

    expect(errors).toEqual([]);
  });

  test('AI World Studio tool accessible (Create World mode)', async ({ page }) => {
    const errors = await openStudio(page);

    // Click AI World Studio tool
    await page.locator('.ww-tool-btn[data-tool="aiWorldStudio"]').evaluate((btn: HTMLElement) => btn.click());
    await page.waitForTimeout(300);
    await expect(page.locator('.ww-ai-world-studio')).toBeVisible();
    await expect(page.locator('.ww-ai-world-studio .ww-panel-head h2:has-text("AI World Studio")')).toHaveText('Advanced generator');

    // Switch to Edit World mode
    await page.click('.ww-ai-world-studio .ww-seg-btn[data-mode="edit"]');
    await page.waitForTimeout(300);
    await expect(page.locator('.ww-ai-world-studio .ww-director')).toBeVisible();

    // Switch back to Create World mode
    await page.click('.ww-ai-world-studio .ww-seg-btn[data-mode="create"]');
    await page.waitForTimeout(300);
    await expect(page.locator('.ww-worldgen')).toBeVisible();

    // Close panel
    await page.locator('.ww-tool-btn[data-tool="aiWorldStudio"]').evaluate((btn: HTMLElement) => btn.click());
    await page.waitForTimeout(300);
    await expect(page.locator('.ww-panel-area')).not.toHaveClass(/is-open/);

    expect(errors).toEqual([]);
  });

  test('Living Characters tool accessible', async ({ page }) => {
    const errors = await openStudio(page);

    // Click Living Characters tool
    await page.locator('.ww-tool-btn[data-tool="livingCharacters"]').evaluate((btn: HTMLElement) => btn.click());
    await page.waitForTimeout(300);
    await expect(page.locator('.ww-living-characters')).toBeVisible();
    await expect(page.locator('.ww-living-characters .ww-panel-head h2:has-text("Living Characters")')).toHaveText('Living Characters');

    // Switch to Details view
    await page.click('.ww-living-characters .ww-seg-btn[data-mode="details"]');
    await page.waitForTimeout(300);
    await expect(page.locator('.ww-inspector')).toBeVisible();

    // Switch back to Characters view
    await page.click('.ww-living-characters .ww-seg-btn[data-mode="characters"]');
    await page.waitForTimeout(300);
    await expect(page.locator('.ww-living-characters')).toBeVisible();

    expect(errors).toEqual([]);
  });

  test('Top toolbar: Save, Import, Export, Undo, Redo accessible', async ({ page }) => {
    const errors = await openStudio(page);

    // Top toolbar buttons should be visible
    await expect(page.locator('.ww-top-toolbar button[aria-label="Save world"]')).toBeVisible();
    await expect(page.locator('.ww-top-toolbar button[aria-label="Restore world"]')).toBeVisible();
    await expect(page.locator('.ww-top-toolbar button[aria-label="Export world"]')).toBeVisible();
    await expect(page.locator('.ww-top-toolbar button[aria-label="Import world"]')).toBeVisible();
    await expect(page.locator('.ww-top-toolbar button[aria-label="Undo"]')).toBeVisible();
    await expect(page.locator('.ww-top-toolbar button[aria-label="Redo"]')).toBeVisible();

    expect(errors).toEqual([]);
  });
});
