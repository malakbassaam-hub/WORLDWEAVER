/**
 * /api/director/scene over real HTTP with ONLY the upstream Gemini call mocked,
 * plus the browser model (`runSceneAi`) on top of it. No real key, no network.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { requestAiScene } from '../../src/scenekit/aiClient';
import { runSceneAi } from '../../src/ui/sceneModel';
import { readConfig, type ConfigOverrides } from './config';
import { createDirectorServer, type RunningServer } from './index';
import type { FetchLike } from './gemini';
import { buildSceneSystemInstruction, SCENE_PATH } from './scene';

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
const interpretVia = (s: RunningServer) => (prompt: string, signal: AbortSignal) => requestAiScene(prompt, { signal, fetchImpl: (input, init) => fetch(`${s.url}${input}`, init) });
const PROMPT = 'Create a realistic modern residential neighborhood with varied buildings, streets, trees, and public gardens.';

const PLAN = {
  title: 'Maple Court',
  summary: 'A quiet residential neighborhood.',
  kind: 'neighborhood',
  timeOfDay: 'day',
  weather: 'clear',
  accessible: false,
  buildings: [{ assetId: 'house-gable', count: 5 }, { assetId: 'townhouse', count: 4 }, { assetId: 'house-modern', count: 3 }],
  streetItems: [{ assetId: 'tree-broadleaf', count: 30 }, { assetId: 'street-lamp', count: 10 }, { assetId: 'car-parked', count: 6 }],
  gardens: [{ name: 'Maple Park', items: [{ assetId: 'bench', count: 6 }, { assetId: 'tree-broadleaf', count: 8 }, { assetId: 'flowers', count: 20 }] }],
  unsupported: ['A fountain was requested but is not in the catalog.'],
};

describe('POST /api/director/scene (live, upstream mocked)', () => {
  it('turns a Gemini plan into a built, AI-labelled scene; the key never leaves the server', async () => {
    const gemini = mockGemini(() => ({ body: geminiOk(JSON.stringify(PLAN)) }));
    const s = await start(LIVE, gemini.impl);
    const run = await runSceneAi(PROMPT, '', interpretVia(s), new AbortController().signal, -17);
    expect(run.status.state).toBe('ai-success');
    expect(run.view.state).toBe('ready');
    if (run.view.state !== 'ready') return;
    expect(run.view.aiInference).toBe(true);
    expect(run.view.label).toMatch(/Gemini/);
    expect(run.view.warnings.join(' ')).toMatch(/fountain/i);
    expect(run.buildable?.world.order.length).toBeGreaterThan(60);
    const sent = JSON.parse(gemini.bodies[0]!);
    expect(sent.systemInstruction.parts[0].text).toBe(buildSceneSystemInstruction(PROMPT));
    expect(sent.systemInstruction.parts[0].text).toContain('house-modern');
    expect(JSON.parse(sent.contents[0].parts[0].text)).toEqual({ request: PROMPT });
    expect(JSON.stringify(run)).not.toContain(FAKE_KEY);
  });

  it('drops catalog-unknown assets with a warning instead of building them', async () => {
    const bad = { ...PLAN, buildings: [{ assetId: 'house-gable', count: 4 }, { assetId: 'skyscraper', count: 2 }] };
    const s = await start(LIVE, mockGemini(() => ({ body: geminiOk(JSON.stringify(bad)) })).impl);
    const run = await runSceneAi(PROMPT, '', interpretVia(s), new AbortController().signal, -17);
    expect(run.status.state).toBe('ai-success');
    if (run.view.state !== 'ready') throw new Error('not ready');
    expect(run.view.warnings.join(' ')).toMatch(/skyscraper/);
  });

  it('a plan with nothing buildable is a validation failure, shown as deterministic fallback', async () => {
    const empty = { ...PLAN, buildings: [{ assetId: 'ufo', count: 1 }], streetItems: [], gardens: [] };
    const s = await start(LIVE, mockGemini(() => ({ body: geminiOk(JSON.stringify(empty)) })).impl);
    const run = await runSceneAi(PROMPT, '', interpretVia(s), new AbortController().signal, -17);
    expect(run.status.state).toBe('validation-failure');
    if (run.view.state !== 'ready') throw new Error('not ready');
    expect(run.view.aiInference).toBe(false);
    expect(run.view.label).toMatch(/not AI/);
  });

  it('regression (live incident, 2026-11-27): an interior plan response with "rooms" OMITTED is a validation failure with a clear reason, not a silent/opaque one; SCENE_RESPONSE_SCHEMA now requires "rooms" so Gemini cannot produce this shape at all going forward, but parseScenePlan\'s own strict rejection must still hold if it ever does', async () => {
    const familyHomePrompt =
      'Create an elegant modern family home with three bedrooms, a spacious open-plan living room and kitchen, two bathrooms, large windows, warm natural lighting, wooden floors, cream walls, realistic furniture, indoor plants, and clear walkable pathways. Make the interior cohesive, welcoming, and visually refined.';
    const noRoomsResponse = {
      title: 'Modern family home',
      summary: 'An elegant modern family home with warm natural light.',
      kind: 'interior',
      timeOfDay: 'day',
      weather: 'clear',
      accessible: false,
      style: { building: 'home', glazing: 'large', lighting: 'warm', wallColor: 'cream', floor: 'oak' },
      // "rooms" is not present at all: the exact shape the schema previously permitted and that
      // caused the live "Gemini's scene plan failed validation" error with no usable detail.
    };
    const s = await start(LIVE, mockGemini(() => ({ body: geminiOk(JSON.stringify(noRoomsResponse)) })).impl);
    const run = await runSceneAi(familyHomePrompt, '', interpretVia(s), new AbortController().signal, -17);
    expect(run.status.state).toBe('validation-failure');
    if (run.status.state === 'validation-failure') {
      expect(run.status.issues.join(' ')).toMatch(/at least one valid room/);
    }
    if (run.view.state !== 'ready') throw new Error('not ready');
    expect(run.view.aiInference).toBe(false);
    expect(run.view.label).toMatch(/not AI/);
  });

  it('a persistent 503 is an api-error with Google\'s reason and a NOT-AI fallback (never ai-success)', async () => {
    const gemini = mockGemini(() => ({ status: 503, body: { error: { code: 503, status: 'UNAVAILABLE', message: 'The model is overloaded.' } } }));
    const s = await start(LIVE, gemini.impl);
    const run = await runSceneAi(PROMPT, '', interpretVia(s), new AbortController().signal, -17);
    expect(gemini.bodies).toHaveLength(3);
    expect(run.status.state).toBe('api-error');
    if (run.status.state === 'api-error') expect(run.status.message).toMatch(/3 attempts.*overloaded.*not AI/s);
    if (run.view.state !== 'ready') throw new Error('not ready');
    expect(run.view.aiInference).toBe(false);
  });

  it('a transient 503 followed by success is a real AI result', async () => {
    let n = 0;
    const gemini = mockGemini(() => (++n === 1 ? { status: 503, body: { error: { status: 'UNAVAILABLE', message: 'busy' } } } : { body: geminiOk(JSON.stringify(PLAN)) }));
    const s = await start(LIVE, gemini.impl);
    const run = await runSceneAi(PROMPT, '', interpretVia(s), new AbortController().signal, -17);
    expect(gemini.bodies).toHaveLength(2);
    expect(run.status.state).toBe('ai-success');
  });
});

describe('POST /api/director/scene (not live)', () => {
  it('recorded mode answers NOT_LIVE, never calls upstream, and the UI labels the keyword plan as not AI', async () => {
    const gemini = mockGemini(() => ({ body: geminiOk(JSON.stringify(PLAN)) }));
    const s = await start({ DIRECTOR_MODE: 'recorded', GEMINI_API_KEY: FAKE_KEY }, gemini.impl);
    const res = await fetch(`${s.url}${SCENE_PATH}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ prompt: PROMPT }) });
    expect(res.status).toBe(503);
    expect(((await res.json()) as { code: string }).code).toBe('NOT_LIVE');
    const run = await runSceneAi(PROMPT, '', interpretVia(s), new AbortController().signal, -17);
    expect(run.status.state).toBe('fallback');
    if (run.view.state !== 'ready') throw new Error('not ready');
    expect(run.view.aiInference).toBe(false);
    expect(gemini.bodies).toHaveLength(0);
  });
  it('rejects non-POST and malformed bodies', async () => {
    const s = await start(LIVE, mockGemini(() => ({ body: {} })).impl);
    expect((await fetch(`${s.url}${SCENE_PATH}`)).status).toBe(405);
    const bad = await fetch(`${s.url}${SCENE_PATH}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ prompt: '' }) });
    expect(bad.status).toBe(400);
  });
});
