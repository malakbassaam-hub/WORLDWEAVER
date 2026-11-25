import { expect, test } from '@playwright/test';
/** Opt-in performance probe: SCENE_PERF=1 npx playwright test tests/e2e/scene-perf.spec.ts. Prints draw calls, triangles, fps (software GPU) and per-model triangles. */\ntest.skip(!process.env.SCENE_PERF, 'set SCENE_PERF=1 to run');\ntest.setTimeout(600_000);
test.use({ viewport: { width: 800, height: 450 } });
for (const [id, prompt] of [['A','A realistic modern residential neighborhood with two-story houses, paved roads, gardens, sidewalks, trees and a community park.'],['B','An elegant realistic furnished interior with a living room, accessible kitchen, windows, ceiling, natural lighting and walkable spaces.']] as const) {
  test('probe ' + id, async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('canvas.ww-canvas')).toBeVisible();
    await expect(page.locator('.ww-loader')).toHaveCount(0);
    const t0 = Date.now();
    await page.locator('#ww-cmd-input').fill(prompt);
    await page.getByTestId('cmd-go').click();
    await expect(page.locator('.ww-viewport')).toHaveAttribute('data-worldgen-layer', /^wg-/, { timeout: 300_000 });
    const tBuilt = Date.now() - t0;
    let settled = -1;
    for (let i = 0; i < 45; i++) { const v = await page.locator('html').getAttribute('data-ww-models'); if (v && v.startsWith('pending:0')) { settled = Date.now() - t0; break; } await page.waitForTimeout(2000); }
    for (const q of ['cinematic', 'performance']) {
      await page.evaluate((qq) => (window as any).__ww.setQuality(qq), q);
      await page.waitForTimeout(8000);
      const stats = JSON.stringify(await page.evaluate(() => (window as any).__ww.stats()));
      const heap = await page.evaluate(() => (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize ?? -1);
      console.log('MODELS', id, JSON.stringify(await page.evaluate(() => (window as any).__ww.models())));
      console.log('PROBE', id, q, JSON.stringify({ builtMs: tBuilt, modelsSettledMs: settled, stats, heapMB: Math.round(heap / 1048576) }));
    }
  });
}
