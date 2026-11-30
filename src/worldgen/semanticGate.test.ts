import { describe, expect, it } from 'vitest';
import { generateWorldDeterministic, preferredCandidate } from './generate';
import { interpretPrompt } from './interpret';
import { checkSemantics } from './semanticGate';

describe('semantic acceptance gate', () => {
  it('passes a castle world for a castle prompt', () => {
    const prompt = 'a magical medieval castle with five towers';
    const r = generateWorldDeterministic({ prompt });
    if (!r.ok) throw new Error(r.message);
    const bp = preferredCandidate(r).blueprint;
    expect(checkSemantics(bp, interpretPrompt(prompt)).ok).toBe(true);
  });

  it('rejects a world that is missing the requested structure', () => {
    const r = generateWorldDeterministic({ prompt: 'a magical medieval castle with five towers' });
    if (!r.ok) throw new Error(r.message);
    const bp = preferredCandidate(r).blueprint;
    // The castle world has no lighthouse, so a lighthouse request must be rejected.
    const gate = checkSemantics(bp, interpretPrompt('a lighthouse'));
    expect(gate.ok).toBe(false);
    expect(gate.issues[0]).toContain('lighthouse');
  });

  it('passes an island world for an island prompt', () => {
    const prompt = 'a tropical mountainous island surrounded by the sea with a waterfall';
    const r = generateWorldDeterministic({ prompt });
    if (!r.ok) throw new Error(r.message);
    const bp = preferredCandidate(r).blueprint;
    expect(checkSemantics(bp, interpretPrompt(prompt)).ok).toBe(true);
  });
});