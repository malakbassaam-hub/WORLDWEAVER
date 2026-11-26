import { describe, expect, it } from 'vitest';
import { retrieveCatalog, vocabulary } from './catalog';

describe('scenekit: catalog retrieval (lightweight Context Engineering, not the full dump)', () => {
  it('narrows a museum prompt to museum-relevant interior assets, well under the full catalog', () => {
    const full = vocabulary().filter((a) => a.environments.includes('interior')).length;
    const retrieved = retrieveCatalog('A modern art museum with pedestals and sculptures', 'interior', 20);
    expect(retrieved.length).toBeLessThan(full);
    expect(retrieved.some((a) => a.id === 'pedestal')).toBe(true);
    expect(retrieved.some((a) => a.id === 'sculpture')).toBe(true);
  });

  it('restricts to the requested environment', () => {
    const interior = retrieveCatalog('a cosy bedroom', 'interior');
    expect(interior.every((a) => a.environments.includes('interior'))).toBe(true);
    const exterior = retrieveCatalog('a street with trees', 'exterior');
    expect(exterior.every((a) => a.environments.includes('exterior'))).toBe(true);
  });

  it('always includes room-program essentials even when the prompt never names them', () => {
    const retrieved = retrieveCatalog('a nice place to live', 'interior', 15);
    expect(retrieved.some((a) => a.id === 'bed-double')).toBe(true);
    expect(retrieved.some((a) => a.id === 'toilet')).toBe(true);
  });

  it('returns the full pool unfiltered when the pool is already small', () => {
    const exterior = vocabulary().filter((a) => a.environments.includes('exterior'));
    const retrieved = retrieveCatalog('a street', 'exterior', 1000);
    expect(retrieved.length).toBe(exterior.length);
  });
});
