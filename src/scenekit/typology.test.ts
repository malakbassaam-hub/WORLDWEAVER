import { describe, expect, it } from 'vitest';
import { retrieveTypologies, typologyContext } from './typology';

describe('scenekit: typology retrieval (lightweight RAG over architectural typologies)', () => {
  it('matches a museum prompt and says what makes a museum recognizable', () => {
    const matches = retrieveTypologies('A modern luxury art museum with glass walls and sculptures');
    expect(matches.length).toBeGreaterThan(0);
    expect(matches[0]!.building).toBe('museum');
    const ctx = typologyContext('A modern luxury art museum with glass walls and sculptures');
    expect(ctx).toMatch(/museum/i);
    expect(ctx).toMatch(/glass walls/i);
  });

  it('matches a pediatric exam room and calls out the play-corner-as-a-zone rule', () => {
    const ctx = typologyContext('A welcoming pediatric examination room with a play corner');
    expect(ctx).toMatch(/zone/i);
    expect(ctx).toMatch(/not a separate room|separate room/i);
  });

  it('matches a studio apartment and recommends open-plan', () => {
    const matches = retrieveTypologies('A small studio apartment with one open living and sleeping area');
    expect(matches.length).toBeGreaterThan(0);
    expect(matches[0]!.prefersOpenPlan).toBe(true);
  });

  it('matches a research lab prompt and recommends workbenches and instrument monitors (Priority 4)', () => {
    const matches = retrieveTypologies('A research laboratory with workbenches and instrument readouts');
    expect(matches.length).toBeGreaterThan(0);
    expect(matches[0]!.id).toBe('research-lab');
    const ctx = typologyContext('A research laboratory with workbenches and instrument readouts');
    expect(ctx).toMatch(/workbench/i);
  });
  it('does not match "lab" inside an unrelated word (word-boundary matching)', () => {
    const matches = retrieveTypologies('A labyrinth garden with hedges');
    expect(matches.find((t) => t.id === 'research-lab')).toBeUndefined();
  });
  it('returns no matches (not a forced fallback typology) for an unrelated prompt', () => {
    const matches = retrieveTypologies('A spaceship bridge with holographic controls');
    expect(matches).toEqual([]);
    expect(typologyContext('A spaceship bridge with holographic controls')).toBeNull();
  });
});
