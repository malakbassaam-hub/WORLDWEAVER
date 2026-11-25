#!/usr/bin/env node
/**
 * Captures real rendered screenshots of /photoreal.html (headless Chrome).
 *   node scripts/capture-photoreal.mjs [--sizes 1920x1080,1366x768] [--views opening,street] [--gpu]
 * Default uses SwiftShader (software WebGL); --gpu asks Chrome for the hardware GPU.
 * Writes test-results/photoreal/<view>-<w>x<h>.png and metrics.json. Port 5205.
 */
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const sizes = arg('sizes', '1920x1080').split(',').map((s) => s.split('x').map(Number));
const views = arg('views', 'opening,street,bridge,waterfall,balcony,flowers,aerial').split(',');
const gpu = process.argv.includes('--gpu');
const lite = process.argv.includes('--lite');
const LOAD_TIMEOUT_MS = Number(arg('timeout', '420')) * 1000;
const extraQuery = arg('query', '');
const prefix = (lite ? 'lite-' : '') + (extraQuery ? `${extraQuery.replace(/[^a-z0-9]+/gi, '-')}-` : '');
const FRAMES = Number(arg('frames', '60'));
const STEP_TIMEOUT_MS = Number(arg('step-timeout', '240')) * 1000;
const PORT = 5205;
const out = 'test-results/photoreal';
mkdirSync(out, { recursive: true });

const vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'], { env: { ...process.env, DIRECTOR_MODE: 'recorded', GEMINI_API_KEY: '' }, stdio: ['ignore', 'pipe', 'pipe'] });
await new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('vite did not start')), 60000);
  vite.stdout.on('data', (d) => {
    if (String(d).includes(String(PORT))) {
      clearTimeout(timer);
      resolve();
    }
  });
});

// Headless Chrome uses the hardware GPU by default (verified by scripts/gpu-probe.mjs:
// "ANGLE (Intel, Intel(R) UHD Graphics ... D3D11)"). --software forces SwiftShader.
const software = process.argv.includes('--software');
void gpu;
const args = software ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] : ['--use-angle=d3d11', '--ignore-gpu-blocklist'];
// Lean Chrome: the machine runs near its Windows commit limit (measured 28.9 of
// 31.7 GB committed by other applications), where VirtualAlloc fails.
const lean = ['--renderer-process-limit=1', '--disable-extensions', '--disable-gpu-shader-disk-cache', '--disk-cache-size=1', '--disable-features=Translate,OptimizationHints,MediaRouter', '--no-first-run'];
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: [...args, ...lean, '--disable-background-timer-throttling', '--disable-renderer-backgrounding'] });
const metrics = { when: new Date().toISOString(), runs: [] };
try {
  for (const [w, h] of sizes) {
    const page = await browser.newPage({ viewport: { width: w, height: h } });
    const errors = [];
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 300)));
    page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
    page.on('response', (r) => r.status() >= 400 && errors.push(`HTTP ${r.status()} ${r.url().replace(`http://127.0.0.1:${PORT}`, '')}`));
    await page.goto(`http://127.0.0.1:${PORT}/photoreal.html?nointro${lite ? '&lite' : ''}${extraQuery ? `&${extraQuery}` : ''}`, { waitUntil: 'load', timeout: 120000 });
    // Poll with progress so a slow load is visible instead of looking like a hang.
    const deadline = Date.now() + LOAD_TIMEOUT_MS;
    let lastStatus = '';
    for (;;) {
      const s = await page.evaluate(() => ({ ready: Boolean(window.__photoreal?.ready), error: window.__photoreal?.error ?? null, status: document.getElementById('status')?.textContent ?? '' }));
      if (s.status !== lastStatus) {
        console.log(`  [${Math.round((Date.now() - (deadline - LOAD_TIMEOUT_MS)) / 1000)}s] ${s.status}`);
        lastStatus = s.status;
      }
      if (s.ready || s.error) break;
      if (Date.now() > deadline) throw new Error(`Scene not ready after ${LOAD_TIMEOUT_MS / 1000} s; last status: ${s.status}; console errors: ${errors.slice(0, 3).join(' | ')}`);
      await page.waitForTimeout(2000);
    }
    const state = await page.evaluate(() => ({ error: window.__photoreal.error, loadMs: window.__photoreal.loadMs, gpu: window.__photoreal.gpu }));
    if (state.error) throw new Error(state.error);
    await page.evaluate(() => document.body.classList.add('shot'));
    const run = { size: `${w}x${h}`, ...state, views: {}, errors };
    for (const v of views) {
      await page.evaluate((name) => window.__photoreal.views[name](), v);
      // Settle and measure over real frames; on SwiftShader one frame can take many seconds
      // (river reflection + refraction passes, 4096 shadow map), so the count is small.
      const t1 = Date.now();
      const fs = await Promise.race([
        page.evaluate((n) => window.__photoreal.frameStats(n), FRAMES),
        new Promise((_, reject) => setTimeout(() => reject(new Error(`${v}: ${FRAMES} frames took longer than ${STEP_TIMEOUT_MS / 1000} s`)), STEP_TIMEOUT_MS)),
      ]);
      console.log(`  ${v}: ${FRAMES} frames in ${((Date.now() - t1) / 1000).toFixed(1)} s`);
      const info = await page.evaluate(() => window.__photoreal.info());
      // Canvas readback of a freshly rendered frame (see window.__photoreal.snapshot).
      const lost = await page.evaluate(() => window.__photoreal.contextLost ?? 0);
      if (lost) throw new Error(`${v}: WebGL context was lost ${lost} time(s) (GPU reset); frame figures and screenshot would be invalid`);
      const dataUrl = await page.evaluate(() => window.__photoreal.snapshot());
      writeFileSync(`${out}/${prefix}${v}-${w}x${h}.png`, Buffer.from(dataUrl.split(',')[1], 'base64'));
      run.views[v] = { ...fs, ...info };
      console.log(`${w}x${h} ${v}: ${fs.avgMs} ms/frame, ${info.calls} calls, ${info.triangles} tris`);
    }
    run.objects = await page.evaluate(() => window.__photoreal.objects());
    metrics.runs.push(run);
    await page.close();
  }
} finally {
  await browser.close();
  vite.kill();
  writeFileSync(`${out}/${prefix}metrics.json`, JSON.stringify(metrics, null, 2));
}
