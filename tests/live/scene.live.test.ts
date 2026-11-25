/**
 * LIVE Gemini check for realistic scene generation (acceptance scenario A).
 *
 *   $env:SCENE_LIVE = '1'; npm run test:live -- tests/live/scene.live.test.ts
 *
 * Needs GEMINI_API_KEY in YOUR terminal (never paste it into chat or a file).
 * Uses the real proxy in LIVE mode, the real browser client and model, and the
 * deterministic layout. Hard cap: at most 3 upstream attempts (one prompt plus
 * the server's bounded retry for transient 5xx). Only a real Gemini answer
 * counts: any fallback fails the test. Without a key it is reported BLOCKED
 * and makes no call. Result: test-results/live-scene.json (no key, no prompt text
 * beyond the fixed scenario prompt).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { afterAll, describe, expect, it } from 'vitest';
import { requestAiScene } from '../../src/scenekit/aiClient';
import { runSceneAi } from '../../src/ui/sceneModel';
import { createDirectorServer, readConfig, type RunningServer } from '../../server/director/index';
import type { FetchLike } from '../../server/director/gemini';

const KEY_PRESENT = Boolean(process.env.GEMINI_API_KEY?.trim());
const PROMPT = 'Create a realistic modern residential neighborhood with varied buildings, streets, trees, and public gardens.';
let upstream = 0;
const capped: FetchLike = (input, init) => {
  if (upstream >= 3) return Promise.reject(new Error('live attempt cap reached'));
  upstream += 1;
  return fetch(input, init) as unknown as ReturnType<FetchLike>;
};
let report: Record<string, unknown> = { scenario: 'A', status: KEY_PRESENT ? 'NOT RUN' : 'BLOCKED', reason: KEY_PRESENT ? undefined : 'GEMINI_API_KEY is not set in this terminal; no call was made.' };
afterAll(() => {
  mkdirSync('test-results', { recursive: true });
  writeFileSync('test-results/live-scene.json', JSON.stringify({ ...report, upstreamAttempts: upstream }, null, 2));
});

describe.skipIf(!KEY_PRESENT)('live scene planning (scenario A)', () => {
  it('Gemini plans a neighborhood from the catalog and the layout builds', async () => {
    const config = readConfig({ ...process.env, DIRECTOR_MODE: 'live' } as Record<string, string | undefined>);
    const server: RunningServer = await createDirectorServer({ config, fetchImpl: capped });
    try {
      const run = await runSceneAi(PROMPT, '', (p, s) => requestAiScene(p, { signal: s, fetchImpl: (i, init) => fetch(`${server.url}${i}`, init) }), new AbortController().signal, -17);
      report = {
        scenario: 'A',
        status: run.status.state === 'ai-success' ? 'PASS' : 'FAIL',
        aiState: run.status.state,
        message: 'message' in run.status ? run.status.message : undefined,
        view: run.view.state === 'ready' ? { title: run.view.title, kind: run.view.kind, aiInference: run.view.aiInference, objects: run.view.objectCount, contents: run.view.contents, warnings: run.view.warnings } : run.view,
      };
      expect(run.status.state).toBe('ai-success');
      expect(run.view.state === 'ready' && run.view.aiInference).toBe(true);
      expect(run.view.state === 'ready' && run.view.kind).toBe('neighborhood');
      expect(run.buildable?.world.order.length).toBeGreaterThan(80);
    } finally {
      await server.close();
    }
  }, 120_000);
});

describe.skipIf(KEY_PRESENT)('live scene planning without a key', () => {
  it('is BLOCKED and makes no call', () => {
    expect(upstream).toBe(0);
  });
});
