/**
 * LIVE Gemini check for the World Generator (sprint 2026-11-24, sections 2 and 3).
 *
 *   npm run test:live        (requires GEMINI_API_KEY in YOUR terminal; never paste it into chat)
 *
 * - Three prompts: an English fantasy village, an Arabic coastal village, and a
 *   substantially different theme (frozen volcanic wasteland).
 * - Uses the real proxy in LIVE mode (`/api/director/worldgen`), the real
 *   browser client, browser-side validation, both planners and blueprint
 *   validation. Only results from real Gemini answers count as live.
 * - Hard cap: at most MAX_UPSTREAM real upstream attempts, counted at the
 *   fetch layer, so the server's bounded retry cannot exceed it.
 * - On failure it records the sanitized diagnostics the server returns
 *   (HTTP status, code, attempts, Google's status and message). This is the
 *   evidence for diagnosing an HTTP 503. The key is never recorded.
 * - Without a key it is reported BLOCKED and makes no calls.
 * - Results are written to test-results/live-worldgen.json.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runAiGeneration } from '../../src/ui/worldgenModel';
import { requestAiInterpretation, type AiInterpretationResult } from '../../src/worldgen/aiClient';
import { interpretPrompt } from '../../src/worldgen/interpret';
import { buildGeneratedWorld } from '../../src/worldgen/session';
import { validateBlueprint } from '../../src/worldgen/validate';
import { createDirectorServer, readConfig, type RunningServer } from '../../server/director/index';
import type { FetchLike } from '../../server/director/gemini';

const MAX_UPSTREAM = 6; // 3 prompts; leaves room for at most 3 transient retries in total
const SPACING_MS = 5_300;
const KEY_PRESENT = Boolean(process.env.GEMINI_API_KEY?.trim());
const SEA = -17;

interface CaseResult {
  id: string;
  status: 'PASS' | 'FAIL';
  detail: string;
  aiState?: string;
  code?: string;
  attempts?: number;
  upstreamStatus?: string;
  upstreamDetail?: string;
  model?: string;
  gemini?: { biome: string; theme: string; timeOfDay: string; weather: string; concepts: string[] };
  keyword?: { biome: string; theme: string; timeOfDay: string; weather: string; concepts: string[] };
  missingExpected?: string[];
  warnings?: string[];
}

const results: CaseResult[] = [];
let server: RunningServer | null = null;
let upstream = 0;
let lastCallAt = 0;

/** Real fetch with a hard attempt cap. Counts every upstream attempt, including server retries. */
const cappedFetch: FetchLike = (input, init) => {
  if (upstream >= MAX_UPSTREAM) return Promise.reject(new Error('live attempt cap reached'));
  upstream += 1;
  return fetch(input, init) as unknown as ReturnType<FetchLike>;
};

const facetsOf = (i: { biome: string; theme: string; timeOfDay: string; weather: string; requirements: readonly { concept: string; negated?: boolean; source?: string }[] }) => ({
  biome: i.biome,
  theme: i.theme,
  timeOfDay: i.timeOfDay,
  weather: i.weather,
  concepts: i.requirements.filter((r) => !r.negated && r.source !== 'implied').map((r) => r.concept),
});

async function runCase(id: string, prompt: string, expected: string[]) {
  if (!server) throw new Error('server not started');
  const wait = lastCallAt + SPACING_MS - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastCallAt = Date.now();

  let raw: AiInterpretationResult | null = null;
  const url = server.url;
  const run = await runAiGeneration(
    prompt,
    '7',
    async (p, signal) => (raw = await requestAiInterpretation(p, { signal, fetchImpl: (input, init) => fetch(`${url}${input}`, init) })),
    new AbortController().signal,
  );
  // Long live calls with retries can push the spacing clock forward.
  lastCallAt = Date.now();
  const r = raw as AiInterpretationResult | null;
  const keyword = facetsOf(interpretPrompt(prompt));
  const warnings = run.view.state === 'ready' ? [...run.view.warnings] : [];

  if (!r || !r.ok || run.status.state !== 'ai-success') {
    results.push({
      id,
      status: 'FAIL',
      aiState: run.status.state,
      detail: run.status.message,
      keyword,
      warnings,
      ...(r && !r.ok
        ? { code: r.code, ...(r.attempts !== undefined ? { attempts: r.attempts } : {}), ...(r.upstreamStatus ? { upstreamStatus: r.upstreamStatus } : {}), ...(r.detail ? { upstreamDetail: r.detail } : {}) }
        : {}),
    });
    return;
  }

  const bps = [...run.buildable.values()];
  const bp = bps[0]!;
  // What Gemini chose, as carried into the blueprint (provider requirements only).
  const gemini = facetsOf({
    biome: bp.theme.biome,
    theme: bp.theme.theme,
    timeOfDay: bp.atmosphere.timeOfDay,
    weather: bp.atmosphere.weather.kind,
    requirements: bp.requirements.filter((x) => x.source === 'provider'),
  });
  const problems: string[] = [];
  for (const b of bps) {
    const report = validateBlueprint(b);
    if (!report.valid) problems.push(`${b.identity.id}: invalid (${report.diagnostics.filter((d) => d.severity === 'error').map((d) => d.code).join(',')})`);
    if (!buildGeneratedWorld(b, SEA).ok) problems.push(`${b.identity.id}: scene build failed`);
    if (b.identity.generator.aiInference !== true) problems.push(`${b.identity.id}: not labelled as AI-assisted`);
  }
  const all = new Set([...gemini.concepts, gemini.biome, gemini.theme, gemini.timeOfDay, gemini.weather]);
  const missingExpected = expected.filter((x) => !all.has(x));
  if (missingExpected.length > 0) problems.push(`Gemini interpretation missed: ${missingExpected.join(', ')}`);
  results.push({ id, status: problems.length ? 'FAIL' : 'PASS', aiState: run.status.state, model: r.model, detail: problems.join('; ') || `${bps.length} validated blueprints`, gemini, keyword, missingExpected, warnings });
}

describe.skipIf(!KEY_PRESENT)('LIVE Gemini: World Generator interpretation', () => {
  beforeAll(async () => {
    const config = readConfig(process.env);
    if (config.mode !== 'live') throw new Error(`Proxy is not in live mode (${config.modeReason}).`);
    server = await createDirectorServer({ config, fetchImpl: cappedFetch, logger: { info: () => undefined } });
  });

  afterAll(async () => {
    await server?.close();
    mkdirSync('test-results', { recursive: true });
    writeFileSync(
      'test-results/live-worldgen.json',
      JSON.stringify({ when: new Date().toISOString(), model: readConfig(process.env).model, upstreamAttempts: upstream, maxUpstreamAttempts: MAX_UPSTREAM, results }, null, 2),
    );
    console.info(`[live-worldgen] ${results.filter((x) => x.status === 'PASS').length}/${results.length} passed, ${upstream} upstream attempts.`);
    for (const x of results) console.info(`[live-worldgen] ${x.id}: ${x.status} ${x.code ?? ''} ${x.upstreamStatus ?? ''} attempts=${x.attempts ?? '-'} ${x.detail}`);
  });

  const TIMEOUT = 150_000;

  it('English fantasy village', async () => {
    await runCase('en-village', 'A small fantasy village beside a river with a stone bridge, a windmill, a forest and mountains behind it, at golden hour.', ['village', 'river', 'bridge', 'windmill', 'forest', 'sunset']);
    expect(results.at(-1)?.status, results.at(-1)?.detail).toBe('PASS');
  }, TIMEOUT);

  it('Arabic coastal village', async () => {
    await runCase('ar-coastal', 'قرية ساحلية صغيرة فيها منارة وميناء ونهر يصب في البحر عند الغروب', ['village', 'lighthouse', 'coastal', 'sunset']);
    expect(results.at(-1)?.status, results.at(-1)?.detail).toBe('PASS');
  }, TIMEOUT);

  it('different theme: frozen volcanic wasteland at night', async () => {
    await runCase('volcanic-night', 'A frozen volcanic wasteland with obsidian ruins, a lava river, geysers and a lonely watchtower under a stormy night sky.', ['ruins', 'tower', 'night', 'storm']);
    expect(results.at(-1)?.status, results.at(-1)?.detail).toBe('PASS');
    expect(upstream).toBeLessThanOrEqual(MAX_UPSTREAM);
  }, TIMEOUT);
});

describe.skipIf(KEY_PRESENT)('LIVE Gemini World Generator: BLOCKED', () => {
  it('is BLOCKED because GEMINI_API_KEY is not set in this terminal (no live calls made)', () => {
    console.warn('[live-worldgen] BLOCKED: GEMINI_API_KEY is not set. No requests were sent.');
    mkdirSync('test-results', { recursive: true });
    writeFileSync('test-results/live-worldgen.json', JSON.stringify({ when: new Date().toISOString(), status: 'BLOCKED', reason: 'GEMINI_API_KEY not set', upstreamAttempts: 0 }, null, 2));
    expect(upstream).toBe(0);
  });
});
