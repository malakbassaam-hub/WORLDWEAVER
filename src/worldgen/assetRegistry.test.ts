import { describe, expect, it } from 'vitest';
import { ASSET_REGISTRY, categories, getAsset, retrieveForRequirements, searchAssets } from './assetRegistry';

describe('semantic asset registry', () => {
  it('registers both WorldGen structures and SceneKit assets with licence metadata', () => {
    expect(getAsset('wg.castle')).toMatchObject({ category: 'structure', license: expect.stringContaining('CC0') });
    expect(ASSET_REGISTRY.some((e) => e.source === 'scenekit')).toBe(true);
    expect(categories()).toContain('structure');
    for (const e of ASSET_REGISTRY) expect(e.license).toMatch(/CC0|CC-BY/);
  });

  it('finds a castle by text search', () => {
    const hits = searchAssets('castle');
    expect(hits.some((e) => e.id === 'wg.castle')).toBe(true);
  });

  it('returns everything for an empty query', () => {
    expect(searchAssets('')).toHaveLength(ASSET_REGISTRY.length);
  });

  it('runtime retrieval returns matching assets for requirement concepts', () => {
    const hits = retrieveForRequirements(['castle', 'tower']);
    expect(hits.some((e) => e.id === 'wg.castle')).toBe(true);
    expect(hits.some((e) => e.id === 'wg.tower')).toBe(true);
    expect(hits.length).toBeLessThanOrEqual(24);
  });
});