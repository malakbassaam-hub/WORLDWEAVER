/**
 * Sprint 2026-11-24 §5: natural-language editing. Scale is a validated
 * operation; requests the Director cannot express are reported as
 * unsupported (never as success, never as a broken proposal).
 */
import { describe, expect, it } from 'vitest';
import { WorldStore } from '../core/store';
import { buildCrystalKingdom } from '../worlds/crystalKingdom';
import { applyTranslation } from './apply';
import { buildWorldContext } from './context';
import { describeOperations } from './describe';
import { translateMorph } from './morph';
import { PROPOSAL_LIMITS } from './schema';
import { translateProposal } from './translate';
import { parseProposalText, unsupportedReply, validateProposal } from './validate';

const world = () => buildCrystalKingdom();
const ctx = () => buildWorldContext(world());
const unpinned = () => ctx().entities.find((e) => !e.pinned && e.kind === 'crystal')!;

function proposal(raw: unknown) {
  const v = validateProposal(raw);
  if (!v.ok) throw new Error(JSON.stringify(v.errors));
  return v.proposal;
}

describe('scale operation', () => {
  it('validates the factor range and rejects extra keys', () => {
    const ref = unpinned().ref;
    expect(validateProposal({ summary: 's', operations: [{ op: 'scale', target: ref, factor: 2 }] }).ok).toBe(true);
    for (const factor of [0, 0.1, 5, -1, 'big', Number.NaN]) {
      expect(validateProposal({ summary: 's', operations: [{ op: 'scale', target: ref, factor }] }).ok).toBe(false);
    }
    expect(validateProposal({ summary: 's', operations: [{ op: 'scale', target: ref, factor: 2, axis: 'y' }] }).ok).toBe(false);
    expect(validateProposal({ summary: 's', operations: [{ op: 'scale', target: ref }] }).ok).toBe(false);
  });

  it('multiplies the current size, is one undo step, and undo restores the size', () => {
    const w = world();
    const target = buildWorldContext(w).entities.find((e) => !e.pinned && e.kind === 'crystal')!;
    const id = buildWorldContext(w).refs.get(target.ref)!;
    const before = w.entities[id]!.components.transform.scale;
    const t = translateProposal(w, proposal({ summary: 'Twice as big.', operations: [{ op: 'scale', target: target.ref, factor: 2 }] }));
    expect(t.applicable).toBe(true);
    const after = t.preview.entities[id]!.components.transform.scale;
    after.forEach((v, i) => expect(v).toBeCloseTo(before[i]! * 2, 2));
    // Position and rotation are untouched.
    expect(t.preview.entities[id]!.components.transform.position).toEqual(w.entities[id]!.components.transform.position);

    const store = new WorldStore(w);
    expect(applyTranslation(store, t, { mode: 'recorded' }).ok).toBe(true);
    expect(store.getState().entities[id]!.components.transform.scale).toEqual(after);
    expect(store.getState().entities[id]!.provenance.lastModifiedBy).toBe('director');
    store.undo();
    expect(store.getState().entities[id]!.components.transform.scale).toEqual(before);
  });

  it('clamps to the allowed size and rejects a scale that cannot change anything', () => {
    const w = world();
    const ref = buildWorldContext(w).entities.find((e) => !e.pinned && e.kind === 'crystal')!.ref;
    const id = buildWorldContext(w).refs.get(ref)!;
    // Repeated enlarging inside one proposal: the later operations hit the cap.
    const ops = Array.from({ length: 6 }, () => ({ op: 'scale', target: ref, factor: 4 }));
    const t = translateProposal(w, proposal({ summary: 'Huge.', operations: ops }));
    const s = t.preview.entities[id]!.components.transform.scale;
    for (const v of s) expect(v).toBeLessThanOrEqual(PROPOSAL_LIMITS.maxScale);
    expect(t.outcomes.some((o) => o.status === 'rejected' && /largest allowed size/.test(o.reason ?? ''))).toBe(true);
    expect(t.applicable).toBe(false); // all-or-nothing: the caller is told, nothing silently skipped
  });

  it('never scales a pinned entity', () => {
    const c = ctx();
    const pinned = c.entities.find((e) => e.pinned)!;
    const t = translateProposal(world(), proposal({ summary: 's', operations: [{ op: 'scale', target: pinned.ref, factor: 2 }] }));
    expect(t.applicable).toBe(false);
    expect(t.outcomes[0]).toMatchObject({ status: 'rejected', rule: 'pinned' });
  });

  it('World Morph may resize an ancestor of a pinned entity (scale is not inherited) but still may not move it', () => {
    const c = ctx();
    const pinned = c.entities.find((e) => e.pinned && e.parentRef)!;
    const parentRef = pinned.parentRef!;
    const resize = translateMorph(world(), proposal({ summary: 's', operations: [{ op: 'scale', target: parentRef, factor: 1.5 }] }));
    expect(resize.applicable, resize.blockedReason).toBe(true);
    expect(resize.violations).toEqual([]);
    const move = translateMorph(world(), proposal({ summary: 's', operations: [{ op: 'move', target: parentRef, direction: 'up' }] }));
    expect(move.applicable).toBe(false);
  });

  it('is described for the review card in plain words', () => {
    const ref = unpinned().ref;
    const lines = describeOperations(world(), proposal({ summary: 's', operations: [{ op: 'scale', target: ref, factor: 0.5 }] }).operations);
    expect(lines[0]).toMatch(/^Shrink “.+” × 0\.5$/);
  });
});

describe('unsupported requests', () => {
  it('recognises an empty-operations reply and returns its summary (English and Arabic)', () => {
    for (const summary of ['Changing the time of day is not supported yet.', 'تغيير وقت النهار غير مدعوم حالياً.']) {
      const text = JSON.stringify({ summary, operations: [] });
      const parsed = parseProposalText(text);
      expect(parsed.ok).toBe(false);
      if (parsed.ok) continue;
      expect(unsupportedReply(text, parsed.errors)).toBe(summary);
    }
  });

  it('does not treat other invalid replies as unsupported', () => {
    for (const raw of [{ summary: 'x', operations: [{ op: 'explode' }] }, { operations: [] }, { summary: '', operations: [] }, { summary: 'x\u202e', operations: [] }]) {
      const text = JSON.stringify(raw);
      const parsed = parseProposalText(text);
      expect(parsed.ok).toBe(false);
      if (!parsed.ok) expect(unsupportedReply(text, parsed.errors)).toBeNull();
    }
  });
});
