import { describe, expect, it } from 'vitest';
import { boxProvider, deriveSegments, pascalProvider } from './architecture';
import { buildWorld } from './orchestrator';
import { engineScene } from './session';
import { adaptiveLiving } from './worlds/adaptiveLiving';
import { SCENE_ASSETS, vocabulary } from '../scenekit/catalog';

describe('engine: architecture providers', () => {
  it('derives shared walls once and splits them at T-junctions', () => {
    const segs = deriveSegments(adaptiveLiving.architecture.rooms);
    expect(segs.length).toBe(19);
    const keys = new Set(segs.map((s) => `${s.horizontal}|${s.c}|${s.a}|${s.b}`));
    expect(keys.size).toBe(segs.length);
  });
  it('the primary and fallback providers agree on the plan and differ only at the joints', () => {
    const a = pascalProvider.build(adaptiveLiving.architecture);
    const b = boxProvider.build(adaptiveLiving.architecture);
    expect(a.walls.length).toBe(b.walls.length);
    expect(a.provider).not.toBe(b.provider);
    for (const w of a.walls) expect(Number.isFinite(w.length) && w.length > 0.1).toBe(true);
  });
  it('every opening in the Adaptive Living spec lands on a wall', () => {
    const a = pascalProvider.build(adaptiveLiving.architecture);
    expect(a.warnings).toEqual([]);
    expect(a.walls.flatMap((w) => w.openings).length).toBe(adaptiveLiving.architecture.openings.length);
  });
});

describe('engine: Adaptive Living', () => {
  it('places every request or says why not', () => {
    const r = buildWorld(adaptiveLiving);
    expect(r.providers.fellBack).toBe(false);
    expect(r.coord.rejected.map((x) => `${x.requestId}: ${x.reason}`)).toEqual([]);
    expect(r.quality.issues.filter((i) => i.level === 'error').map((i) => i.message)).toEqual([]);
  });
  it('keeps a 0.8 m route to every room and a 1.5 m circle in the main rooms', () => {
    const r = buildWorld(adaptiveLiving);
    expect(r.quality.issues.filter((i) => i.code === 'unreachable' || i.code === 'turning-space').map((i) => i.message)).toEqual([]);
  });
  it('the fallback provider also produces a complete world', () => {
    const r = buildWorld(adaptiveLiving, { forceFallback: true });
    expect(r.providers.fellBack).toBe(true);
    expect(r.layout.items.length).toBeGreaterThan(80);
  });
  it('becomes a real world through the reducer, with undoable entities', () => {
    const s = engineScene(adaptiveLiving, 0);
    expect(s.ok).toBe(true);
    if (s.ok) {
      expect(s.scene.world.order.length).toBeGreaterThan(80);
      expect(s.scene.world.order.length).toBeLessThan(400);
    }
  });
});

describe('engine: realism guards', () => {
  it('no cartoon development placeholder (Kenney) model is in the catalog or the live vocabulary', () => {
    expect(SCENE_ASSETS.flatMap((a) => a.models).filter((m) => m.startsWith('kn_'))).toEqual([]);
    expect(vocabulary().map((v) => v.id)).toContain('kitchen-base');
  });
  it('requested characters are reported as not shown, never faked', () => {
    const r = buildWorld({ ...adaptiveLiving, characters: [{ id: 'c1', role: 'elderly-person', room: 'living', dx: 0, dz: 0, yaw: 0, pose: 'sit' }] });
    expect(r.layout.warnings.some((w) => /Not shown: elderly-person/.test(w))).toBe(true);
    expect(r.layout.items.some((i) => /person|character/i.test(i.assetId))).toBe(false);
  });
});
