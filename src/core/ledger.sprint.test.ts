/**
 * Sprint 2026-11-24 §8: the Causal Ledger for this sprint's new capabilities.
 * Rejected operations are never shown as applied; causes are only what the
 * log recorded; a scale change is not reported as moving children.
 */
import { describe, expect, it } from 'vitest';
import { applyTranslation } from '../director/apply';
import { buildWorldContext } from '../director/context';
import { translateProposal } from '../director/translate';
import { validateProposal } from '../director/validate';
import { buildShowcase } from '../worldgen/showcase';
import { buildGeneratedWorld } from '../worldgen/session';
import { buildCrystalKingdom } from '../worlds/crystalKingdom';
import { buildLedger, verifyLedgerChain } from './ledger';
import { WorldStore } from './store';
import type { World } from './types';

function scaleProposal(world: World, ref: string, factor: number) {
  const v = validateProposal({ summary: `Scale ${ref}.`, operations: [{ op: 'scale', target: ref, factor }] });
  if (!v.ok) throw new Error(JSON.stringify(v.errors));
  return translateProposal(world, v.proposal);
}

describe('Causal Ledger: sprint capabilities', () => {
  it('records a Director scale as one applied proposal entry with only transform.scale changed', () => {
    const initial = buildCrystalKingdom();
    const store = new WorldStore(initial);
    const ctx = buildWorldContext(initial);
    const target = ctx.entities.find((e) => !e.pinned && e.kind === 'crystal')!;
    const t = scaleProposal(initial, target.ref, 2);
    expect(applyTranslation(store, t, { mode: 'recorded', recordingId: 'test' }).ok).toBe(true);
    const view = buildLedger(initial, store.getLog());
    expect(view.consistent).toBe(true);
    expect(verifyLedgerChain(view).ok).toBe(true);
    const entry = view.entries.at(-1)!;
    expect(entry).toMatchObject({ status: 'applied', accepted: true });
    expect(entry.cause.type).toBe('proposal');
    // The size and the provenance stamp change; position, rotation and look do not.
    expect(entry.changes).toEqual([expect.objectContaining({ id: ctx.refs.get(target.ref), change: 'changed' })]);
    expect([...entry.changes[0]!.fields].sort()).toEqual(['provenance', 'transform.scale']);
  });

  it('a scaled parent does not produce invented "children moved" consequences (scale is not inherited)', () => {
    const initial = buildCrystalKingdom();
    const ctx = buildWorldContext(initial);
    const parent = ctx.entities.find((e) => !e.pinned && ctx.entities.some((c) => c.parentRef === e.ref))!;
    const store = new WorldStore(initial);
    expect(applyTranslation(store, scaleProposal(initial, parent.ref, 1.5), { mode: 'recorded' }).ok).toBe(true);
    const entry = buildLedger(initial, store.getLog()).entries.at(-1)!;
    expect(entry.changes).toHaveLength(1);
    expect(entry.consequences).toEqual([]);
  });

  it('a rejected edit is recorded as rejected with its reason and no effects; undo of a scale leaves it out of effect', () => {
    const initial = buildCrystalKingdom();
    const ctx = buildWorldContext(initial);
    const pinnedId = ctx.refs.get(ctx.entities.find((e) => e.pinned)!.ref)!;
    const store = new WorldStore(initial);
    store.dispatch({ type: 'entity/removed', id: pinnedId, source: 'user' });
    const target = ctx.entities.find((e) => !e.pinned && e.kind === 'crystal')!;
    applyTranslation(store, scaleProposal(initial, target.ref, 0.5), { mode: 'recorded' });
    store.undo();
    const view = buildLedger(initial, store.getLog());
    const [rejected, scaled] = view.entries;
    expect(rejected).toMatchObject({ status: 'rejected', accepted: false });
    expect(rejected!.reason).toBeTruthy();
    expect(rejected!.changes).toEqual([]);
    expect(rejected!.summaryOrigin).not.toBe('model');
    expect(view.inEffect).not.toContain(scaled!.index);
    expect(store.getState().entities[pinnedId]).toBeDefined();
  });

  it('a generated world (Verdant Village) starts a verifiable ledger, and Director edits on it are attributed to the Director', () => {
    const showcase = buildShowcase();
    if (!showcase.ok) throw new Error(showcase.message);
    const built = buildGeneratedWorld(showcase.blueprint, -17);
    if (!built.ok) throw new Error(built.reason);
    const initial = built.world;
    const store = new WorldStore(initial);
    const ref = buildWorldContext(initial).entities.find((e) => !e.pinned)!.ref;
    expect(applyTranslation(store, scaleProposal(initial, ref, 1.25), { mode: 'recorded' }).ok).toBe(true);
    const view = buildLedger(initial, store.getLog());
    expect(view.consistent).toBe(true);
    expect(verifyLedgerChain(view).ok).toBe(true);
    expect(view.entries).toHaveLength(1);
    expect(view.entries[0]!.cause).toMatchObject({ type: 'proposal', source: 'director' });
  });
});
