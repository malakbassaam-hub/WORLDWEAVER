import { describe, expect, it } from 'vitest';
import { GENERATOR_LABEL, parseSeedInput, runGeneration } from './worldgenModel';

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
