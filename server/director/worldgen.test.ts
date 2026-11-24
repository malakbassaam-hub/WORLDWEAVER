/**
 * /api/director/worldgen over real HTTP, with ONLY the upstream Gemini call
 * mocked. The chain tests then run the real browser client, browser-side
 * validation, both planners, blueprint validation and scene creation on the
 * proxy's answer. No test here calls the real Gemini API.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { serializeWorld } from '../../src/persistence/saveFile';
import { runAiGeneration } from '../../src/ui/worldgenModel';
import { requestAiInterpretation } from '../../src/worldgen/aiClient';
import { buildGeneratedWorld } from '../../src/worldgen/session';
import { validateBlueprint } from '../../src/worldgen/validate';
import { readConfig, type ConfigOverrides } from './config';
import type { FetchLike } from './gemini';
import type { DirectorLogger } from './handler';
import { createDirectorServer, type RunningServer } from './index';
import { WORLDGEN_PATH, WORLDGEN_SYSTEM_INSTRUCTION } from './worldgen';

const FAKE_KEY = 'test-only-fake-gemini-key-do-not-use-000';
const SEA = -17;

const servers: RunningServer[] = [];
afterEach(async () => {
  while (servers.length) await servers.pop()!.close();
});

interface Call {
  url: string;
  headers: Record<string, string>;
  body: string;
}

/** A Gemini generateContent response carrying `text` as the model output. */
const geminiOk = (text: string) => ({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text }] } }], modelVersion: 'gemini-3.5-flash-lite-001' });

function mockGemini(responder: (call: Call) => { status?: number; body: unknown; headers?: Record<string, string> }) {
  const calls: Call[] = [];
  const impl: FetchLike = async (url, init) => {
    const call = { url, headers: init.headers, body: init.body };
    calls.push(call);
    const r = responder(call);
    const status = r.status ?? 200;
    return {
      ok: status >= 200 && status < 300,
      status,
      headers: { get: (n: string) => r.headers?.[n.toLowerCase()] ?? null },
      text: async () => (typeof r.body === 'string' ? r.body : JSON.stringify(r.body)),
    };
  };
  return { impl, calls };
}

async function start(env: Record<string, string | undefined>, opts: { fetchImpl?: FetchLike; overrides?: ConfigOverrides; logger?: DirectorLogger } = {}) {
  const config = readConfig(env, { minIntervalMs: 0, recordedLatencyMs: 0, ...opts.overrides });
  // Retry backoff never really waits in tests.
  const s = await createDirectorServer({ config, sleep: async () => {}, ...(opts.fetchImpl ? { fetchImpl: opts.fetchImpl } : {}), ...(opts.logger ? { logger: opts.logger } : {}) });
  servers.push(s);
  return s;
}

const LIVE = { GEMINI_API_KEY: FAKE_KEY, DIRECTOR_MODE: 'live' };

/** The browser client, pointed at the test server instead of the page origin. */
const clientFor = (s: RunningServer) => (prompt: string, signal: AbortSignal) =>
  requestAiInterpretation(prompt, { signal, fetchImpl: (input, init) => fetch(`${s.url}${input}`, init) });

/** The proxy's JSON envelope, typed for assertions. */
const bodyOf = async (res: Response) => (await res.json()) as { code?: string; issues?: unknown[]; interpretation?: unknown; retryAfterSec?: number };

const post = (s: RunningServer, body: unknown, headers: Record<string, string> = {}) =>
  fetch(`${s.url}${WORLDGEN_PATH}`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });

const COASTAL = {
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

describe('POST /api/director/worldgen (live, upstream mocked)', () => {
  it('returns a validated interpretation; the key travels only in the header', async () => {
    const gemini = mockGemini(() => ({ body: geminiOk(JSON.stringify(COASTAL)) }));
    const lines: string[] = [];
    const s = await start(LIVE, { fetchImpl: gemini.impl, logger: { info: (r) => lines.push(JSON.stringify(r)) } });
    const prompt = 'A misty coastal village with a lighthouse, a river, a waterfall and a bridge at sunset';
    const res = await post(s, { prompt });
    const text = await res.text();
    expect(res.status).toBe(200);
    const json = JSON.parse(text);
    expect(json).toMatchObject({ ok: true, mode: 'live', model: 'gemini-3.5-flash-lite-001', interpretation: { biome: 'coastal' } });

    expect(gemini.calls).toHaveLength(1);
    const call = gemini.calls[0]!;
    expect(call.url).toMatch(/\/models\/gemini-3\.5-flash-lite:generateContent$/);
    expect(call.url).not.toContain(FAKE_KEY);
    expect(call.headers['x-goog-api-key']).toBe(FAKE_KEY);
    const sent = JSON.parse(call.body);
    expect(sent.systemInstruction.parts[0].text).toBe(WORLDGEN_SYSTEM_INSTRUCTION);
    // The user's words are data in the user turn, never part of the system instruction.
    expect(JSON.parse(sent.contents[0].parts[0].text)).toEqual({ request: prompt });
    expect(sent.systemInstruction.parts[0].text).not.toContain('misty');
    expect(sent.generationConfig.responseMimeType).toBe('application/json');
    expect(sent.generationConfig.responseSchema.properties.biome.enum).toContain('coastal');

    expect(text).not.toContain(FAKE_KEY);
    expect(lines.join('\n')).not.toContain(FAKE_KEY);
    expect(lines.join('\n')).not.toContain('misty'); // logs carry no prompt text
  });

  it('rejects invalid model output with INVALID_INTERPRETATION and its issues', async () => {
    for (const bad of [JSON.stringify({ ...COASTAL, biome: 'lava' }), JSON.stringify({ ...COASTAL, exec: 'rm -rf /' }), 'not json at all']) {
      const s = await start(LIVE, { fetchImpl: mockGemini(() => ({ body: geminiOk(bad) })).impl });
      const res = await post(s, { prompt: 'a world' });
      expect(res.status).toBe(502);
      const json = await bodyOf(res);
      expect(json.code).toBe('INVALID_INTERPRETATION');
      expect(json.issues?.length).toBeGreaterThan(0);
      expect(json.interpretation).toBeUndefined();
    }
  });

  it('retries a transient 503 and returns sanitized diagnostics when it persists', async () => {
    const gemini = mockGemini(() => ({ status: 503, body: { error: { code: 503, status: 'UNAVAILABLE', message: 'The model is overloaded. Please try again later.' } } }));
    const s = await start(LIVE, { fetchImpl: gemini.impl });
    const res = await post(s, { prompt: 'a world' });
    expect(res.status).toBe(502);
    expect(await res.json()).toMatchObject({ code: 'UPSTREAM', attempts: 3, upstreamStatus: 'UNAVAILABLE', detail: 'The model is overloaded. Please try again later.' });
    expect(gemini.calls).toHaveLength(3);
  });

  it('maps permanent upstream errors (429 quota) without retrying', async () => {
    const gemini = mockGemini(() => ({ status: 429, body: { error: { message: 'quota' } }, headers: { 'retry-after': '12' } }));
    const s = await start(LIVE, { fetchImpl: gemini.impl });
    const res = await post(s, { prompt: 'a world' });
    expect(res.status).toBe(429);
    expect(await res.json()).toMatchObject({ code: 'RATE_LIMITED', retryAfterSec: 12 });
    expect(gemini.calls).toHaveLength(1);
  });

  it('spaces live calls (shared with the Director) and refuses early repeats', async () => {
    const gemini = mockGemini(() => ({ body: geminiOk(JSON.stringify(COASTAL)) }));
    const s = await start(LIVE, { fetchImpl: gemini.impl, overrides: { minIntervalMs: 60_000 } });
    expect((await post(s, { prompt: 'a world' })).status).toBe(200);
    const second = await post(s, { prompt: 'another world' });
    expect(second.status).toBe(429);
    expect((await bodyOf(second)).code).toBe('LOCAL_RATE_LIMITED');
    expect(gemini.calls).toHaveLength(1);
  });
});

describe('POST /api/director/worldgen (not live, or bad requests)', () => {
  it('recorded mode answers NOT_LIVE and never calls upstream', async () => {
    const gemini = mockGemini(() => ({ body: geminiOk(JSON.stringify(COASTAL)) }));
    const s = await start({ DIRECTOR_MODE: 'recorded', GEMINI_API_KEY: FAKE_KEY }, { fetchImpl: gemini.impl });
    const res = await post(s, { prompt: 'a world' });
    expect(res.status).toBe(503);
    expect((await bodyOf(res)).code).toBe('NOT_LIVE');
    expect(gemini.calls).toHaveLength(0);
  });

  it('live mode without a key answers NO_KEY', async () => {
    const s = await start({ DIRECTOR_MODE: 'live' });
    const res = await post(s, { prompt: 'a world' });
    expect((await bodyOf(res)).code).toBe('NO_KEY');
  });

  it.each([
    ['an unknown property', { prompt: 'a', world: {} }],
    ['an empty prompt', { prompt: '   ' }],
    ['a non-text prompt', { prompt: 7 }],
    ['an over-long prompt', { prompt: 'a'.repeat(2001) }],
    ['control characters', { prompt: 'a\u0000b' }],
  ])('refuses %s with BAD_REQUEST', async (_label, body) => {
    const gemini = mockGemini(() => ({ body: geminiOk('{}') }));
    const s = await start(LIVE, { fetchImpl: gemini.impl });
    const res = await post(s, body);
    expect(res.status).toBe(400);
    expect((await bodyOf(res)).code).toBe('BAD_REQUEST');
    expect(gemini.calls).toHaveLength(0);
  });

  it('refuses GET, wrong content type and cross-origin requests', async () => {
    const s = await start(LIVE, { fetchImpl: mockGemini(() => ({ body: geminiOk('{}') })).impl });
    expect((await fetch(`${s.url}${WORLDGEN_PATH}`)).status).toBe(405);
    expect((await fetch(`${s.url}${WORLDGEN_PATH}`, { method: 'POST', headers: { 'content-type': 'text/plain' }, body: '{}' })).status).toBe(415);
    expect((await post(s, { prompt: 'a' }, { origin: 'http://evil.example' })).status).toBe(403);
    expect((await post(s, { prompt: 'a' }, { 'sec-fetch-site': 'cross-site' })).status).toBe(403);
  });
});

describe('Gemini response -> validation -> blueprint -> scene (chain, upstream mocked)', () => {
  it('builds a valid, savable studio world from a Gemini interpretation (English)', async () => {
    const s = await start(LIVE, { fetchImpl: mockGemini(() => ({ body: geminiOk(JSON.stringify(COASTAL)) })).impl });
    const run = await runAiGeneration('A misty coastal village with a lighthouse, a river, a waterfall and a bridge at sunset', '9', clientFor(s), new AbortController().signal);
    expect(run.status).toMatchObject({ state: 'ai-success', model: 'gemini-3.5-flash-lite-001' });
    expect(run.view.state === 'ready' && run.view.aiInference).toBe(true);
    expect(run.buildable.size).toBeGreaterThan(0);
    for (const bp of run.buildable.values()) {
      expect(bp.identity.generator).toMatchObject({ mode: 'provider-assisted', providerId: 'gemini-proxy', aiInference: true });
      expect(bp.theme.biome).toBe('coastal');
      expect(bp.atmosphere.timeOfDay).toBe('sunset');
      expect(bp.requirements.find((r) => r.concept === 'lighthouse')?.source).toBe('provider');
      const report = validateBlueprint(bp);
      expect(report.valid, report.diagnostics.map((d) => d.code).join(',')).toBe(true);
      expect(report.requirements.every((r) => r.satisfied)).toBe(true);
      const world = buildGeneratedWorld(bp, SEA);
      expect(world.ok).toBe(true);
      if (!world.ok) continue;
      expect(world.world.id).toBe(bp.identity.id);
      expect(world.world.order.length).toBe(bp.structures.length + bp.bridges.length + bp.vegetation.length + bp.characters.length);
      expect(serializeWorld(world.world).ok).toBe(true);
    }
  });

  it('uses the detected prompt language for an Arabic prompt, whatever the model claims', async () => {
    const reply = { ...COASTAL, language: 'en', requirements: [{ concept: 'castle', count: 1, matchedText: 'قلعة' }, { concept: 'forest', count: 1 }, { concept: 'river', count: 1 }], biome: 'alpine', theme: 'ancient', timeOfDay: 'dawn', weather: 'clear' };
    const s = await start(LIVE, { fetchImpl: mockGemini(() => ({ body: geminiOk(JSON.stringify(reply)) })).impl });
    const run = await runAiGeneration('قلعة قديمة على جبل مع غابة ونهر', '4', clientFor(s), new AbortController().signal);
    expect(run.status.state).toBe('ai-success');
    const bp = [...run.buildable.values()][0]!;
    expect(bp.identity.language).toBe('ar');
    expect(bp.structures.find((x) => x.structureKind === 'castle')?.name).toMatch(/[\u0600-\u06FF]/);
    expect(buildGeneratedWorld(bp, SEA).ok).toBe(true);
  });

  it('reports prompt words outside the vocabulary on the AI path too (Gemini cannot express them)', async () => {
    const reply = { ...COASTAL, biome: 'arctic', requirements: [{ concept: 'river', count: 1 }, { concept: 'tower', count: 1 }] };
    const s = await start(LIVE, { fetchImpl: mockGemini(() => ({ body: geminiOk(JSON.stringify(reply)) })).impl });
    const run = await runAiGeneration('A frozen volcanic wasteland with a lava river and a watchtower', '3', clientFor(s), new AbortController().signal);
    expect(run.status.state).toBe('ai-success');
    expect(run.view.state === 'ready' && run.view.warnings.some((w) => w.includes('volcanoes and lava'))).toBe(true);
  });

  it('falls back to the deterministic planners, labelled, when Gemini output is invalid', async () => {
    const s = await start(LIVE, { fetchImpl: mockGemini(() => ({ body: geminiOk(JSON.stringify({ ...COASTAL, biome: 'lava' })) })).impl });
    const run = await runAiGeneration('A coastal village with a lighthouse', '9', clientFor(s), new AbortController().signal);
    expect(run.status).toMatchObject({ state: 'validation-failure', stage: 'interpretation' });
    expect(run.view.state === 'ready' && run.view.aiInference).toBe(false);
    for (const bp of run.buildable.values()) expect(bp.identity.generator.aiInference).toBe(false);
  });

  it('reports an API error and falls back, labelled', async () => {
    const s = await start(LIVE, { fetchImpl: mockGemini(() => ({ status: 500, body: 'boom' })).impl });
    const run = await runAiGeneration('A coastal village with a lighthouse', '9', clientFor(s), new AbortController().signal);
    expect(run.status).toMatchObject({ state: 'api-error', code: 'UPSTREAM' });
    expect(run.status.state === 'api-error' && run.status.message).toContain('after 3 attempts');
    expect(run.view.state === 'ready' && run.view.aiInference).toBe(false);
    expect(run.buildable.size).toBeGreaterThan(0);
  });

  it('says AI is unavailable (not an error) in recorded mode', async () => {
    const s = await start({ DIRECTOR_MODE: 'recorded' });
    const run = await runAiGeneration('A coastal village with a lighthouse', '9', clientFor(s), new AbortController().signal);
    expect(run.status).toMatchObject({ state: 'fallback', code: 'NOT_LIVE' });
    expect(run.status.message).toMatch(/not AI/);
  });
});
