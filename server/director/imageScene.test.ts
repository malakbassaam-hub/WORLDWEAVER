/**
 * /api/director/image-scene over real HTTP with ONLY the upstream Gemini call mocked.
 * Mirrors scene.test.ts's pattern exactly: no real key, no network, real server, real client.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { requestAiImageScene } from '../../src/scenekit/aiClient';
import { readConfig, type ConfigOverrides } from './config';
import { createDirectorServer, type RunningServer } from './index';
import type { FetchLike } from './gemini';
import { buildImageSceneSystemInstruction, IMAGE_SCENE_PATH } from './imageScene';

const FAKE_KEY = 'test-only-fake-gemini-key-do-not-use-000';
const servers: RunningServer[] = [];
afterEach(async () => {
  while (servers.length) await servers.pop()!.close();
});

const geminiOk = (text: string) => ({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text }] } }], modelVersion: 'gemini-3.5-flash-lite-001' });
function mockGemini(responder: () => { status?: number; body: unknown }) {
  const bodies: string[] = [];
  const impl: FetchLike = async (_url, init) => {
    bodies.push(init.body);
    const r = responder();
    const status = r.status ?? 200;
    return { ok: status >= 200 && status < 300, status, headers: { get: () => null }, text: async () => JSON.stringify(r.body) };
  };
  return { impl, bodies };
}
async function start(env: Record<string, string | undefined>, fetchImpl?: FetchLike, overrides: ConfigOverrides = {}) {
  const config = readConfig(env, { minIntervalMs: 0, recordedLatencyMs: 0, ...overrides });
  const s = await createDirectorServer({ config, sleep: async () => {}, ...(fetchImpl ? { fetchImpl } : {}) });
  servers.push(s);
  return s;
}
const LIVE = { GEMINI_API_KEY: FAKE_KEY, DIRECTOR_MODE: 'live' };
// A tiny, syntactically valid 1x1 PNG, base64, well under every size limit -- the real image
// bytes do not matter to these tests (Gemini's vision processing itself needs a live key to
// exercise; this only verifies the proxy's own request/response plumbing).
const TINY_PNG_B64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

const PLAN = {
  title: 'Hand-drawn castle',
  summary: 'A castle on a hill, interpreted from a child\'s drawing.',
  kind: 'interior',
  timeOfDay: 'day',
  weather: 'clear',
  accessible: false,
  buildings: [],
  streetItems: [],
  gardens: [],
  rooms: [{ type: 'lobby', label: 'Great hall', width: 8, depth: 6, openToPrevious: false, items: [{ assetId: 'museum-bench', count: 2 }] }],
  unsupported: ['The drawing\'s crayon texture could not be reproduced exactly.'],
};

describe('POST /api/director/image-scene (live, upstream mocked)', () => {
  it('sends the image as inlineData alongside text, and turns the response into a validated plan', async () => {
    const gemini = mockGemini(() => ({ body: geminiOk(JSON.stringify(PLAN)) }));
    const s = await start(LIVE, gemini.impl);
    const run = await requestAiImageScene({ mimeType: 'image/png', data: TINY_PNG_B64 }, 'a castle on a hill', {
      fetchImpl: (input, init) => fetch(`${s.url}${input}`, init),
    });
    expect(run.ok).toBe(true);
    if (!run.ok) return;
    expect(run.model).toBe('gemini-3.5-flash-lite-001');
    const sent = JSON.parse(gemini.bodies[0]!);
    expect(sent.systemInstruction.parts[0].text).toBe(buildImageSceneSystemInstruction(true));
    expect(sent.contents[0].parts).toHaveLength(2);
    expect(JSON.parse(sent.contents[0].parts[0].text)).toEqual({ instruction: 'a castle on a hill' });
    expect(sent.contents[0].parts[1]).toEqual({ inlineData: { mimeType: 'image/png', data: TINY_PNG_B64 } });
    expect(JSON.stringify(run)).not.toContain(FAKE_KEY);
  });

  it('an image with no accompanying text still sends a valid request (instruction: null)', async () => {
    const gemini = mockGemini(() => ({ body: geminiOk(JSON.stringify(PLAN)) }));
    const s = await start(LIVE, gemini.impl);
    const run = await requestAiImageScene({ mimeType: 'image/jpeg', data: TINY_PNG_B64 }, '', { fetchImpl: (input, init) => fetch(`${s.url}${input}`, init) });
    expect(run.ok).toBe(true);
    const sent = JSON.parse(gemini.bodies[0]!);
    expect(JSON.parse(sent.contents[0].parts[0].text)).toEqual({ instruction: null });
    expect(sent.systemInstruction.parts[0].text).toBe(buildImageSceneSystemInstruction(false));
  });

  it('a malformed plan (no rooms, no buildings) is reported as a clean validation failure', async () => {
    const empty = { ...PLAN, rooms: [] };
    const s = await start(LIVE, mockGemini(() => ({ body: geminiOk(JSON.stringify(empty)) })).impl);
    const run = await requestAiImageScene({ mimeType: 'image/png', data: TINY_PNG_B64 }, '', { fetchImpl: (input, init) => fetch(`${s.url}${input}`, init) });
    expect(run.ok).toBe(false);
    if (run.ok) return;
    expect(run.code).toBe('INVALID_INTERPRETATION');
    expect(run.issues.join(' ')).toMatch(/at least one valid room/);
  });
});

describe('POST /api/director/image-scene (not live)', () => {
  it('recorded mode answers NOT_LIVE and never calls upstream', async () => {
    const gemini = mockGemini(() => ({ body: geminiOk(JSON.stringify(PLAN)) }));
    const s = await start({ DIRECTOR_MODE: 'recorded', GEMINI_API_KEY: FAKE_KEY }, gemini.impl);
    const res = await fetch(`${s.url}${IMAGE_SCENE_PATH}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ image: { mimeType: 'image/png', data: TINY_PNG_B64 } }) });
    expect(res.status).toBe(503);
    expect(((await res.json()) as { code: string }).code).toBe('NOT_LIVE');
    expect(gemini.bodies).toHaveLength(0);
  });

  it('rejects non-POST, malformed bodies, missing images, oversized images and wrong mime types', async () => {
    const s = await start(LIVE, mockGemini(() => ({ body: {} })).impl);
    expect((await fetch(`${s.url}${IMAGE_SCENE_PATH}`)).status).toBe(405);
    const noImage = await fetch(`${s.url}${IMAGE_SCENE_PATH}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ prompt: 'x' }) });
    expect(noImage.status).toBe(400);
    const badMime = await fetch(`${s.url}${IMAGE_SCENE_PATH}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ image: { mimeType: 'image/gif', data: TINY_PNG_B64 } }) });
    expect(badMime.status).toBe(400);
    const notBase64 = await fetch(`${s.url}${IMAGE_SCENE_PATH}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ image: { mimeType: 'image/png', data: 'not-base64!!' } }) });
    expect(notBase64.status).toBe(400);
    const oversized = await fetch(`${s.url}${IMAGE_SCENE_PATH}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ image: { mimeType: 'image/png', data: 'A'.repeat(3_000_000) } }) });
    expect(oversized.status).toBe(400);
  });
});
