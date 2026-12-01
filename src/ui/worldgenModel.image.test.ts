import { describe, expect, it } from 'vitest';
import { runWorldFromImage } from './worldgenModel';

const image = { mimeType: 'image/png' as const, data: 'AAAA' };
const signal = new AbortController().signal;

function interp(interpretation: unknown) {
  return async () => ({ ok: true as const, requestId: 'r1', model: 'gemini-2.0', interpretation });
}

const castle = {
  language: 'en',
  biome: 'temperate',
  theme: 'vibrant',
  timeOfDay: 'day',
  weather: 'clear',
  requirements: [
    { concept: 'castle', count: 1, negated: false, matchedText: 'castle' },
    { concept: 'tower', count: 2, negated: false, matchedText: 'towers' },
  ],
  warnings: [],
  defaulted: [],
};

describe('runWorldFromImage (image → WorldGen)', () => {
  it('builds a real castle world from an image interpretation (not a house)', async () => {
    const run = await runWorldFromImage(image, 'a pastel fairy-tale castle', interp(castle), signal);
    expect(run.view.state).toBe('ready');
    expect(run.buildable.size).toBeGreaterThan(0);
    const bp = [...run.buildable.values()][0]!;
    expect(bp.structures.some((s) => s.structureKind === 'castle')).toBe(true);
    // A real world is produced either by the AI layout or the labelled deterministic fallback.
    expect(['ai-success', 'fallback']).toContain(run.status.state);
  });

  it('builds island terrain + water from an island image interpretation', async () => {
    const island = {
      language: 'en', biome: 'tropical', theme: 'serene', timeOfDay: 'day', weather: 'clear',
      requirements: [
        { concept: 'island', count: 1, negated: false, matchedText: 'island' },
        { concept: 'mountain', count: 1, negated: false, matchedText: 'mountain' },
        { concept: 'waterfall', count: 1, negated: false, matchedText: 'waterfall' },
        { concept: 'forest', count: 1, negated: false, matchedText: 'forest' },
      ],
      warnings: [], defaulted: [],
    };
    const run = await runWorldFromImage(image, 'a tropical island', interp(island), signal);
    expect(run.view.state).toBe('ready');
    const bp = [...run.buildable.values()][0]!;
    expect(bp.terrain.islandRadius).not.toBeNull();
    expect(bp.water.waterfalls.length).toBeGreaterThanOrEqual(1);
  });

  it('applies image-derived dominant colours to the constructed geometry', async () => {
    const withPalette = { ...castle, palette: ['#ff88cc', '#88ccff'] };
    const run = await runWorldFromImage(image, 'a pastel castle', interp(withPalette), signal);
    expect(run.view.state).toBe('ready');
    const bp = [...run.buildable.values()][0]!;
    expect(bp.theme.palette).toEqual(['#ff88cc', '#88ccff']);
  });

  it('fails honestly when Gemini is unavailable (no residential substitution)', async () => {
    const run = await runWorldFromImage(image, 'x', async () => ({ ok: false, code: 'NOT_LIVE', message: 'no key', issues: [] }), signal);
    expect(run.view.state).toBe('error');
    expect(run.buildable.size).toBe(0);
    expect(run.status.state).toBe('fallback');
  });
});