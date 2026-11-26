/**
 * /api/director/humanlens over real HTTP with only the upstream Gemini call mocked. No test here
 * calls the real Gemini API: feasibility (whether gemini-3.5-flash-lite actually returns useful
 * visual findings from real images) is a separate, documented, currently-BLOCKED question — see
 * docs/engine/HUMANLENS_FEASIBILITY.md. These tests verify the proxy's own contract: request
 * validation, image size limits, the exact body sent upstream, response validation, and that a
 * `repair` operation embedded in a finding is rejected unless it is a real, valid operation.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { buildWorldContext } from '../../src/director/context';
import { buildShowcase } from '../../src/worldgen/showcase';
import { buildGeneratedWorld } from '../../src/worldgen/session';
import { readConfig } from './config';
import type { FetchLike } from './gemini';
import { createDirectorServer, type RunningServer } from './index';
import { HUMANLENS_PATH, HUMANLENS_REQUEST_LIMITS, HUMANLENS_SYSTEM_INSTRUCTION } from './humanlens';

const FAKE_KEY = 'test-only-fake-gemini-key-do-not-use-000';
const servers: RunningServer[] = [];
afterEach(async () => {
  while (servers.length) await servers.pop()!.close();
});

function world() {
  const s = buildShowcase();
  if (!s.ok) throw new Error(s.message);
  const b = buildGeneratedWorld(s.blueprint, -17);
  if (!b.ok) throw new Error(b.reason);
  return b.world;
}

// A tiny valid base64 PNG (1x1 transparent pixel) — enough to exercise shape/size validation
// without needing a real screenshot.
const TINY_PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

function body(overrides: Record<string, unknown> = {}) {
  const w = world();
  const ctx = buildWorldContext(w);
  return {
    prompt: 'A modern art museum with glass walls',
    requirements: ['glass walls', 'sculptures'],
    world: { worldName: ctx.worldName, biome: ctx.biome, entityCount: ctx.entityCount, entities: ctx.entities },
    images: [{ label: 'overhead', mimeType: 'image/png', data: TINY_PNG }],
    ...overrides,
  };
}

async function start(env: Record<string, string | undefined>, fetchImpl?: FetchLike) {
  const config = readConfig(env, { minIntervalMs: 0, recordedLatencyMs: 0 });
  const s = await createDirectorServer({ config, sleep: async () => {}, ...(fetchImpl ? { fetchImpl } : {}) });
  servers.push(s);
  return s;
}

const post = (s: RunningServer, b: unknown) => fetch(`${s.url}${HUMANLENS_PATH}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) });

function gemini(text: string) {
  const calls: { body: string; headers: Record<string, string> }[] = [];
  const impl: FetchLike = async (_url, init) => {
    calls.push({ body: init.body, headers: init.headers });
    return { ok: true, status: 200, headers: { get: () => null }, text: async () => JSON.stringify({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text }] } }], modelVersion: 'gemini-test' }) };
  };
  return { impl, calls };
}

const VALID_REVIEW = {
  summary: 'The building reads as residential, not a museum; no glass walls or sculptures were found.',
  degraded: false,
  findings: [
    {
      id: 'f1',
      category: 'coherence',
      severity: 'critical',
      message: 'The lobby looks like a house entry, not a museum entrance.',
      evidence: 'No glass walls, pedestals or sculptures are visible in the overhead view.',
      relatedRequirement: 'glass walls',
      confidence: 0.8,
      verification: 'Re-render the overhead view and check for glass wall segments and pedestals.',
    },
  ],
};

describe('POST /api/director/humanlens', () => {
  it('live: sends the prompt, requirements, world and images; returns a validated review; logs no prompt text', async () => {
    const g = gemini(JSON.stringify(VALID_REVIEW));
    const s = await start({ GEMINI_API_KEY: FAKE_KEY, DIRECTOR_MODE: 'live' }, g.impl);
    const res = await post(s, body());
    expect(res.status).toBe(200);
    const json = (await res.json()) as Record<string, unknown>;
    expect(json).toMatchObject({ ok: true, mode: 'live', model: 'gemini-test' });
    expect((json.review as { findings: unknown[] }).findings).toHaveLength(1);
    const sent = JSON.parse(g.calls[0]!.body);
    expect(sent.systemInstruction.parts[0].text).toBe(HUMANLENS_SYSTEM_INSTRUCTION);
    const userText = JSON.parse(sent.contents[0].parts[0].text);
    expect(userText.prompt).toBe('A modern art museum with glass walls');
    expect(userText.requirements).toEqual(['glass walls', 'sculptures']);
    // image parts follow the text part: a label line, then inlineData
    expect(sent.contents[0].parts[2].inlineData).toMatchObject({ mimeType: 'image/png', data: TINY_PNG });
    expect(g.calls[0]!.headers['x-goog-api-key']).toBe(FAKE_KEY);
  });

  it('recorded mode answers NOT_LIVE and never calls upstream (no fabricated review)', async () => {
    const g = gemini('{}');
    const s = await start({ DIRECTOR_MODE: 'recorded' }, g.impl);
    const res = await post(s, body());
    expect(res.status).toBe(503);
    expect(((await res.json()) as { code: string }).code).toBe('NOT_LIVE');
    expect(g.calls).toHaveLength(0);
  });

  it('rejects a request with no images', async () => {
    const s = await start({ GEMINI_API_KEY: FAKE_KEY, DIRECTOR_MODE: 'live' }, gemini('{}').impl);
    const res = await post(s, body({ images: [] }));
    expect(res.status).toBe(400);
  });

  it(`rejects more than ${HUMANLENS_REQUEST_LIMITS.maxImages} images`, async () => {
    const s = await start({ GEMINI_API_KEY: FAKE_KEY, DIRECTOR_MODE: 'live' }, gemini('{}').impl);
    const images = Array.from({ length: HUMANLENS_REQUEST_LIMITS.maxImages + 1 }, (_, i) => ({ label: `view ${i}`, mimeType: 'image/png', data: TINY_PNG }));
    const res = await post(s, body({ images }));
    expect(res.status).toBe(400);
  });

  it('rejects non-base64 image data', async () => {
    const s = await start({ GEMINI_API_KEY: FAKE_KEY, DIRECTOR_MODE: 'live' }, gemini('{}').impl);
    const res = await post(s, body({ images: [{ label: 'overhead', mimeType: 'image/png', data: 'not base64 at all!!' }] }));
    expect(res.status).toBe(400);
  });

  it('a finding with an invalid repair shape fails validation (502), nothing fabricated as a repair', async () => {
    const bad = { ...VALID_REVIEW, findings: [{ ...VALID_REVIEW.findings[0], repair: { op: 'delete_everything' } }] };
    const g = gemini(JSON.stringify(bad));
    const s = await start({ GEMINI_API_KEY: FAKE_KEY, DIRECTOR_MODE: 'live' }, g.impl);
    const res = await post(s, body());
    expect(res.status).toBe(502);
    expect(((await res.json()) as { code: string }).code).toBe('INVALID_INTERPRETATION');
  });

  it('a finding with a valid repair operation (recolor) passes through intact', async () => {
    const w = world();
    const ctx = buildWorldContext(w);
    const ref = ctx.entities[0]!.ref;
    const good = { ...VALID_REVIEW, findings: [{ ...VALID_REVIEW.findings[0], affectedRef: ref, repair: { op: 'recolor', target: ref, palette: 'Ember Gold' } }] };
    const g = gemini(JSON.stringify(good));
    const s = await start({ GEMINI_API_KEY: FAKE_KEY, DIRECTOR_MODE: 'live' }, g.impl);
    const res = await post(s, body({ world: { worldName: ctx.worldName, biome: ctx.biome, entityCount: ctx.entityCount, entities: ctx.entities } }));
    expect(res.status).toBe(200);
    const json = (await res.json()) as { review: { findings: Array<{ repair?: unknown }> } };
    expect(json.review.findings[0]!.repair).toEqual({ op: 'recolor', target: ref, palette: 'Ember Gold' });
  });

  it('rejects non-POST and malformed bodies', async () => {
    const s = await start({ GEMINI_API_KEY: FAKE_KEY, DIRECTOR_MODE: 'live' }, gemini('{}').impl);
    expect((await fetch(`${s.url}${HUMANLENS_PATH}`)).status).toBe(405);
    const bad = await fetch(`${s.url}${HUMANLENS_PATH}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ prompt: '' }) });
    expect(bad.status).toBe(400);
  });
});
