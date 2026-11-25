#!/usr/bin/env node
/** One-shot render-cost profile of /photoreal.html (headless Chrome). Port 5205. */
import { spawn } from 'node:child_process';
import { chromium } from '@playwright/test';

const lite = process.argv.includes('--lite');
const gpu = process.argv.includes('--gpu');
const [w, h] = (process.argv[process.argv.indexOf('--size') + 1] || '1366x768').split('x').map(Number);
const PORT = 5205;
const vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'], { env: { ...process.env, DIRECTOR_MODE: 'recorded', GEMINI_API_KEY: '' }, stdio: ['ignore', 'pipe', 'pipe'] });
await new Promise((resolve, reject) => {
  const t = setTimeout(() => reject(new Error('vite did not start')), 60000);
  vite.stdout.on('data', (d) => String(d).includes(String(PORT)) && (clearTimeout(t), resolve()));
});
// Hardware GPU by default (see gpu-probe.mjs); --software for SwiftShader.
void gpu;
const args = process.argv.includes('--software') ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] : ['--use-angle=d3d11', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ channel: 'chrome', headless: true, args });
try {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  page.on('pageerror', (e) => console.log('pageerror', String(e).slice(0, 200)));
  // Stop the page's own render loop so only the profiled renders run.
  await page.addInitScript(() => {
    window.__noLoop = true;
  });
  const density = process.argv.includes('--density') ? process.argv[process.argv.indexOf('--density') + 1] : null;
  page.on('crash', () => console.log('PAGE CRASHED'));
  await page.goto(`http://127.0.0.1:${PORT}/photoreal.html?nointro${lite ? '&lite' : ''}${density ? `&density=${density}` : ''}`, { timeout: 120000 });
  await page.waitForFunction(() => window.__photoreal?.ready || window.__photoreal?.error, null, { timeout: 300000, polling: 2000 });
  const pre = await page.evaluate(() => ({ heapMB: Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1048576), loadMs: window.__photoreal.loadMs, phases: window.__photoreal.phases, batch: window.__photoreal.batch, error: window.__photoreal.error }));
  console.log('ready', JSON.stringify(pre));
  const r = await page.evaluate(() => ({ gpu: window.__photoreal.gpu, profile: window.__photoreal.profile(), info: window.__photoreal.info(), heapMB: Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1048576) }));
  console.log(JSON.stringify(r, null, 2));
} finally {
  await browser.close();
  vite.kill();
}
