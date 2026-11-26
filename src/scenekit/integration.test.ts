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
import { planFromKeywords, type ScenePlan } from './plan';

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

  it('a plan using style, open-plan merging and a zone round-trips exactly (save/restore, import/export)', () => {
    const plan: ScenePlan = {
      schema: 'worldweaver.sceneplan',
      version: 1,
      title: 'Styled studio',
      summary: 'A styled open-plan studio with a sleeping zone.',
      kind: 'interior',
      timeOfDay: 'day',
      weather: 'clear',
      buildings: [],
      streetItems: [],
      gardens: [],
      accessible: false,
      unsupported: [],
      style: { building: 'apartment', glazing: 'glass-walls', lighting: 'bright', wallColor: '#e4d6bd', floor: 'polished', ceilingHeight: 3.4 },
      layout: 'open-plan',
      rooms: [
        { type: 'living', label: 'Living area', width: 5, depth: 4.5, openToPrevious: false, items: [{ assetId: 'sofa', count: 1 }], zones: [{ label: 'Sleeping nook', items: [{ assetId: 'bed-single', count: 1 }] }] },
        { type: 'kitchen', label: 'Kitchenette', width: 2.4, depth: 4.5, openToPrevious: true, connection: 'none', items: [{ assetId: 'refrigerator', count: 1 }] },
      ],
    };
    const r = buildSceneWorld(plan, { prompt: 'styled studio', generator: deterministicGenerator(), studioSeaLevel: -17 });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const saved = serializeWorld(r.world, { savedAt: '2026-11-26T20:00:00.000Z', blueprint: r.built.blueprint });
    expect(saved.ok, saved.ok ? '' : saved.message).toBe(true);
    if (!saved.ok) return;
    // Export is the same text a save produces; import is parseSaveFile. Round-trip through both.
    const loaded = parseSaveFile(saved.text);
    expect(loaded.ok).toBe(true);
    if (!loaded.ok) return;
    expect(sameWorld(loaded.world, r.world)).toBe(true);
    expect(loaded.blueprint?.identity.id).toBe(r.built.blueprint.identity.id);
    // The glass wall and style-driven colour/ceiling-height tags survive the round-trip on the actual entities.
    const glassWall = Object.values(loaded.world.entities).find((e) => e.components.visual?.archetype === 'arch.pwall' && e.tags.includes('gl:1'));
    expect(glassWall).toBeDefined();
  });
});
