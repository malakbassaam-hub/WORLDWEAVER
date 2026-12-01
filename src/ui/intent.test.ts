import { describe, expect, it } from 'vitest';
import { actionLabel, routeIntent } from './intent';

const world = { hasEditableWorld: true, isSceneWorld: true };
const empty = { hasEditableWorld: false, isSceneWorld: false };

describe('routeIntent', () => {
  it('sends realistic built environments to the scene pipeline by default', () => {
    for (const p of [
      'Create a realistic modern residential neighborhood with two-story houses, paved roads, gardens, sidewalks, trees and a community park.',
      'An elegant realistic furnished interior with a living room, accessible kitchen, windows and ceiling.',
      'Create a welcoming pediatric hospital with reception and a play area',
      'a quiet street of brick houses',
      'غرفة معيشة ومطبخ',
    ]) {
      expect(routeIntent(p, world).intent, p).toBe('create-scene');
    }
  });
  it('uses the universal landscape pipeline for anything without residential words', () => {
    expect(routeIntent('a surreal impossible machine', empty).intent).toBe('create-landscape');
  });
  it('keeps landscapes on the landscape generator', () => {
    expect(routeIntent('A misty coastal village with a lighthouse, a river and a waterfall', empty).intent).toBe('create-landscape');
    expect(routeIntent('a volcanic island with a cliff', world).intent).toBe('create-landscape');
  });
  it('"realistic" wins over landscape words', () => {
    expect(routeIntent('a realistic lake house with a garden', empty).intent).toBe('create-landscape');
  });
  it('treats change requests as edits when there is a world to edit', () => {
    for (const p of ['Add two benches near the first house', 'remove the nearest tree', 'Make the apartment building twice as big', 'change the sofa colour', 'move the lamp to the left', 'hide the cars']) {
      expect(routeIntent(p, world).intent, p).toBe('edit');
    }
  });
  it('does not edit when there is nothing to edit, and a long "create" sentence is a new world', () => {
    expect(routeIntent('Add two benches near the first house', empty).intent).toBe('create-scene');
    expect(routeIntent('Create a realistic modern residential neighborhood with houses, streets, trees and a park', world).intent).toBe('create-scene');
  });
  it('routes a mountain village with houses to the landscape (asset-first), not SceneKit', () => {
    const p = 'Create a beautiful mountain village surrounded by a lush pine forest, with charming houses, winding stone paths, a flowing river, natural rock formations, and warm morning sunlight.';
    expect(routeIntent(p, empty).intent).toBe('create-landscape');
  });

  it('labels the single button', () => {
    expect(actionLabel('edit')).toBe('Apply');
    expect(actionLabel('create-scene')).toBe('Create');
    expect(actionLabel('create-landscape')).toBe('Create');
  });
});
