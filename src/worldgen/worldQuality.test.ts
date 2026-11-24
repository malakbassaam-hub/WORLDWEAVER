/**
 * Sprint 2026-11-24 §4 world-quality regressions. Each case failed before the
 * fixes (measured on a 6-prompt x 4-seed matrix: 8/48 candidates invalid,
 * 39 RIVER_ABOVE_GROUND errors, 11 PATH_STEEP warnings up to 108% grade):
 * - composition-first rivers ended in a lake ABOVE the valley they crossed
 *   (water flowing uphill, floating over the low ground);
 * - edge rivers were held at the last point's level over earlier dips;
 * - "a road" with a single landmark produced no road at all;
 * - "a bridge" with a lake but no river produced no bridge;
 * - routes only compared five straight variants, so cliffs gave >100% grades;
 * - a downhill river walk could cut a corner through a castle.
 */
import { describe, expect, it } from 'vitest';
import { generateWorldDeterministic } from './generate';
import { validateBlueprint } from './validate';

// CPU-bound (several generations per test); see generate.test.ts.
const HEAVY = { timeout: 30_000 };

function candidates(prompt: string, seeds: readonly number[]) {
  return seeds.flatMap((seed) => {
    const r = generateWorldDeterministic({ prompt, seed });
    if (!r.ok) throw new Error(`generation failed for seed ${seed}`);
    return r.candidates.map((c) => ({ seed, bp: c.blueprint, report: validateBlueprint(c.blueprint) }));
  });
}

const errors = (r: ReturnType<typeof validateBlueprint>) => r.diagnostics.filter((d) => d.severity === 'error').map((d) => `${d.code}: ${d.message}`);

describe('world quality regressions (sprint §4)', HEAVY, () => {
  it('alpine castle + waterfall + lake + road: every candidate is valid and has its road and lake', () => {
    for (const c of candidates('An alpine valley with a castle, a waterfall, a lake and a road', [1, 2, 3, 4, 5, 6])) {
      expect(errors(c.report), `seed ${c.seed} ${c.bp.identity.strategy}`).toEqual([]);
      expect(c.bp.paths.length, `seed ${c.seed} ${c.bp.identity.strategy} has a road`).toBeGreaterThan(0);
      expect(c.bp.water.lakes.length).toBeGreaterThan(0);
    }
  });

  it('a bridge over a gorge with a frozen lake gets a river to span (bridges only cross rivers)', () => {
    for (const c of candidates('Snowy mountains with a monastery, a frozen lake and a bridge over a gorge', [1, 2, 3])) {
      expect(errors(c.report), `seed ${c.seed} ${c.bp.identity.strategy}`).toEqual([]);
      expect(c.bp.bridges.length).toBeGreaterThan(0);
      expect(c.bp.water.rivers.length).toBeGreaterThan(0);
    }
  });

  it('no river floats above the ground on the prompts that used to produce floating rivers', () => {
    const prompts = ['A misty coastal village with a lighthouse, a river, a waterfall and a bridge at sunset', 'An alpine valley with a castle, a waterfall, a lake and a road'];
    for (const prompt of prompts) {
      for (const c of candidates(prompt, [1, 2, 3, 4])) {
        expect(c.report.diagnostics.filter((d) => d.code === 'RIVER_ABOVE_GROUND' || d.code === 'RIVER_UPHILL')).toEqual([]);
      }
    }
  });

  it('paths stay walkable: no grade above 100% and steep warnings are rare', () => {
    const prompts = [
      'A small fantasy village beside a river with a stone bridge, a windmill, a forest and mountains behind it',
      'An alpine valley with a castle, a waterfall, a lake and a road',
      'قلعة قديمة على جبل مع غابة ونهر',
    ];
    let steep = 0;
    let total = 0;
    for (const prompt of prompts) {
      for (const c of candidates(prompt, [1, 2, 3, 4])) {
        total += 1;
        for (const d of c.report.diagnostics.filter((x) => x.code === 'PATH_STEEP')) {
          steep += 1;
          const grade = Number(/(\d+)% grade/.exec(d.message)?.[1]);
          expect(grade, d.message).toBeLessThanOrEqual(100);
        }
      }
    }
    // Before the fix: 11 steep paths in 48 candidates. Allow a small residue (terrain with no gentle line).
    expect(steep).toBeLessThanOrEqual(Math.ceil(total * 0.1));
  });
});
