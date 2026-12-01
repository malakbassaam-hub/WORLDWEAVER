import { describe, expect, it } from 'vitest';
import { buildImageWorldGeminiBody, checkImageWorldText, validateImageWorldRequest } from './imageWorld';

const TINY_PNG_B64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

const castleInterpretation = {
  language: 'en', biome: 'temperate', theme: 'vibrant', timeOfDay: 'day', weather: 'clear',
  requirements: [
    { concept: 'castle', count: 1, negated: false, matchedText: 'castle' },
    { concept: 'tower', count: 3, negated: false, matchedText: 'towers' },
  ],
  warnings: [], defaulted: [],
};

describe('image-world request validation', () => {
  it('accepts a valid PNG image', () => {
    const r = validateImageWorldRequest({ image: { mimeType: 'image/png', data: TINY_PNG_B64 } });
    expect(r.ok).toBe(true);
  });
  it('rejects a non-base64 image', () => {
    expect(validateImageWorldRequest({ image: { mimeType: 'image/png', data: 'nope!!' } }).ok).toBe(false);
  });
});

describe('buildImageWorldGeminiBody', () => {
  it('sends the image inline and requests the interpretation schema', () => {
    const body = buildImageWorldGeminiBody({ prompt: 'a castle', image: { mimeType: 'image/png', data: TINY_PNG_B64 } });
    const parts = body.contents[0]!.parts;
    expect(parts.some((p) => (p as { inline_data?: { mime_type: string } }).inline_data?.mime_type === 'image/png')).toBe(true);
    expect(body.generationConfig.responseMimeType).toBe('application/json');
    expect(body.systemInstruction.parts[0]!.text).toContain('WORLD');
  });
});

describe('checkImageWorldText', () => {
  it('accepts a valid castle interpretation', () => {
    const r = checkImageWorldText(JSON.stringify(castleInterpretation));
    expect(r.ok).toBe(true);
  });
  it('rejects an out-of-vocabulary concept', () => {
    const bad = { ...castleInterpretation, requirements: [{ concept: 'spaceship', count: 1, negated: false, matchedText: 'x' }] };
    expect(checkImageWorldText(JSON.stringify(bad)).ok).toBe(false);
  });
  it('rejects non-JSON', () => {
    expect(checkImageWorldText('not json').ok).toBe(false);
  });
});