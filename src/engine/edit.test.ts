import { describe, expect, it } from 'vitest';
import { validateDirectorRequest } from '../../server/director/request';
import { WorldStore } from '../core/store';
import { applyTranslation } from '../director/apply';
import { buildWorldContext } from '../director/context';
import { translateProposal } from '../director/translate';
import { validateProposal } from '../director/validate';
import { footprintsOf, openingsOf, roomAt, roomsOf } from './worldQuery';
import { engineScene } from './session';
import { adaptiveLiving } from './worlds/adaptiveLiving';

/**
 * Regression for the owner's live failure ("Edit failed: world.entityCount must equal the number of entities.")
 * and for scene-aware editing: remove by appearance, add an exact number of objects near the windows.
 */
function world() {
  const r = engineScene(adaptiveLiving, 0);
  if (!r.ok) throw new Error(r.reason);
  return r.scene.world;
}
const proposal = (input: unknown) => {
  const v = validateProposal(input);
  if (!v.ok) throw new Error(JSON.stringify(v.errors));
  return v.proposal;
};

describe('edit context of an engine world', () => {
  it('entityCount equals the number of listed entities, so the server accepts the request body (the live failure)', () => {
    const w = world();
    const ctx = buildWorldContext(w);
    expect(ctx.entityCount).toBe(ctx.entities.length);
    expect(ctx.entityCount).toBeLessThan(w.order.length); // architecture and ground cover are not listed
    const body = { mode: 'edit', prompt: 'Remove all black sofas', world: { worldName: ctx.worldName, biome: ctx.biome, entityCount: ctx.entityCount, entities: ctx.entities } };
    const v = validateDirectorRequest(JSON.parse(JSON.stringify(body)));
    expect(v.ok).toBe(true);
  });
  it('lists the sofa with its look and room, and a marker for every window', () => {
    const ctx = buildWorldContext(world());
    const sofa = ctx.entities.find((e) => e.archetype === 'asset.sofa');
    expect(sofa?.look).toMatch(/black/);
    expect(sofa?.room).toBe('Living room');
    expect(ctx.entities.filter((e) => e.kind === 'opening').length).toBeGreaterThanOrEqual(6);
  });
  it('a request body from an older client without look/room is still accepted', () => {
    const ctx = buildWorldContext(world());
    const entities = ctx.entities.map(({ look: _l, room: _r, ...rest }) => rest);
    const v = validateDirectorRequest({ mode: 'edit', prompt: 'x', world: { worldName: 'w', biome: 'b', entityCount: entities.length, entities } });
    expect(v.ok).toBe(true);
  });
});

describe('scene-aware edit: remove the black sofas, add six plants near the windows', () => {
  const w = world();
  const ctx = buildWorldContext(w);
  const sofas = ctx.entities.filter((e) => e.archetype === 'asset.sofa' && /black/.test(e.look));
  const windows = ctx.entities.filter((e) => e.kind === 'opening');
  // two plants at each of the first three windows
  const p = proposal({
    summary: 'Remove the black sofas and add six indoor plants near the windows.',
    operations: [
      ...sofas.map((s) => ({ op: 'remove', target: s.ref })),
      ...windows.slice(0, 3).map((win) => ({ op: 'add', archetype: 'asset.potted-plant', name: 'Indoor plant', count: 2, placement: 'near-target', target: win.ref })),
    ],
  });
  const t = translateProposal(w, p);

  it('is applicable, removes exactly the black sofas and adds exactly six plants', () => {
    expect(sofas.length).toBeGreaterThan(0);
    expect(t.rejected).toBe(0);
    expect(t.applicable).toBe(true);
    const before = w.order.filter((id) => w.entities[id]?.components.visual?.archetype === 'asset.potted-plant').length;
    const after = t.preview.order.filter((id) => t.preview.entities[id]?.components.visual?.archetype === 'asset.potted-plant').length;
    expect(after - before).toBe(6);
    expect(t.preview.order.filter((id) => t.preview.entities[id]?.components.visual?.archetype === 'asset.sofa').length).toBe(0);
    // everything else is unchanged
    expect(t.preview.order.length).toBe(w.order.length - sofas.length + 6);
  });
  it('puts every new plant on free floor inside a room, off the door zones, not inside furniture', () => {
    const rooms = roomsOf(t.preview);
    const added = t.preview.order.filter((id) => !w.entities[id]).map((id) => t.preview.entities[id]!);
    expect(added.length).toBe(6);
    const furniture = footprintsOf(w).filter((f) => !sofas.some((s) => w.entities[w.order[Number(s.ref.slice(1)) - 1]!]?.id === f.id));
    for (const e of added) {
      const [x, , z] = e.components.transform.position;
      expect(roomAt(rooms, x, z)).not.toBeNull();
      for (const f of furniture) {
        if (f.y0 > 0.9) continue;
        expect(x > f.x0 - 0.05 && x < f.x1 + 0.05 && z > f.z0 - 0.05 && z < f.z1 + 0.05).toBe(false);
      }
      for (const o of openingsOf(w)) {
        if (o.kind === 'window') continue;
        expect(Math.hypot(x - o.x, z - o.z)).toBeGreaterThan(0.6);
      }
    }
    // near the windows: each plant within 2.5 m of some window
    const wins = openingsOf(w).filter((o) => o.kind === 'window');
    for (const e of added) {
      const [x, , z] = e.components.transform.position;
      expect(Math.min(...wins.map((o) => Math.hypot(x - o.x, z - o.z)))).toBeLessThan(2.5);
    }
  });
  it('applies atomically as one undo step; undo restores the exact world, redo reapplies', () => {
    const store = new WorldStore(w);
    const r = applyTranslation(store, t, { mode: 'live', kind: 'edit' });
    expect(r.ok).toBe(true);
    expect(store.getState().order.length).toBe(t.preview.order.length);
    expect(store.undo()).toBe(true);
    expect(JSON.stringify(store.getState().order)).toBe(JSON.stringify(w.order));
    expect(store.redo()).toBe(true);
    expect(store.getState().order.length).toBe(t.preview.order.length);
    // the context of the edited world is still consistent
    const c2 = buildWorldContext(store.getState());
    expect(c2.entityCount).toBe(c2.entities.length);
  });
  it('a request that cannot fit is rejected with the reason and changes nothing', () => {
    const win = windows[0]!;
    const big = translateProposal(w, proposal({ summary: 'too many', operations: [{ op: 'add', archetype: 'asset.potted-plant', name: 'Plant', count: 8, placement: 'near-target', target: win.ref }, { op: 'add', archetype: 'asset.potted-plant', name: 'Plant', count: 8, placement: 'near-target', target: win.ref }, { op: 'add', archetype: 'asset.potted-plant', name: 'Plant', count: 8, placement: 'near-target', target: win.ref }] }));
    expect(big.applicable).toBe(false);
    expect(big.outcomes.some((o) => o.status === 'rejected' && /fit/.test(o.reason ?? ''))).toBe(true);
    const store = new WorldStore(w);
    const r = applyTranslation(store, big, { mode: 'live', kind: 'edit' });
    expect(r.ok).toBe(false);
    expect(store.getState().order.length).toBe(w.order.length);
  });
});
