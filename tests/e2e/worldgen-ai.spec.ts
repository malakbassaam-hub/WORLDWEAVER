import { expect, test, type Page, type Route } from '@playwright/test';

/**
 * World Generator with Gemini interpretation: UI states and scene creation.
 *
 * The test server runs in RECORDED mode with no key, so it never calls
 * Gemini. Most tests replace /api/director/worldgen (and the health report)
 * with Playwright routes that return what the proxy would return for a
 * Gemini answer; one test uses the real server's NOT_LIVE answer. Nothing
 * here proves live Gemini compatibility.
 */

const PROMPT = 'A misty coastal village with a lighthouse, a river, a waterfall and a bridge at sunset';
const INTERPRETATION = {
  language: 'en',
  biome: 'coastal',
  theme: 'serene',
  timeOfDay: 'sunset',
  weather: 'fog',
  requirements: [
    { concept: 'lighthouse', count: 1, matchedText: 'lighthouse' },
    { concept: 'village', count: 1, matchedText: 'village' },
    { concept: 'river', count: 1, matchedText: 'river' },
    { concept: 'waterfall', count: 1, matchedText: 'waterfall' },
    { concept: 'bridge', count: 1, matchedText: 'bridge' },
  ],
};

const gen = (page: Page) => page.locator('.ww-worldgen');
const status = (page: Page) => gen(page).locator('.ww-worldgen-status');
const entityCount = (page: Page) => page.locator('.ww-living-characters .ww-panel-head .ww-panel-meta');

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (m) => {
    // Mocked 4xx/5xx answers make the browser log "Failed to load resource"; that is the point of those tests.
    if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  return errors;
}

/** Pretends the server has live Gemini configured (health is read once at boot). */
async function mockLiveHealth(page: Page) {
  await page.route('**/api/director/health', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ok: true, service: 'worldweaver-director', mode: 'live', modeReason: 'test mock', model: 'gemini-3.5-flash-lite', keyConfigured: true, morphEnabled: false, liveReady: true, recordings: 0, limits: { maxPromptChars: 2000, maxBodyBytes: 65536, minIntervalSec: 5, timeoutSec: 30 } }),
    }),
  );
}

/** Answers POST /api/director/worldgen like the proxy would; optionally held until released. */
async function mockWorldgen(page: Page, answer: { status: number; body: unknown }, hold = false) {
  let release: () => void = () => undefined;
  const gate = hold ? new Promise<void>((r) => (release = r)) : Promise.resolve();
  let calls = 0;
  await page.route('**/api/director/worldgen', async (route: Route) => {
    calls++;
    await gate;
    await route.fulfill({ status: answer.status, contentType: 'application/json', body: JSON.stringify(answer.body) }).catch(() => undefined);
  });
  return { release: () => release(), calls: () => calls };
}

async function open(page: Page) {
  await page.goto('/');
  await expect(page.locator('canvas.ww-canvas')).toBeVisible();
  await expect(page.locator('.ww-loader')).toHaveCount(0);
  const tab = page.locator('.ww-tool-btn[data-tool="aiWorldStudio"]');
  if ((await tab.getAttribute('aria-selected')) !== 'true') await tab.evaluate((btn: HTMLElement) => btn.click());
  await expect(gen(page)).toBeVisible();
}

async function plan(page: Page, source: 'ai' | 'deterministic') {
  await gen(page).locator(`[data-source="${source}"]`).click();
  await expect(gen(page).locator(`[data-source="${source}"]`)).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#ww-worldgen-prompt').fill(PROMPT);
  await page.locator('#ww-worldgen-seed').fill('9');
  await gen(page).locator('.ww-worldgen-generate').click();
}

test.describe('World Generator with Gemini interpretation', () => {
  test('AI generating -> AI success -> build the recommended world into the studio', async ({ page }) => {
    const errors = watchErrors(page);
    await mockLiveHealth(page);
    const ai = await mockWorldgen(page, { status: 200, body: { ok: true, mode: 'live', requestId: 'mock-1', model: 'gemini-3.5-flash-lite-001', interpretation: INTERPRETATION } }, true);
    await open(page);
    await expect(gen(page).locator('[data-source="ai"]')).toHaveAttribute('aria-pressed', 'true'); // live -> AI is the default
    await plan(page, 'ai');

    await expect(status(page)).toHaveAttribute('data-state', 'ai-generating');
    await expect(gen(page).locator('[data-action="cancel-ai"]')).toBeVisible();
    await expect(page.locator('#ww-worldgen-prompt')).toHaveAttribute('readonly', '');
    ai.release();

    await expect(status(page)).toHaveAttribute('data-state', 'ai-success');
    await expect(status(page)).toContainText('gemini-3.5-flash-lite-001');
    await expect(gen(page).locator('.ww-worldgen-label')).toHaveText('Gemini interpretation · deterministic layout');
    await expect(gen(page).locator('.ww-worldgen-results')).toHaveAttribute('data-ai-inference', 'true');
    await expect(gen(page).locator('.ww-worldgen-seed-line')).toContainText('Prompt interpreted by Gemini');
    expect(ai.calls()).toBe(1);

    const preferred = gen(page).locator('.ww-worldgen-candidate.is-preferred');
    await expect(preferred).toHaveAttribute('data-valid', 'true');
    const objects = Number(/(\d+) editable objects/.exec((await preferred.textContent()) ?? '')?.[1]);
    await preferred.locator('[data-action="build"]').click();
    await expect(page.locator('canvas.ww-canvas')).toBeVisible();
    await expect(page.locator('.ww-viewport')).toHaveAttribute('data-worldgen-layer', /^wg-(constraint|composition)-first-[0-9a-f]{8}$/);
    await expect(entityCount(page)).toHaveText(`${objects} entities`);
    expect(errors).toEqual([]);
  });

  test('API error: says so, shows labelled deterministic fallback that can still be built', async ({ page }) => {
    const errors = watchErrors(page);
    await mockLiveHealth(page);
    await mockWorldgen(page, { status: 429, body: { ok: false, mode: 'live', requestId: 'mock-2', code: 'RATE_LIMITED', message: 'Gemini rate limit or quota reached.', retryAfterSec: 12 } });
    await open(page);
    await plan(page, 'ai');
    await expect(status(page)).toHaveAttribute('data-state', 'api-error');
    await expect(status(page)).toContainText('Gemini rate limit or quota reached.');
    await expect(status(page)).toContainText('deterministic planner results (not AI)');
    await expect(gen(page).locator('.ww-worldgen-label')).toHaveText('Deterministic planner · not AI');
    await expect(gen(page).locator('.ww-worldgen-results')).toHaveAttribute('data-ai-inference', 'false');
    await expect(gen(page).locator('.ww-worldgen-candidate.is-preferred [data-action="build"]')).toBeEnabled();
    expect(errors).toEqual([]);
  });

  test('validation failure: invalid Gemini output is rejected and reported', async ({ page }) => {
    const errors = watchErrors(page);
    await mockLiveHealth(page);
    await mockWorldgen(page, { status: 502, body: { ok: false, mode: 'live', requestId: 'mock-3', code: 'INVALID_INTERPRETATION', message: 'The Gemini interpretation did not pass validation.', issues: [{ path: '', code: 'invalid_type', message: 'biome is invalid.' }] } });
    await open(page);
    await plan(page, 'ai');
    await expect(status(page)).toHaveAttribute('data-state', 'validation-failure');
    await expect(status(page)).toContainText('biome is invalid.');
    await expect(gen(page).locator('.ww-worldgen-results')).toHaveAttribute('data-ai-inference', 'false');
    expect(errors).toEqual([]);
  });

  test('cancel while Gemini is working: nothing is shown or built', async ({ page }) => {
    await mockLiveHealth(page);
    const ai = await mockWorldgen(page, { status: 200, body: { ok: true, mode: 'live', requestId: 'mock-4', model: 'm', interpretation: INTERPRETATION } }, true);
    await open(page);
    await plan(page, 'ai');
    await expect(status(page)).toHaveAttribute('data-state', 'ai-generating');
    await gen(page).locator('[data-action="cancel-ai"]').click();
    await expect(status(page)).toHaveAttribute('data-state', 'cancelled');
    ai.release();
    await page.waitForTimeout(1000);
    await expect(gen(page).locator('.ww-worldgen-candidate')).toHaveCount(0);
    await expect(page.locator('#ww-worldgen-prompt')).not.toHaveAttribute('readonly', '');
  });

  test('real recorded-mode server: AI is not configured, the fallback says so (no mocks)', async ({ page }) => {
    const errors = watchErrors(page);
    await open(page);
    await expect(gen(page).locator('[data-source="ai"]')).toContainText('not configured');
    await expect(gen(page).locator('[data-source="deterministic"]')).toHaveAttribute('aria-pressed', 'true');
    await plan(page, 'ai');
    await expect(status(page)).toHaveAttribute('data-state', 'fallback');
    await expect(status(page)).toContainText('not AI');
    await expect(gen(page).locator('.ww-worldgen-results')).toHaveAttribute('data-ai-inference', 'false');
    // The deterministic source still works directly.
    await plan(page, 'deterministic');
    await expect(status(page)).toHaveAttribute('data-state', 'deterministic');
    await expect(gen(page).locator('.ww-worldgen-candidate')).toHaveCount(2);
    expect(errors).toEqual([]);
  });
});
