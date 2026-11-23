import { describe, expect, it } from 'vitest';
import { WORLDGEN_ENDPOINT, requestAiInterpretation } from './aiClient';

type Init = RequestInit | undefined;
const reply = (status: number, body: unknown) => async (_input: string, _init: Init) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });

describe('requestAiInterpretation', () => {
  it('posts only the prompt, same-origin, to the relative proxy endpoint', async () => {
    let seen: { input: string; init: Init } | null = null;
    const r = await requestAiInterpretation('a river', {
      fetchImpl: async (input, init) => {
        seen = { input, init };
        return new Response(JSON.stringify({ ok: true, mode: 'live', requestId: 'r1', model: 'm', interpretation: { biome: 'coastal' } }), { status: 200 });
      },
    });
    expect(seen!.input).toBe(WORLDGEN_ENDPOINT);
    expect(seen!.init?.credentials).toBe('same-origin');
    expect(JSON.parse(String(seen!.init?.body))).toEqual({ prompt: 'a river' });
    expect(r).toMatchObject({ ok: true, requestId: 'r1', model: 'm', interpretation: { biome: 'coastal' } });
  });

  it('refuses success envelopes that are not live or lack fields', async () => {
    expect(await requestAiInterpretation('x', { fetchImpl: reply(200, { ok: true, mode: 'recorded', requestId: 'r', interpretation: {} }) })).toMatchObject({ ok: false, code: 'MALFORMED_RESPONSE' });
    expect(await requestAiInterpretation('x', { fetchImpl: reply(200, { ok: true, mode: 'live', interpretation: {} }) })).toMatchObject({ ok: false, code: 'MALFORMED_RESPONSE' });
    expect(await requestAiInterpretation('x', { fetchImpl: reply(200, 'not json') })).toMatchObject({ ok: false, code: 'MALFORMED_RESPONSE' });
    expect(await requestAiInterpretation('x', { fetchImpl: reply(200, 'x'.repeat(70_000)) })).toMatchObject({ ok: false, code: 'MALFORMED_RESPONSE' });
  });

  it('passes error codes, retry hints and issues through, sanitised', async () => {
    const r = await requestAiInterpretation('x', {
      fetchImpl: reply(502, { ok: false, code: 'INVALID_INTERPRETATION', message: 'bad\u202Etext', retryAfterSec: 3.2, issues: [{ message: 'biome is invalid.' }, 'junk'] }),
    });
    expect(r).toEqual({ ok: false, code: 'INVALID_INTERPRETATION', message: 'bad text', retryAfterSec: 4, issues: ['biome is invalid.'] });
    expect(await requestAiInterpretation('x', { fetchImpl: reply(500, { ok: false, code: 'lower-case!' }) })).toMatchObject({ ok: false, code: 'UPSTREAM' });
  });

  it('reports network failure and cancellation', async () => {
    expect(await requestAiInterpretation('x', { fetchImpl: async () => Promise.reject(new TypeError('offline')) })).toMatchObject({ ok: false, code: 'NETWORK' });
    const ctl = new AbortController();
    ctl.abort();
    expect(await requestAiInterpretation('x', { signal: ctl.signal, fetchImpl: async () => Promise.reject(new DOMException('aborted', 'AbortError')) })).toMatchObject({ ok: false, code: 'CANCELLED' });
  });
});
