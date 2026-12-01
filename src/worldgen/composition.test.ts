import { describe, expect, it } from 'vitest';
import { compositionEvents, validateComposition, type SceneComposition } from './sceneComposition';
import { GLB_ASSETS } from '../render/glbAsset';

const known = Object.keys(GLB_ASSETS);

const aquora: SceneComposition = {
  name: 'AQUORA',
  items: [
    { asset: 'aquora', position: [0, 0, 0] },
    { asset: 'cove', position: [12, 0, 4], scale: [0.6, 0.6, 0.6] },
  ],
};

const lagoon: SceneComposition = {
  name: 'Lagoon',
  items: [
    { asset: 'cove', position: [0, 0, 0] },
    { asset: 'aquora', position: [-10, 0, -6], scale: [0.5, 0.5, 0.5] },
    { asset: 'boulder_01', position: [4, 0, 3] },
  ],
};

describe('scene composition (validated, reusable assets)', () => {
  it('validates two substantially different compositions', () => {
    expect(validateComposition(aquora, known)).toEqual([]);
    expect(validateComposition(lagoon, known)).toEqual([]);
    expect(JSON.stringify(aquora)).not.toBe(JSON.stringify(lagoon));
  });

  it('emits glb.asset entities for each item', () => {
    const ev = compositionEvents(aquora);
    expect(ev).toHaveLength(2);
    for (const e of ev) {
      if (e.type !== 'entity/added') continue;
      expect(e.entity.components.visual?.archetype).toBe('glb.asset');
      expect(e.entity.tags.some((t) => t.startsWith('glb:'))).toBe(true);
    }
  });

  it('rejects unknown assets and bad transforms', () => {
    expect(validateComposition({ name: 'X', items: [{ asset: 'nope', position: [0, 0, 0] }] }, known).length).toBeGreaterThan(0);
    expect(validateComposition({ name: 'X', items: [{ asset: 'aquora', position: [0, 0] }] }, known).length).toBeGreaterThan(0);
    expect(validateComposition({ name: 'X', items: [] }, known).length).toBeGreaterThan(0);
  });
});
