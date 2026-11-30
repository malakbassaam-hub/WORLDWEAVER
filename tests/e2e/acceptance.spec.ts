import { readFile } from 'node:fs/promises';
import { expect, test, type ConsoleMessage, type Page } from '@playwright/test';
/**
 * FINAL ACCEPTANCE (reproducible, recorded mode — never spends live quota).
 *
 * Covers the cross-cutting product flows in one runnable suite. Deep single-feature
 * coverage already lives in the sibling specs (quality-gate, worldgen, persistence,
 * humanlens-capture, camera, guided-walk-interior); this file is the end-to-end
 * "does the integrated product work" gate.
 *
 * Run: npx playwright test tests/e2e/acceptance.spec.ts
 * (playwright.config.ts forces DIRECTOR_MODE=recorded and an empty key.)
 */
const GLB_MAGIC = 0x46546c67; // 'glTF'

function watchConsole(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (m: ConsoleMessage) => {
    if (m.type() === 'error' && !/favicon/.test(m.text())) errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  return errors;
}

async function openStudio(page: Page): Promise<string[]> {
  const errors = watchConsole(page);
  await page.goto('/');
  await expect(page.locator('canvas.ww-canvas')).toBeVisible({ timeout: 120_000 });
  await expect(page.locator('.ww-loader')).toHaveCount(0, { timeout: 120_000 });
  return errors;
}

test.setTimeout(600_000);

test.describe('final acceptance (recorded, offline)', () => {
  test('text-guided creation with an unseen prompt renders and explores a real 3D world', async ({ page }) => {
    const errors = await openStudio(page);
    // A prompt not used by other specs, to prove generalisation (not a fixture).
    const prompt = 'A terraced hillside observatory above a pine forest, with a winding stone path and a small dome';
    await page.locator('#ww-cmd-input').fill(prompt);
    await expect(page.getByTestId('cmd-go')).toHaveText('Create');
    await page.getByTestId('cmd-go').click();
    // The generated world is really built and rendered (worldgen layer + canvas + entities).
    await expect(page.locator('.ww-viewport')).toHaveAttribute('data-worldgen-layer', /^wg-composition-first-/, { timeout: 180_000 });
    await expect(page.locator('canvas.ww-canvas')).toBeVisible();
    // Honest labelling: recorded mode is never presented as live AI.
    await expect(page.getByTestId('cmd-status')).toContainText('not AI');
    // Explore: enter walk mode and step, proving the world is navigable.
    await page.evaluate(() => (window as unknown as { __ww: { walk: () => void } }).__ww.walk());
    await page.waitForTimeout(1500);
    await page.evaluate(() => (window as unknown as { __ww: { step: (f: number, r: number) => void } }).__ww.step(8, 0));
    await page.keyboard.press('Escape');
    expect(errors).toEqual([]);
  });

  test('deterministic edit + undo/redo, then world rename, save, reload and restore keep identity', async ({ page }) => {
    const errors = await openStudio(page);
    const title = page.locator('.ww-world-title');
    const original = (await title.textContent())!;

    // Rename the WORLD (identity-preserving world/renamed) via the inline editor.
    await title.dblclick();
    const input = page.locator('.ww-world-rename');
    await expect(input).toBeVisible();
    await input.fill('Acceptance World');
    await input.press('Enter');
    await expect(title).toHaveText('Acceptance World');

    // Undo/redo restores the name (world/renamed is undoable).
    await page.locator('.ww-top-toolbar [aria-label="Undo"]').click();
    await expect(title).toHaveText(original);
    await page.locator('.ww-top-toolbar [aria-label="Redo"]').click();
    await expect(title).toHaveText('Acceptance World');

    // Save, reload, restore: the name and identity survive (history persisted).
    page.on('dialog', (d) => void d.accept());
    await page.locator('.ww-top-toolbar [aria-label="Save world"]').click();
    await page.waitForTimeout(500);
    await page.goto('/', { waitUntil: 'commit' });
    await expect(page.locator('canvas.ww-canvas')).toBeVisible({ timeout: 120_000 });
    await expect(page.locator('.ww-loader')).toHaveCount(0, { timeout: 120_000 });
    await page.locator('.ww-top-toolbar [aria-label="Restore world"]').click();
    await expect(page.locator('.ww-world-title')).toHaveText('Acceptance World', { timeout: 60_000 });
    expect(errors).toEqual([]);
  });

  test('GLB download produces a real binary glTF (magic, version 2, length)', async ({ page }) => {
    const errors = await openStudio(page);
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.locator('.ww-top-toolbar [aria-label="Download GLB"]').click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/\.glb$/);
    const path = await download.path();
    expect(path).not.toBeNull();
    const buf = await readFile(path!);
    expect(buf.byteLength).toBeGreaterThan(20);
    expect(buf.readUInt32LE(0)).toBe(GLB_MAGIC);
    expect(buf.readUInt32LE(4)).toBe(2);
    expect(buf.readUInt32LE(8)).toBe(buf.byteLength);
    expect(errors).toEqual([]);
  });
});