/**
 * LIVE Gemini check for image-guided scene planning (/api/director/image-scene).
 *
 *   npm run test:live -- tests/live/imageScene.live.test.ts
 *
 * Requires GEMINI_API_KEY in the owner's PowerShell session (never in chat or files).
 * Hard cap: at most 3 upstream attempts. Without a key, reports BLOCKED and makes 0 calls.
 * Result written to test-results/live-image-scene.json (never logs keys).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { afterAll, describe, expect, it } from 'vitest';
import { requestAiImageScene } from '../../src/scenekit/aiClient';
import { runSceneFromImage } from '../../src/ui/sceneModel';
import { createDirectorServer, readConfig, type RunningServer } from '../../server/director/index';
import type { FetchLike } from '../../server/director/gemini';

const KEY_PRESENT = Boolean(process.env.GEMINI_API_KEY?.trim());
// Minimal 16x16 valid PNG for live vision plumbing verification.
const SAMPLE_PNG_B64 =
  'iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAH0lEQVR42mP8z8BQz0BAwMDAxEA0Ghg1YNSAUQMwAgC8TwH/mL+nYQAAAABJRU5ErkJggg==';

let upstream = 0;
const capped: FetchLike = (input, init) => {
  if (upstream >= 3) return Promise.reject(new Error('live attempt cap reached'));
  upstream += 1;
  return fetch(input, init) as unknown as ReturnType<FetchLike>;
};

let report: Record<string, unknown> = {
  scenario: 'image-scene',
  status: KEY_PRESENT ? 'NOT RUN' : 'BLOCKED',
  reason: KEY_PRESENT ? undefined : 'GEMINI_API_KEY is not set in this terminal; no call was made.',
};

afterAll(() => {
  mkdirSync('test-results', { recursive: true });
  writeFileSync('test-results/live-image-scene.json', JSON.stringify({ ...report, upstreamAttempts: upstream }, null, 2));
});

describe.skipIf(!KEY_PRESENT)('live image-guided scene planning', () => {
  it('Gemini interprets an uploaded image + prompt into a valid buildable ScenePlan', async () => {
    const config = readConfig({ ...process.env, DIRECTOR_MODE: 'live' } as Record<string, string | undefined>);
    const server: RunningServer = await createDirectorServer({ config, fetchImpl: capped });
    try {
      const run = await runSceneFromImage(
        { mimeType: 'image/png', data: SAMPLE_PNG_B64 },
        'A warm cosy living room inspired by this colour sketch.',
        (img, p, s) => requestAiImageScene(img, p, { signal: s, fetchImpl: (i, init) => fetch(`${server.url}${i}`, init) }),
        new AbortController().signal,
        -17,
      );
      report = {
        scenario: 'image-scene',
        status: run.status.state === 'ai-success' ? 'PASS' : 'FAIL',
        aiState: run.status.state,
        message: 'message' in run.status ? run.status.message : undefined,
        view:
          run.view.state === 'ready'
            ? { title: run.view.title, kind: run.view.kind, aiInference: run.view.aiInference, objects: run.view.objectCount, warnings: run.view.warnings }
            : run.view,
      };
      expect(run.status.state).toBe('ai-success');
      expect(run.view.state === 'ready' && run.view.aiInference).toBe(true);
      expect(run.buildable?.world.order.length).toBeGreaterThan(5);
    } finally {
      await server.close();
    }
  }, 120_000);
});

describe.skipIf(KEY_PRESENT)('live image-guided scene planning without a key', () => {
  it('is BLOCKED and makes no call', () => {
    expect(upstream).toBe(0);
  });
});
