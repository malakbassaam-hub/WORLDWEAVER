/**
 * Asset Resolver: concept -> catalog asset.
 *
 * Primary: exact catalog id. Fallback: word overlap between the concept and an asset's id, label and tags,
 * preferring assets that belong in the room type. When nothing matches the resolver returns null and the
 * caller reports an unsupported request; it never substitutes an unrelated object.
 *
 * New assets enter the catalog through scripts (scripts/fetch-scene-assets.mjs for Poly Haven, the CC0 Kenney
 * pack through scripts/convert-kenney.mjs) so that every asset has a licence record, a measured size and a
 * renderer recipe. The resolver therefore never downloads anything at run time.
 */
import { ASSET_BY_ID, SCENE_ASSETS, type RoomType } from '../scenekit/catalog';
import type { AssetResolver, ResolvedAsset } from './spec';

const words = (s: string): string[] => s.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 1);

export const catalogResolver: AssetResolver = {
  resolve(concept: string, roomType?: RoomType): ResolvedAsset | null {
    const exact = ASSET_BY_ID.get(concept.trim().toLowerCase());
    if (exact) return { asset: exact, via: 'id' };
    const want = new Set(words(concept));
    if (want.size === 0) return null;
    let best: { score: number; asset: ResolvedAsset['asset'] } | null = null;
    for (const asset of SCENE_ASSETS) {
      if (asset.category === 'surface') continue;
      const have = new Set([...words(asset.id), ...words(asset.label), ...asset.tags.flatMap(words)]);
      let score = 0;
      for (const w of want) if (have.has(w)) score += 2;
      if (score === 0) continue;
      if (roomType && asset.rooms?.includes(roomType)) score += 1.5;
      if (roomType && asset.rooms && !asset.rooms.includes(roomType)) score -= 1;
      if (asset.environments.includes('interior') === false) score -= 3;
      if (!best || score > best.score) best = { score, asset };
    }
    return best && best.score >= 2 ? { asset: best.asset, via: 'tags' } : null;
  },
};
