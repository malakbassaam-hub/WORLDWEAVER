import { describe, expect, it } from 'vitest';
import { WorldStore } from '../core/store';
import { applyTranslation } from '../director/apply';
import { buildWorldContext } from '../director/context';
import { translateProposal } from '../director/translate';
import { validateProposal } from '../director/validate';
import { parseSaveFile, sameWorld, serializeWorld } from '../persistence/saveFile';
import { MISSING_RECIPES, SCENEKIT_ARCHETYPES } from '../render/scenekit-archetypes';
import { groundFor } from '../worldgen/session';
import { deterministicGenerator } from '../worldgen/provider';
import { SCENE_ASSETS } from './catalog';
import { buildSceneWorld } from './build';
import { planFromKeywords } from './plan';

const PROMPT_A = 'Create a realistic modern residential neighborhood with varied buildings, streets, trees, and public gardens.';
const PROMPT_B = 'Create a realistic contemporary home for a wheelchair user, with spacious corridors, accessible furniture, an open kitchen, and natural interior lighting.';

const build = (prompt: string) => {
  const r = buildSceneWorld(planFromKeywords(prompt), { prompt, generator: deterministicGenerator(), studioSeaLevel: -17 });
  if (!r.ok) throw new Error(r.reason);
  return r;
};

describe('renderer recipes', () => {
  it('every catalog entry has an archetype recipe', () => {
    expect(MISSING_RECIPES).toEqual([]);
    for (const a of SCENE_ASSETS) expect(SCENEKIT_ARCHETYPES[a.archetype], a.archetype).toBeDefined();
  });
});

describe('Director edits on a generated realistic scene', () => {
  it('adds a bench next to an existing entity, resizes and removes one; model context stays small', () => {
    const { world, built } = build(PROMPT_A);
    const ctx = buildWorldContext(world);
    expect(JSON.stringify(ctx.entities).length).toBeLessThan(60_000);
    const house = ctx.entities.find((e) => e.archetype === 'arch.house-modern')!;
    const tree = ctx.entities.find((e) => e.archetype === 'asset.tree-broadleaf')!;
    const v = validateProposal({
      summary: 'Add a bench, enlarge the house, remove a tree.',
      operations: [
        { op: 'add', archetype: 'asset.bench', name: 'Garden bench', placement: 'near-target', target: house.ref },
        { op: 'scale', target: house.ref, factor: 1.5 },
        { op: 'remove', target: tree.ref },
      ],
    });
    expect(v.ok, JSON.stringify(v)).toBe(true);
    if (!v.ok) return;
    const t = translateProposal(world, v.proposal, { ground: groundFor(built.blueprint, -17) });
    expect(t.applicable, JSON.stringify(t.outcomes)).toBe(true);
    const store = new WorldStore(world);
    expect(applyTranslation(store, t, { mode: 'recorded' }).ok).toBe(true);
    const after = store.getState();
    expect(after.order.length).toBe(world.order.length);
    expect(Object.values(after.entities).some((e) => e.name === 'Garden bench' && e.components.visual?.archetype === 'asset.bench')).toBe(true);
    // undo is one step
    store.undo();
    expect(store.getState().entities).toEqual(world.entities);
    expect(store.getState().order).toEqual(world.order);
  });
});

describe('save and restore of generated realistic scenes', () => {
  for (const [label, prompt] of [['neighborhood', PROMPT_A], ['accessible home', PROMPT_B]] as const) {
    it(`${label}: edited world and its ground blueprint round-trip exactly`, () => {
      const { world, built } = build(prompt);
      const id = world.order.find((i) => world.entities[i]!.components.visual?.archetype.startsWith('asset.'))!;
      const store = new WorldStore(world);
      store.dispatch({ type: 'entity/renamed', id, name: 'Renamed prop', source: 'user' });
      const edited = store.getState();
      const saved = serializeWorld(edited, { savedAt: '2026-11-25T10:00:00.000Z', blueprint: built.blueprint });
      expect(saved.ok, saved.ok ? '' : saved.message).toBe(true);
      if (!saved.ok) return;
      const loaded = parseSaveFile(saved.text);
      expect(loaded.ok).toBe(true);
      if (!loaded.ok) return;
      expect(sameWorld(loaded.world, edited)).toBe(true);
      expect(loaded.world.entities[id]!.name).toBe('Renamed prop');
      expect(loaded.blueprint?.identity.id).toBe(built.blueprint.identity.id);
    });
  }
});
