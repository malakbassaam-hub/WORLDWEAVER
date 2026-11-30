import { afterEach, describe, expect, it } from 'vitest';
import { buildOpenRouterBody, callOpenRouter, openRouterConfigured, type FetchLike } from './openrouter';

const original = process.env.OPENROUTER_API_KEY;
afterEach(() => {
  if (original === undefined) delete process.env.OPENROUTER_API_KEY;
  else process.env.OPENROUTER_API_KEY = original;
});

const jsonReply = (content: string) =>
  new Response(JSON.stringify({ model: 'google/gemini-2.0-flash-001', choices: [{ message: { role: 'assistant', content } }] }), { status: 200 });

describe('OpenRouter adapter (mocked, no network)', () => {
  it('builds an OpenAI-style body with system, text and image parts', () => {
    const body = buildOpenRouterBody('SYS', [
      { type: 'text', text: 'hello' },
      { type: 'image_url', image_url: { url: 'data:image/png;base64,AAAA' } },
    ], { json: true, temperature: 0.3 });
    expect(body.model).toBeTruthy();
    expect(body.messages[0]).toEqual({ role: 'system', content: 'SYS' });
    expect(body.response_format).toEqual({ type: 'json_object' });
    const parts = body.messages[1]!.content as unknown as Array<{ type: string }>;
    expect(parts.map((p) => p.type)).toEqual(['text', 'image_url']);
  });

  it('reports NO_KEY when no key is configured (no call made)', async () => {
    delete process.env.OPENROUTER_API_KEY;
    expect(openRouterConfigured()).toBe(false);
    const r = await callOpenRouter(buildOpenRouterBody('s', [{ type: 'text', text: 'x' }]));
    expect(r).toMatchObject({ ok: false, code: 'NO_KEY' });
  });

  it('returns assistant text on success', async () => {
    const fetchImpl: FetchLike = async () => jsonReply('{"a":1}');
    const r = await callOpenRouter(buildOpenRouterBody('s', [{ type: 'text', text: 'x' }], { json: true }), { key: 'test-key', fetchImpl });
    expect(r).toMatchObject({ ok: true, text: '{"a":1}' });
  });

  it('reports UPSTREAM on a non-200', async () => {
    const fetchImpl: FetchLike = async () => new Response('nope', { status: 429 });
    const r = await callOpenRouter(buildOpenRouterBody('s', [{ type: 'text', text: 'x' }]), { key: 'k', fetchImpl });
    expect(r).toMatchObject({ ok: false, code: 'UPSTREAM' });
  });
});