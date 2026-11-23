import { defineConfig } from '@playwright/test';

/**
 * Focused browser tests for the WorldGen integration, on an isolated port.
 *
 * Same browser and server settings as playwright.config.ts (installed Chrome,
 * headless SwiftShader WebGL, Director forced into RECORDED mode with an empty
 * key), but on port 5203 so it never collides with servers on 5199 or 5201.
 * Run specific specs only, e.g.:
 *   npx playwright test -c playwright.worldgen.config.ts tests/e2e/worldgen.spec.ts
 */
const PORT = 5203;

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 240_000,
  expect: { timeout: 30_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list'], ['json', { outputFile: 'test-results/worldgen-e2e-results.json' }]],
  outputDir: 'test-results/worldgen-artifacts',
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    channel: 'chrome',
    headless: true,
    viewport: { width: 1600, height: 900 },
    launchOptions: {
      args: [
        '--use-angle=swiftshader',
        '--enable-unsafe-swiftshader',
        '--ignore-gpu-blocklist',
        '--disable-background-timer-throttling',
        '--disable-renderer-backgrounding',
        '--disable-backgrounding-occluded-windows',
      ],
    },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: `npx vite --host 127.0.0.1 --port ${PORT} --strictPort`,
    url: `http://127.0.0.1:${PORT}/api/director/health`,
    reuseExistingServer: false,
    timeout: 120_000,
    stdout: 'pipe',
    env: {
      DIRECTOR_MODE: 'recorded',
      GEMINI_API_KEY: '',
      DIRECTOR_RECORDED_LATENCY_MS: '1500',
      VITE_CONFIG_NATIVE_IGNORE_WARNING: 'true',
      DIRECTOR_MORPH: '1',
      VITE_DIRECTOR_MORPH: '1',
    },
  },
});
