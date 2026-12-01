import { describe, expect, it } from 'vitest';
import { validateWorld } from '../engine/validator';
import { planLayout } from '../engine/planLayout';
import { buildSceneWorld } from './build';
import { looksLikeInterior, planFromKeywords } from './plan';
import { deterministicGenerator } from '../worldgen/provider';
import { routeIntent } from '../ui/intent';

const UNSEEN_PROMPTS = [
  {
    name: 'furnished family house',
    prompt: 'A furnished family house with a living room, kitchen, two bedrooms, and a bathroom',
    expectedIntent: 'create-scene' as const,
    expectedKind: 'interior' as const,
    minEntities: 30,
  },
  {
    name: 'modern interior',
    prompt: 'A minimalist modern interior loft with open living and dining spaces and warm lighting',
    expectedIntent: 'create-scene' as const,
    expectedKind: 'interior' as const,
    minEntities: 25,
  },
  {
    name: 'castle interior',
    prompt: 'A realistic medieval castle great hall interior with stone floors and dramatic lighting',
    expectedIntent: 'create-scene' as const,
    expectedKind: 'interior' as const,
    minEntities: 18,
  },
  {
    name: 'castle landscape',
    prompt: 'A medieval castle overlooking a valley with pine trees',
    expectedIntent: 'create-landscape' as const,
    expectedKind: 'neighborhood' as const,
    minEntities: 20,
  },
  {
    name: 'alpine village',
    prompt: 'A quiet alpine residential village with gabled cottages, pine trees, and garden benches',
    expectedIntent: 'create-scene' as const,
    expectedKind: 'neighborhood' as const,
    minEntities: 40,
  },
  {
    name: 'art museum',
    prompt: 'An art museum interior with a grand lobby, exhibition sculptures, and framed paintings',
    expectedIntent: 'create-scene' as const,
    expectedKind: 'interior' as const,
    minEntities: 20,
  },
  {
    name: 'educational classroom',
    prompt: 'A bright school classroom and study library with desks, chalkboard, and bookshelves',
    expectedIntent: 'create-scene' as const,
    expectedKind: 'interior' as const,
    minEntities: 20,
  },
  {
    name: 'accessible living space',
    prompt: 'An accessible home designed for a wheelchair user with wide corridors and grab bars',
    expectedIntent: 'create-scene' as const,
    expectedKind: 'interior' as const,
    minEntities: 30,
  },
];

describe('generation intelligence across diverse unseen prompts', () => {
  for (const tc of UNSEEN_PROMPTS) {
    it(`${tc.name}: routes accurately and builds a valid world`, () => {
      const decision = routeIntent(tc.prompt, { hasEditableWorld: false, isSceneWorld: false });
      expect(decision.intent).toBe(tc.expectedIntent);

      const plan = planFromKeywords(tc.prompt);
      expect(plan.kind).toBe(tc.expectedKind);

      const built = buildSceneWorld(plan, { prompt: tc.prompt, seed: 12345, generator: deterministicGenerator(), studioSeaLevel: 0 });
      expect(built.ok).toBe(true);
      if (!built.ok) return;
      expect(built.world.order.length).toBeGreaterThanOrEqual(tc.minEntities);

      if (plan.kind === 'interior') {
        const layout = planLayout(plan, 12345);
        expect(layout.result.quality.ok).toBe(true);
        expect(layout.result.quality.issues.filter((i) => i.level === 'error')).toHaveLength(0);
      }
    }, 20_000);
  }

  it('alpine village uses village buildings and evergreens instead of urban apartment blocks or parked cars', () => {
    const plan = planFromKeywords('A quiet alpine village with cottages and pine trees');
    expect(plan.kind).toBe('neighborhood');
    expect(plan.title).toMatch(/Alpine village/i);
    expect(plan.buildings.some((b) => b.assetId === 'apartment-block')).toBe(false);
    expect(plan.streetItems.some((s) => s.assetId === 'car-parked')).toBe(false);
    expect(plan.streetItems.some((s) => s.assetId === 'tree-fir')).toBe(true);
  });

  it('school classroom includes educational assets (chalkboard, desks, bookshelves)', () => {
    expect(looksLikeInterior('A bright school classroom with desks and a library')).toBe(true);
    const plan = planFromKeywords('A bright school classroom with desks and a library');
    expect(plan.kind).toBe('interior');
    expect(plan.style?.building).toBe('school');
    const allAssets = plan.rooms.flatMap((r) => r.items.map((i) => i.assetId));
    expect(allAssets).toEqual(expect.arrayContaining(['chalkboard', 'bookshelf']));
  });

  it('castle interior sets stone floor, dramatic lighting, tall ceilings, and honest unsupported warning', () => {
    const plan = planFromKeywords('A realistic castle interior with a great hall');
    expect(plan.kind).toBe('interior');
    expect(plan.style?.floor).toBe('stone');
    expect(plan.style?.lighting).toBe('dramatic');
    expect(plan.style?.ceilingHeight).toBeGreaterThanOrEqual(4);
    expect(plan.unsupported.join(' ')).toMatch(/battlements|towers|catalog/i);
  });

  it('accessible living space marks accessible=true and includes wheelchair + grab bars', () => {
    const plan = planFromKeywords('An accessible living space with wheelchair access and grab bars');
    expect(plan.accessible).toBe(true);
    const allAssets = plan.rooms.flatMap((r) => r.items.map((i) => i.assetId));
    expect(allAssets).toEqual(expect.arrayContaining(['wheelchair', 'grab-bar']));
    const laid = planLayout(plan, 42);
    const q = validateWorld(laid.result.spec, laid.result.arch, laid.result.coord, laid.result.spec.furniture);
    expect(q.ok).toBe(true);
    expect(q.narrowestDoor).toBeGreaterThanOrEqual(1.0);
  });
});
