/**
 * Sprint 2026-11-24 §7: Parallel Futures and World Morph used the Crystal
 * Kingdom's fixed placement heights, so on generated terrain added objects
 * could float or sink. With the session's ground function they stand on
 * the terrain, exactly like Director adds in the main world.
 */
import { describe, expect, it } from 'vitest';
import { createFuturesManager } from '../core/futures';
import { WorldStore } from '../core/store';
import type { World } from '../core/types';
import { buildShowcase } from '../worldgen/showcase';
import { buildGeneratedWorld, groundFor } from '../worldgen/session';
import { proposeInFuture } from './futures';
import { translateMorph } from './morph';
import type { WorldProposal } from './schema';
import { validateProposal } from './validate';

const SEA = -17;

function generated() {
  const showcase = buildShowcase();
  if (!showcase.ok) throw new Error(showcase.message);
  const built = buildGeneratedWorld(showcase.blueprint, SEA);
  if (!built.ok) throw new Error(built.reason);
  return { world: built.world, ground: groundFor(showcase.blueprint, SEA) };
}

const RAW_ADD = (placement: string, count = 3) => ({
  summary: 'Add lanterns.',
  operations: [{ op: 'add', archetype: 'lightOrb', name: 'Lantern', placement, count }],
});

/** The proposal, validated exactly as model output would be. */
function ADD(placement: string, count = 3): WorldProposal {
  const v = validateProposal(RAW_ADD(placement, count));
  if (!v.ok) throw new Error(JSON.stringify(v.errors));
  return v.proposal;
}

function added(before: World, after: World) {
  return after.order.filter((id) => !before.entities[id]).map((id) => after.entities[id]!);
}

describe('terrain-aware placement in Parallel Futures and World Morph', () => {
  it('Director adds inside a future stand on the generated terrain; the original world is untouched', () => {
    const { world, ground } = generated();
    const store = new WorldStore(world);
    const manager = createFuturesManager(store, world);
    const fork = manager.fork('Lanterns', { source: 'director' });
    if (!fork.ok) throw new Error(fork.reason);
    const r = proposeInFuture(manager, fork.value.id, ADD('inner-ring'), { kind: 'edit', mode: 'recorded', ground });
    expect(r.ok, r.ok ? '' : r.reason).toBe(true);
    const future = manager.state(fork.value.id)!;
    const news = added(world, future);
    expect(news.length).toBe(3);
    for (const e of news) {
      const [x, y, z] = e.components.transform.position;
      const h = ground(x, z);
      expect(h, `object at ${x},${z} is over water`).not.toBeNull();
      expect(y).toBeCloseTo(h!, 1);
    }
    expect(store.getState()).toBe(world); // preview only, until committed
  });

  it('without the ground function the old fixed heights are used (Crystal Kingdom behaviour, regression guard)', () => {
    const { world, ground } = generated();
    const store = new WorldStore(world);
    const manager = createFuturesManager(store, world);
    const fork = manager.fork('Fixed', { source: 'director' });
    if (!fork.ok) throw new Error(fork.reason);
    const r = proposeInFuture(manager, fork.value.id, ADD('inner-ring'), { kind: 'edit', mode: 'recorded' });
    expect(r.ok).toBe(true);
    const news = added(world, manager.state(fork.value.id)!);
    // At least one fixed-height object is visibly off the terrain: this is the defect being fixed.
    const off = news.some((e) => {
      const [x, y, z] = e.components.transform.position;
      const h = ground(x, z);
      return h === null || Math.abs(y - h) > 0.5;
    });
    expect(off).toBe(true);
  });

  it('World Morph adds stand on the terrain; "sky" floats above it', () => {
    const { world, ground } = generated();
    const onGround = translateMorph(world, ADD('outer-ring'), undefined, { ground });
    expect(onGround.applicable, onGround.blockedReason).toBe(true);
    for (const e of added(world, onGround.preview)) {
      const [x, y, z] = e.components.transform.position;
      expect(y).toBeCloseTo(ground(x, z)!, 1);
    }
    const sky = translateMorph(world, ADD('sky', 2), undefined, { ground });
    for (const e of added(world, sky.preview)) {
      const [x, y, z] = e.components.transform.position;
      const lift = y - ground(x, z)!;
      expect(lift).toBeGreaterThanOrEqual(14);
      expect(lift).toBeLessThanOrEqual(26);
    }
  });
});
