#!/usr/bin/env node
/** Which WebGL renderer does headless Chrome get with each flag set? (no server needed) */
import { chromium } from '@playwright/test';

const SETS = {
  default: [],
  d3d11: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'],
  gl: ['--use-angle=gl', '--enable-gpu', '--ignore-gpu-blocklist'],
  swiftshader: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
};
for (const [name, args] of Object.entries(SETS)) {
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args });
  try {
    const page = await browser.newPage();
    const r = await page.evaluate(() => {
      const c = document.createElement('canvas');
      const gl = c.getContext('webgl2');
      if (!gl) return 'no webgl2';
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      return String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
    });
    console.log(`${name}: ${r}`);
  } catch (e) {
    console.log(`${name}: ERROR ${String(e).slice(0, 120)}`);
  } finally {
    await browser.close();
  }
}
