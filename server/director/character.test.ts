/**
 * /api/director/character over real HTTP with only the upstream Gemini call
 * mocked. No test here calls the real Gemini API.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { buildWorldContext } from '../../src/director/context';
import { listCharacters } from '../../src/director/characterTalk';
import { buildShowcase } from '../../src/worldgen/showcase';
import { buildGeneratedWorld } from '../../src/worldgen/session';
import { CHARACTER_PATH, CHARACTER_SYSTEM_INSTRUCTION } from './character';
import { readConfig } from './config';
import type { FetchLike } from './gemini';
import type { DirectorLogger } from './handler';
import { createDirectorServer, type RunningServer } from './index';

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

function body(overrides: Record<string, unknown> = {}) {
  const w = world();
  const ctx = buildWorldContext(w);
  const ch = listCharacters(w)[0]!;
  return {
    character: { ref: ch.ref, name: ch.name, role: ch.role, traits: ch.traits },
    message: 'What happened to the bridge? my secret question',
    memories: ['The bridge was renamed "Old Crossing".'],
    world: { worldName: ctx.worldName, biome: ctx.biome, entityCount: ctx.entityCount, entities: ctx.entities },
    ...overrides,
  };
}

async function start(env: Record<string, string | undefined>, fetchImpl?: FetchLike, logger?: DirectorLogger) {
  const config = readConfig(env, { minIntervalMs: 0, recordedLatencyMs: 0 });
  const s = await createDirectorServer({ config, sleep: async () => {}, ...(fetchImpl ? { fetchImpl } : {}), ...(logger ? { logger } : {}) });
  servers.push(s);
  return s;
}

const post = (s: RunningServer, b: unknown) => fetch(`${s.url}${CHARACTER_PATH}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) });

function gemini(text: string) {
  const calls: { body: string; headers: Record<string, string> }[] = [];
  const impl: FetchLike = async (_url, init) => {
    calls.push({ body: init.body, headers: init.headers });
    return { ok: true, status: 200, headers: { get: () => null }, text: async () => JSON.stringify({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text }] } }], modelVersion: 'gemini-test' }) };
  };
  return { impl, calls };
}

describe('POST /api/director/character', () => {
  it('live: sends persona, ledger memories and the no-invented-history rule; returns a validated turn; logs no text', async () => {
    const g = gemini(JSON.stringify({ reply: 'It was renamed Old Crossing, I saw it.' }));
    const lines: string[] = [];
    const s = await start({ GEMINI_API_KEY: FAKE_KEY, DIRECTOR_MODE: 'live' }, g.impl, { info: (r) => lines.push(JSON.stringify(r)) });
    const res = await post(s, body());
    expect(res.status).toBe(200);
    const json = (await res.json()) as Record<string, unknown>;
    expect(json).toMatchObject({ ok: true, mode: 'live', model: 'gemini-test' });
    expect(JSON.parse(String(json.text))).toEqual({ reply: 'It was renamed Old Crossing, I saw it.' });
    const sent = JSON.parse(g.calls[0]!.body);
    expect(sent.systemInstruction.parts[0].text).toBe(CHARACTER_SYSTEM_INSTRUCTION);
    expect(CHARACTER_SYSTEM_INSTRUCTION).toContain('Never invent other past events');
    expect(JSON.parse(sent.contents[0].parts[0].text)).toMatchObject({ memories: ['The bridge was renamed "Old Crossing".'] });
    expect(g.calls[0]!.headers['x-goog-api-key']).toBe(FAKE_KEY);
    const log = lines.join('\n');
    expect(log).not.toContain('secret question');
    expect(log).not.toContain(FAKE_KEY);
    expect(log).toContain('"endpoint":"character"');
  });

  it('recorded mode answers NOT_LIVE and never calls upstream', async () => {
    const g = gemini('{}');
    const s = await start({ DIRECTOR_MODE: 'recorded' }, g.impl);
    const res = await post(s, body());
    expect(res.status).toBe(503);
    expect(((await res.json()) as { code: string }).code).toBe('NOT_LIVE');
    expect(g.calls).toHaveLength(0);
  });

  it('rejects invalid model turns (unknown fields, unsafe text, invalid proposals)', async () => {
    for (const bad of [{ reply: 'hi', script: 'x' }, { reply: 'a\u202eb' }, { reply: '' }, { reply: 'ok', proposal: { summary: 's', operations: [{ op: 'explode' }] } }]) {
      const s = await start({ GEMINI_API_KEY: FAKE_KEY, DIRECTOR_MODE: 'live' }, gemini(JSON.stringify(bad)).impl);
      const res = await post(s, body());
      expect(res.status).toBe(502);
      expect(((await res.json()) as { code: string }).code).toBe('INVALID_PROPOSAL');
    }
  });

  // Six sequential HTTP round-trips against a real server on one port: under full-suite worker
  // contention (73 isolated vitest workers) this can exceed the 5 s default. Raised, not removed:
  // the case-by-case BAD_REQUEST assertions below are the actual behaviour under test.
  it('rejects malformed requests before any upstream call', async () => {
    const g = gemini('{}');
    const s = await start({ GEMINI_API_KEY: FAKE_KEY, DIRECTOR_MODE: 'live' }, g.impl);
    const cases = [
      body({ extra: 1 }),
      body({ character: { ref: 'e9999', name: 'X' } }),
      body({ character: { ref: 'bad', name: 'X' } }),
      body({ memories: Array.from({ length: 13 }, () => 'm') }),
      body({ memories: ['ok\u0007'] }),
      body({ message: '' }),
    ];
    for (const c of cases) expect((await post(s, c)).status).toBe(400);
    expect(g.calls).toHaveLength(0);
  }, 20_000);
});
