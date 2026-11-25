import { test, expect } from '@playwright/test';

const BASE_URL = 'http://127.0.0.1:5199';
const RESOLUTIONS = [
  { name: '1920x1080', width: 1920, height: 1080 },
  { name: '1727x900', width: 1727, height: 900 },
  { name: '1366x768', width: 1366, height: 768 },
  { name: '1180x800', width: 1180, height: 800 },
  { name: '860x800', width: 860, height: 800 },
  { name: '390x844', width: 390, height: 844 },
];

function viewportPercent(viewportBox: { width: number; height: number }, pageWidth: number, pageHeight: number): number {
  const viewportArea = viewportBox.width * viewportBox.height;
  const pageArea = pageWidth * pageHeight;
  return (viewportArea / pageArea) * 100;
}

for (const { name, width, height } of RESOLUTIONS) {
  test.describe(`Visual acceptance @ ${name}`, () => {
    test.use({ viewport: { width, height } });

    test('Default Studio Mode: unobstructed viewport >= 70%', async ({ page }) => {
      await page.goto(BASE_URL);
      await page.waitForSelector('.ww-studio:not(.is-immersive)', { state: 'visible', timeout: 60000 });
      await page.waitForTimeout(2000);

      const studio = page.locator('.ww-studio');
      const studioClasses = await studio.getAttribute('class');
      expect(studioClasses).not.toContain('is-immersive');
      expect(studioClasses).not.toContain('has-active-tool');

      const viewport = page.locator('.ww-viewport');
      const viewportBox = await viewport.boundingBox();
      expect(viewportBox).not.toBeNull();
      if (!viewportBox) throw new Error('Viewport not found');

      const pct = viewportPercent(viewportBox!, width, height);
      console.log(`${name}: viewport ${viewportBox!.width}x${viewportBox!.height} = ${pct.toFixed(1)}% of page`);
      expect(pct).toBeGreaterThanOrEqual(70);

      // No large panels open by default
      const activeTool = page.locator('.ww-tool-btn.is-active');
      expect(await activeTool.count()).toBe(0);

      const panelArea = page.locator('.ww-panel-area');
      const panelTransform = await panelArea.evaluate(el => window.getComputedStyle(el).transform);
      const panelX = parseFloat(panelTransform.split(',')[4] || '0');
      expect(panelX).toBeGreaterThan(0);

      await page.screenshot({ path: `test-results/screenshots/studio-default-${name}.png`, fullPage: true });
    });

    test('One side panel open (AI World Studio)', async ({ page }) => {
      await page.goto(BASE_URL);
      await page.waitForSelector('.ww-studio:not(.is-immersive)', { state: 'visible', timeout: 60000 });
      await page.waitForTimeout(500);

      await page.click('.ww-tool-btn[data-tool="aiWorldStudio"]');
      await page.waitForTimeout(500);

      const panelArea = page.locator('.ww-panel-area');
      await expect(panelArea).toHaveClass(/is-open/);

      const viewport = page.locator('.ww-viewport');
      const viewportBox = await viewport.boundingBox();
      expect(viewportBox).not.toBeNull();
      if (!viewportBox) throw new Error('Viewport not found');

      const pct = viewportPercent(viewportBox!, width, height);
      console.log(`${name}: viewport with panel open = ${pct.toFixed(1)}%`);

      await page.screenshot({ path: `test-results/screenshots/panel-ai-world-studio-${name}.png`, fullPage: true });
    });

    test('Explore World (Immersive Mode)', async ({ page }) => {
      await page.goto(BASE_URL);
      await page.waitForSelector('.ww-studio:not(.is-immersive)', { state: 'visible', timeout: 60000 });
      await page.waitForTimeout(500);

      await page.click('button[aria-label="Enter immersive explore mode"]');
      await page.waitForTimeout(500);

      const studio = page.locator('.ww-studio');
      await expect(studio).toHaveClass(/is-immersive/);

      // Topbar should be hidden
      await expect(page.locator('.ww-top-toolbar')).toBeHidden();
      await expect(page.locator('.ww-panel-area')).toBeHidden();

      // Immersive controls should be visible
      await expect(page.locator('.ww-immersive-controls')).toBeVisible();

      const viewport = page.locator('.ww-viewport');
      const viewportBox = await viewport.boundingBox();
      expect(viewportBox).not.toBeNull();
      if (!viewportBox) throw new Error('Viewport not found');

      const pct = viewportPercent(viewportBox!, width, height);
      console.log(`${name}: immersive viewport = ${pct.toFixed(1)}%`);
      expect(pct).toBeGreaterThanOrEqual(95); // Near full screen

      await page.screenshot({ path: `test-results/screenshots/immersive-${name}.png`, fullPage: true });
    });

    test('Exit Immersive restores Studio Mode', async ({ page }) => {
      await page.goto(BASE_URL);
      await page.waitForSelector('.ww-studio:not(.is-immersive)', { state: 'visible', timeout: 60000 });
      await page.waitForTimeout(500);

      await page.click('button[aria-label="Enter immersive explore mode"]');
      await page.waitForTimeout(500);

      await page.click('button[aria-label="Exit immersive mode"]');
      await page.waitForTimeout(500);

      const studio = page.locator('.ww-studio');
      await expect(studio).not.toHaveClass(/is-immersive/);

      // Topbar should be visible again
      await expect(page.locator('.ww-top-toolbar')).toBeVisible();

      const viewport = page.locator('.ww-viewport');
      const viewportBox = await viewport.boundingBox();
      expect(viewportBox).not.toBeNull();
      if (!viewportBox) throw new Error('Viewport not found');

      const pct = viewportPercent(viewportBox!, width, height);
      console.log(`${name}: restored viewport = ${pct.toFixed(1)}%`);
      expect(pct).toBeGreaterThanOrEqual(70);

      await page.screenshot({ path: `test-results/screenshots/restored-${name}.png`, fullPage: true });
    });
  });
}
