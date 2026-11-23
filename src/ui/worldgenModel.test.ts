import { describe, expect, it } from 'vitest';
import type { AiInterpretationResult } from '../worldgen/aiClient';
import { AI_LABEL, GENERATOR_LABEL, parseSeedInput, runAiGeneration, runGeneration, type AiInterpreter } from './worldgenModel';

const VALID_INTERPRETATION = {
  language: 'en',
  biome: 'desert',
  theme: 'ancient',
  timeOfDay: 'sunset',
  weather: 'clear',
  requirements: [{ concept: 'temple', count: 1 }, { concept: 'lake', count: 1 }, { concept: 'tree', count: 1 }],
};
const answer = (r: AiInterpretationResult): AiInterpreter => async () => r;

describe('runAiGeneration (interpreter faked; proxy behaviour is covered in server/director/worldgen.test.ts)', () => {
  it('labels AI-interpreted candidates as such', async () => {
    const run = await runAiGeneration('A desert temple by an oasis lake with palms at sunset', '5', answer({ ok: true, requestId: 'r1', model: 'gemini-x', interpretation: VALID_INTERPRETATION }), new AbortController().signal);
    expect(run.status).toMatchObject({ state: 'ai-success', model: 'gemini-x' });
    if (run.view.state !== 'ready') throw new Error('expected ready');
    expect(run.view.label).toBe(AI_LABEL);
    expect(run.view.aiInference).toBe(true);
    expect(run.view.note).toMatch(/Gemini \(gemini-x\).*deterministically/);
  });

  it('re-validates in the browser even when the proxy said ok', async () => {
    const run = await runAiGeneration('a desert temple', '5', answer({ ok: true, requestId: 'r1', model: 'gemini-x', interpretation: { ...VALID_INTERPRETATION, theme: '<script>' } }), new AbortController().signal);
    expect(run.status).toMatchObject({ state: 'validation-failure', stage: 'interpretation' });
    if (run.view.state !== 'ready') throw new Error('expected fallback results');
    expect(run.view.label).toBe(GENERATOR_LABEL);
    expect(run.view.aiInference).toBe(false);
  });

  it('distinguishes "not available" from "failed"', async () => {
    const notLive = await runAiGeneration('a desert temple', '5', answer({ ok: false, code: 'NOT_LIVE', message: 'not configured', issues: [] }), new AbortController().signal);
    expect(notLive.status.state).toBe('fallback');
    const failed = await runAiGeneration('a desert temple', '5', answer({ ok: false, code: 'TIMEOUT', message: 'slow', issues: [] }), new AbortController().signal);
    expect(failed.status).toMatchObject({ state: 'api-error', code: 'TIMEOUT' });
    expect(failed.buildable.size).toBeGreaterThan(0);
  });

  it('shows nothing after cancellation', async () => {
    const ctl = new AbortController();
    const run = await runAiGeneration('a desert temple', '5', async () => {
      ctl.abort();
      return { ok: false, code: 'CANCELLED', message: 'cancelled', issues: [] };
    }, ctl.signal);
    expect(run.status.state).toBe('cancelled');
    expect(run.view.state).toBe('idle');
    expect(run.buildable.size).toBe(0);
  });

  it('never calls the interpreter for invalid input', async () => {
    let calls = 0;
    const counting: AiInterpreter = async () => {
      calls++;
      return { ok: false, code: 'NOT_LIVE', message: '', issues: [] };
    };
    expect((await runAiGeneration('   ', '', counting, new AbortController().signal)).view.state).toBe('error');
    expect((await runAiGeneration('a river', 'abc', counting, new AbortController().signal)).view.state).toBe('error');
    expect(calls).toBe(0);
  });
});

describe('parseSeedInput', () => {
  it('treats empty as "derive from the prompt"', () => {
    expect(parseSeedInput('  ')).toEqual({ ok: true, seed: undefined });
  });
  it('accepts ASCII, Arabic-Indic and Persian digits', () => {
    expect(parseSeedInput('42')).toEqual({ ok: true, seed: 42 });
    expect(parseSeedInput('٤٢')).toEqual({ ok: true, seed: 42 });
    expect(parseSeedInput('۴۲')).toEqual({ ok: true, seed: 42 });
    expect(parseSeedInput('4294967295')).toEqual({ ok: true, seed: 4294967295 });
  });
  it.each(['-1', '1.5', '4294967296', '12a', '1e3', '99999999999'])('rejects %s', (t) => {
    expect(parseSeedInput(t).ok).toBe(false);
  });
});

describe('runGeneration', () => {
  it('returns both candidates, recommended first, and only valid ones are buildable', () => {
    const run = runGeneration('A misty coastal village with a lighthouse on the cliffs, a river with a waterfall and a stone bridge', '9');
    expect(run.view.state).toBe('ready');
    if (run.view.state !== 'ready') return;
    expect(run.view.seed).toBe(9);
    expect(run.view.candidates.map((c) => c.strategy).sort()).toEqual(['composition-first', 'constraint-first']);
    expect(run.view.candidates[0]!.preferred).toBe(true);
    expect(run.view.candidates.filter((c) => c.preferred)).toHaveLength(1);
    for (const c of run.view.candidates) {
      expect(run.buildable.has(c.strategy)).toBe(c.valid);
      expect(c.entityCount).toBeGreaterThan(0);
      expect(c.contents).toMatch(/structure/);
    }
    expect(run.view.reasons.length).toBeGreaterThan(0);
  });

  it('labels the generator honestly', () => {
    expect(GENERATOR_LABEL).toMatch(/not AI/);
    const run = runGeneration('a tower by a lake', '');
    if (run.view.state !== 'ready') throw new Error('expected ready');
    expect(run.view.note).toMatch(/not AI inference/);
  });

  it('works for Arabic prompts', () => {
    const run = runGeneration('منارة على جرف بجانب البحر مع قرية صغيرة وشلال وجسر', '3');
    expect(run.view.state).toBe('ready');
    expect(run.buildable.size).toBeGreaterThan(0);
  });

  it('reports bad input instead of planning', () => {
    expect(runGeneration('a river', 'abc').view).toMatchObject({ state: 'error' });
    const empty = runGeneration('   ', '');
    expect(empty.view.state).toBe('error');
    expect(empty.buildable.size).toBe(0);
  });
});
