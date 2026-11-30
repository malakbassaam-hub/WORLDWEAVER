import { describe, expect, it } from 'vitest';

/**
 * Static guard for WorldGen (browser code): model output is data only. No
 * module may evaluate code, read environment variables or secrets, write HTML
 * or call Gemini directly. Network access is allowed ONLY in aiClient.ts, and
 * only to the same-origin proxy endpoint. Storage goes through the injected
 * StorageLike in blueprintStore.ts, never the global objects.
 */
const sources = import.meta.glob('./**/*.ts', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const production = Object.entries(sources).filter(([path]) => !path.endsWith('.test.ts'));
const NETWORK_MODULE = './aiClient.ts';

const FORBIDDEN: ReadonlyArray<[string, RegExp]> = [
  ['eval', /\beval\s*\(/],
  ['Function constructor', /\bnew\s+Function\s*\(/],
  ['dynamic import', /\bimport\s*\(/],
  ['innerHTML/outerHTML', /\b(?:inner|outer)HTML\b/],
  ['environment variables', /process\.env|import\.meta\.env/],
  ['API key names', /GEMINI_API_KEY|x-goog-api-key|AIza/],
  ['Gemini host', /generativelanguage\.googleapis/],
  ['global storage', /\blocalStorage\b|sessionStorage|indexedDB/],
  // Constructor use only: core's `EventSource` type (system/user/director) is not the SSE API.
  ['other network APIs', /XMLHttpRequest|new\s+WebSocket|new\s+EventSource|sendBeacon/],
];

describe('worldgen safety', () => {
  it('scans the WorldGen production modules, including the AI client', () => {
    const names = production.map(([p]) => p);
    expect(names).toContain('./aiClient.ts');
    expect(names).toContain('./planners/compositionFirst.ts');
    expect(names.length).toBeGreaterThan(20);
  });

  it.each(FORBIDDEN)('contains no %s', (_label, pattern) => {
    expect(production.filter(([, code]) => pattern.test(code)).map(([p]) => p)).toEqual([]);
  });

  it('uses fetch only in aiClient.ts, only to the relative proxy endpoint', () => {
    expect(production.filter(([path, code]) => path !== NETWORK_MODULE && /\bfetch\b/.test(code)).map(([p]) => p)).toEqual([]);
    const client = sources[NETWORK_MODULE] ?? '';
    expect(client).toMatch(/WORLDGEN_ENDPOINT = '\/api\/director\/worldgen'/);
    expect(client).toMatch(/IMAGE_WORLD_ENDPOINT = '\/api\/director\/image-world'/);
    expect(client).not.toMatch(/https?:\/\//);
    // One low-level fetch site, parameterised by a relative endpoint constant.
    expect([...client.matchAll(/fetchImpl\(\s*([A-Za-z_][A-Za-z0-9_]*)/g)].map((m) => m[1])).toEqual(['endpoint']);
    expect(client).toMatch(/credentials: 'same-origin'/);
  });
});
