import { describe, expect, it } from 'vitest';
import { generateWorldDeterministic } from './generate';

/**
 * Priority 8 evidence: measure GENERATION time separately from browser
 * rendering. If generation is fast, the 180 s browser timeout is rendering/
 * routing overhead, not the generator. Deterministic, no quota.
 */
const PROMPTS = [
  'a magical medieval castle with five towers',
  'a tropical mountainous island surrounded by the sea with a waterfall',
  'a misty pine forest with a lake and a waterfall',
  'a realistic modern family home with a garden',
  'an Egyptian temple with grand halls',
];

describe('generation timing (generation vs rendering)', () => {
  it('each world generates in well under a second', () => {
    for (const prompt of PROMPTS) {
      const t0 = performance.now();
      const r = generateWorldDeterministic({ prompt });
      const ms = performance.now() - t0;
      expect(r.ok, prompt).toBe(true);
      // Generation is not the 180 s bottleneck; allow generous headroom for CI.
      expect(ms, `${prompt} took ${ms.toFixed(0)}ms`).toBeLessThan(5000);
    }
  });
});