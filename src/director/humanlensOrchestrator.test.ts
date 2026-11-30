/**
 * HumanLens orchestration tests. EVERY capture result and HumanLens response in this file is an
 * EXPLICITLY LABELED FIXTURE (`FAKE_*` constants) standing in for real image capture and a real
 * Gemini call. This proves the orchestration LOGIC (sequencing, bounded cycles, repair-as-
 * validated-operation, revalidation, progress events, degraded-mode handling) works correctly.
 *
 * It does NOT prove, and must never be read as proving, that:
 *   - real rendered screenshots can be produced (no capture implementation exists yet);
 *   - gemini-3.5-flash-lite can identify real visual defects from real images (BLOCKED: no
 *     GEMINI_API_KEY in this session — see docs/engine/HUMANLENS_FEASIBILITY.md).
 */
import { describe, expect, it, vi } from 'vitest';
import { WorldStore } from '../core/store';
import { engineScene } from '../engine/session';
import { adaptiveLiving } from '../engine/worlds/adaptiveLiving';
import { buildWorldContext } from './context';
import type { HumanLensClientResult, HumanLensRequestBody } from './client';
import { HUMANLENS_LIMITS } from './humanlens';
import { NULL_PROGRESS, revalidateLive, runHumanLensReview, type CaptureProvider, type ProgressSink } from './humanlensOrchestrator';

function world() {
  const r = engineScene(adaptiveLiving, 0);
  if (!r.ok) throw new Error(r.reason);
  return r.scene.world;
}

// A 1x1 transparent PNG, explicitly labeled as a FIXTURE, never a real screenshot.
const FIXTURE_PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

const FIXTURE_CAPTURE_OK: CaptureProvider = async () => ({
  ok: true,
  images: [
    { label: 'overhead', mimeType: 'image/png', data: FIXTURE_PNG },
    { label: 'eye-level', mimeType: 'image/png', data: FIXTURE_PNG },
  ],
});

const FIXTURE_CAPTURE_FAILS: CaptureProvider = async () => ({ ok: false, reason: 'FIXTURE: renderer not ready (no real capture exists yet).' });

function fixtureRequest(review: unknown): (body: HumanLensRequestBody, signal: AbortSignal) => Promise<HumanLensClientResult> {
  return async () => ({ ok: true, mode: 'recorded', requestId: 'fixture-request', reviewRaw: review });
}

function fixtureRequestFails(message: string): (body: HumanLensRequestBody, signal: AbortSignal) => Promise<HumanLensClientResult> {
  return async () => ({ ok: false, code: 'NOT_LIVE', message });
}

const NO_FINDINGS_REVIEW = { summary: 'FIXTURE: the scene matches the request well.', degraded: false, findings: [] };

describe('HumanLens orchestration: capture failure (degraded, never fabricated)', () => {
  it('reports degraded when capture produces no images, without calling HumanLens at all', async () => {
    const store = new WorldStore(world());
    const requestSpy = vi.fn(fixtureRequest(NO_FINDINGS_REVIEW));
    const result = await runHumanLensReview({
      store,
      worldId: 'w1',
      prompt: 'FIXTURE prompt',
      requirements: [],
      capture: FIXTURE_CAPTURE_FAILS,
      request: requestSpy,
    });
    expect(result.degraded).toBe(true);
    expect(result.skippedReason).toMatch(/FIXTURE/);
    expect(requestSpy).not.toHaveBeenCalled();
  });
});

describe('HumanLens orchestration: no findings (clean review, nothing to repair)', () => {
  it('completes without attempting any repair', async () => {
    const store = new WorldStore(world());
    const events: string[] = [];
    const progress: ProgressSink = { ...NULL_PROGRESS, completePhase: () => events.push('phase'), complete: (d) => events.push(`complete:${d ?? false}`) };
    const result = await runHumanLensReview({
      store,
      worldId: 'w1',
      prompt: 'FIXTURE prompt',
      requirements: [],
      capture: FIXTURE_CAPTURE_OK,
      request: fixtureRequest(NO_FINDINGS_REVIEW),
      progress,
    });
    expect(result.ok).toBe(true);
    expect(result.degraded).toBe(false);
    expect(result.cycles).toHaveLength(1);
    expect(result.cycles[0]!.repairs).toEqual([]);
    expect(events).toContain('complete:false');
  });
});

describe('HumanLens orchestration: a finding with a valid repair is applied through the real validated pipeline', () => {
  it('applies the repair via translateProposal/applyTranslation (one undo step) and revalidates', async () => {
    const w = world();
    const store = new WorldStore(w);
    const ctx = buildWorldContext(w);
    const ref = ctx.entities.find((e) => e.archetype?.startsWith('asset.') || e.archetype?.startsWith('arch.'))!.ref;
    const review = {
      summary: 'FIXTURE: one entity reads oddly bright for the requested mood.',
      degraded: false,
      findings: [
        {
          id: 'f1',
          category: 'aesthetics',
          severity: 'warning',
          message: 'FIXTURE finding: this entity is too bright for the requested warm mood.',
          evidence: 'FIXTURE evidence: the fixture image shows it at full emissive intensity.',
          affectedRef: ref,
          confidence: 0.7,
          verification: 'Re-render and check the glow value.',
          repair: { op: 'glow', target: ref, glow: 1 },
        },
      ],
    };
    const seqBefore = store.getState().seq;
    const result = await runHumanLensReview({ store, worldId: 'w1', prompt: 'FIXTURE prompt', requirements: [], capture: FIXTURE_CAPTURE_OK, request: fixtureRequest(review) });
    expect(result.ok).toBe(true);
    expect(result.cycles[0]!.repairs).toEqual([{ findingId: 'f1', operation: { op: 'glow', target: ref, glow: 1 }, status: 'applied' }]);
    // One real undo step was pushed onto the live store (the same mechanism a Director edit uses).
    expect(store.getState().seq).toBe(seqBefore + 1);
    // Undo is itself one seq (WW-007: each undo/redo consumes a seq), but restores the entity's
    // prior state exactly.
    const glowBefore = w.entities[ctx.refs.get(ref)!]?.components.visual?.emissiveIntensity;
    expect(store.undo()).toBe(true);
    expect(store.getState().entities[ctx.refs.get(ref)!]?.components.visual?.emissiveIntensity).toBe(glowBefore);
  });

  it('a repair targeting a PINNED entity is rejected outright and the entity is left completely unchanged (mandatory user requirement preserved)', async () => {
    const w = world();
    const store = new WorldStore(w);
    const ctx = buildWorldContext(w);
    const target = ctx.entities.find((e) => e.archetype?.startsWith('asset.') || e.archetype?.startsWith('arch.'))!;
    const targetId = ctx.refs.get(target.ref)!;
    // Pin it exactly as the Inspector panel would (src/ui/inspector.ts dispatches the same event).
    store.dispatch({ type: 'entity/pinnedChanged', id: targetId, pinned: true, source: 'user' });
    const before = store.getState().entities[targetId]!;
    const review = {
      summary: 'FIXTURE: HumanLens suggests hiding this pinned entity.',
      degraded: false,
      findings: [{ id: 'f1', category: 'aesthetics', severity: 'critical', message: 'FIXTURE: this entity clashes with the requested mood.', evidence: 'FIXTURE evidence.', confidence: 0.9, verification: 'x', affectedRef: target.ref, repair: { op: 'hide', target: target.ref } }],
    };
    const seqBefore = store.getState().seq;
    const result = await runHumanLensReview({ store, worldId: 'w1', prompt: 'FIXTURE prompt', requirements: ['Keep the pinned entity exactly as it is.'], capture: FIXTURE_CAPTURE_OK, request: fixtureRequest(review) });
    expect(result.ok).toBe(true);
    expect(result.cycles[0]!.repairs[0]!.status).toBe('rejected');
    expect(result.cycles[0]!.repairs[0]!.reason).toMatch(/pinned/i);
    // Nothing was dispatched: not the store seq, not the entity's own state.
    expect(store.getState().seq).toBe(seqBefore);
    const after = store.getState().entities[targetId]!;
    expect(after).toBe(before); // same object reference: the reducer's unchanged-entity-keeps-reference rule
    expect(after.components.visual?.visible).toBe(before.components.visual?.visible);
    expect(after.pinned).toBe(true);
  });

  it('a finding whose repair cannot be applied (pinned target) is reported as rejected, not silently dropped', async () => {
    const w = world();
    const store = new WorldStore(w);
    const ctx = buildWorldContext(w);
    const pinnedRef = ctx.entities.find((e) => e.pinned)?.ref;
    const targetRef = pinnedRef ?? ctx.entities[0]!.ref;
    const review = {
      summary: 'FIXTURE review',
      degraded: false,
      findings: [{ id: 'f1', category: 'geometry', severity: 'warning', message: 'x', evidence: 'x', confidence: 0.5, verification: 'x', affectedRef: targetRef, repair: { op: 'hide', target: targetRef } }],
    };
    // Force a rejection deterministically by hiding, then re-hiding (a no-op the reducer rejects)
    // regardless of whether the fixture world happens to have a pinned entity.
    store.dispatch({ type: 'entity/visualChanged', id: ctx.refs.get(targetRef)!, patch: { visible: false }, source: 'user' });
    const seqBefore = store.getState().seq;
    const result = await runHumanLensReview({ store, worldId: 'w1', prompt: 'FIXTURE prompt', requirements: [], capture: FIXTURE_CAPTURE_OK, request: fixtureRequest(review) });
    expect(result.cycles[0]!.repairs[0]!.status).toBe('rejected');
    expect(result.cycles[0]!.repairs[0]!.reason).toBeTruthy();
    expect(store.getState().seq).toBe(seqBefore); // nothing was applied
  });

  it('one cycle with TWO repairs, one of which targets a pinned entity: the WHOLE batch is rejected (all-or-nothing), not just the bad half', async () => {
    const w = world();
    const store = new WorldStore(w);
    const ctx = buildWorldContext(w);
    const refs = ctx.entities.filter((e) => e.archetype?.startsWith('asset.') || e.archetype?.startsWith('arch.'));
    const pinnedTarget = refs[0]!;
    const okTarget = refs.find((e) => e.ref !== pinnedTarget.ref) ?? pinnedTarget;
    store.dispatch({ type: 'entity/pinnedChanged', id: ctx.refs.get(pinnedTarget.ref)!, pinned: true, source: 'user' });
    const okId = ctx.refs.get(okTarget.ref)!;
    const before = store.getState().entities[okId]!;
    const review = {
      summary: 'FIXTURE: two findings in one cycle.',
      degraded: false,
      findings: [
        { id: 'f1', category: 'aesthetics', severity: 'warning', message: 'FIXTURE', evidence: 'FIXTURE', confidence: 0.6, verification: 'x', affectedRef: okTarget.ref, repair: { op: 'glow', target: okTarget.ref, glow: 1.2 } },
        { id: 'f2', category: 'aesthetics', severity: 'warning', message: 'FIXTURE', evidence: 'FIXTURE', confidence: 0.6, verification: 'x', affectedRef: pinnedTarget.ref, repair: { op: 'hide', target: pinnedTarget.ref } },
      ],
    };
    const seqBefore = store.getState().seq;
    const result = await runHumanLensReview({ store, worldId: 'w1', prompt: 'FIXTURE prompt', requirements: [], capture: FIXTURE_CAPTURE_OK, request: fixtureRequest(review) });
    expect(result.ok).toBe(true);
    // Both repairs are reported as rejected: translateProposal's all-or-nothing rule means the
    // valid 'glow' operation is never applied just because another operation in the same batch
    // targeted a pinned entity.
    expect(result.cycles[0]!.repairs.every((r) => r.status === 'rejected')).toBe(true);
    expect(store.getState().seq).toBe(seqBefore);
    expect(store.getState().entities[okId]).toBe(before); // the "good" repair was NOT applied on its own
  });
});

describe('HumanLens orchestration: request/response failure handling', () => {
  it('a failed HumanLens request is reported as degraded, not as an error, not fabricated', async () => {
    const store = new WorldStore(world());
    const result = await runHumanLensReview({ store, worldId: 'w1', prompt: 'FIXTURE prompt', requirements: [], capture: FIXTURE_CAPTURE_OK, request: fixtureRequestFails('FIXTURE: NOT_LIVE (recorded mode).') });
    expect(result.ok).toBe(true);
    expect(result.degraded).toBe(true);
    expect(result.skippedReason).toMatch(/NOT_LIVE/);
  });

  it('an invalid review shape is reported as degraded, never trusted', async () => {
    const store = new WorldStore(world());
    const result = await runHumanLensReview({ store, worldId: 'w1', prompt: 'FIXTURE prompt', requirements: [], capture: FIXTURE_CAPTURE_OK, request: fixtureRequest({ not: 'a valid review' }) });
    expect(result.degraded).toBe(true);
    expect(result.skippedReason).toMatch(/validation/);
  });

  it('a review with degraded:true is passed through as degraded even though the request itself succeeded', async () => {
    const store = new WorldStore(world());
    const result = await runHumanLensReview({ store, worldId: 'w1', prompt: 'FIXTURE prompt', requirements: [], capture: FIXTURE_CAPTURE_OK, request: fixtureRequest({ summary: 'FIXTURE: only one view could be rendered.', degraded: true, findings: [] }) });
    expect(result.degraded).toBe(true);
  });
});

describe('HumanLens orchestration: bounded cycles', () => {
  it('never exceeds HUMANLENS_LIMITS.maxRepairCycles even if every cycle keeps finding repairable issues', async () => {
    const store = new WorldStore(world());
    const ctx = buildWorldContext(store.getState());
    const ref = ctx.entities[0]!.ref;
    let calls = 0;
    const alwaysRepairable = async () => {
      calls++;
      return { ok: true as const, mode: 'recorded' as const, requestId: `fixture-${calls}`, reviewRaw: { summary: 'FIXTURE: always finds something', degraded: false, findings: [{ id: `f${calls}`, category: 'aesthetics', severity: 'info', message: 'x', evidence: 'x', confidence: 0.5, verification: 'x', affectedRef: ref, repair: { op: 'glow', target: ref, glow: calls % 10 } }] } };
    };
    const result = await runHumanLensReview({ store, worldId: 'w1', prompt: 'FIXTURE prompt', requirements: [], capture: FIXTURE_CAPTURE_OK, request: alwaysRepairable, maxCycles: 2 });
    expect(result.cycles.length).toBeLessThanOrEqual(HUMANLENS_LIMITS.maxRepairCycles);
    expect(calls).toBeLessThanOrEqual(HUMANLENS_LIMITS.maxRepairCycles);
  });

  it('cancellation stops the loop promptly and is reported, not retried', async () => {
    const store = new WorldStore(world());
    const controller = new AbortController();
    controller.abort();
    const result = await runHumanLensReview({ store, worldId: 'w1', prompt: 'FIXTURE prompt', requirements: [], capture: FIXTURE_CAPTURE_OK, request: fixtureRequest(NO_FINDINGS_REVIEW), signal: controller.signal });
    expect(result.ok).toBe(false);
    expect(result.skippedReason).toBe('cancelled');
  });
});

describe('revalidateLive: live-world geometry check reused from existing read-only queries', () => {
  it('reports no issues for a freshly built, unmodified engine world', () => {
    const w = world();
    const v = revalidateLive(w);
    expect(v.ok).toBe(true);
    expect(v.issues).toEqual([]);
  });
});

describe('HumanLens orchestration: user-approval gate (recommend, do not auto-apply)', () => {
  function repairableReview(ref: string) {
    return {
      summary: 'FIXTURE: one entity reads oddly bright for the requested mood.',
      degraded: false,
      findings: [
        {
          id: 'f1',
          category: 'aesthetics',
          severity: 'warning',
          message: 'FIXTURE finding: this entity is too bright.',
          evidence: 'FIXTURE evidence.',
          affectedRef: ref,
          confidence: 0.7,
          verification: 'Re-render and check the glow value.',
          repair: { op: 'glow', target: ref, glow: 1 },
        },
      ],
    };
  }

  it('applies nothing and reports the batch as skipped when the user declines', async () => {
    const w = world();
    const store = new WorldStore(w);
    const ctx = buildWorldContext(w);
    const ref = ctx.entities.find((e) => e.archetype?.startsWith('asset.') || e.archetype?.startsWith('arch.'))!.ref;
    const seqBefore = store.getState().seq;
    let seen: unknown;
    const result = await runHumanLensReview({
      store,
      worldId: 'w1',
      prompt: 'FIXTURE prompt',
      requirements: [],
      capture: FIXTURE_CAPTURE_OK,
      request: fixtureRequest(repairableReview(ref)),
      approve: (proposal) => {
        seen = proposal;
        return false;
      },
    });
    expect(result.approval).toBe('declined');
    expect(result.degraded).toBe(true);
    expect(result.cycles[0]!.repairs[0]!.status).toBe('skipped');
    expect(store.getState().seq).toBe(seqBefore); // the world is untouched
    // The proposal shown to the user names the concrete action and finding.
    expect(seen).toMatchObject({ repairs: [{ findingId: 'f1', action: expect.stringContaining('glow') }] });
  });

  it('applies the batch when the user approves, exactly as the auto path would', async () => {
    const w = world();
    const store = new WorldStore(w);
    const ctx = buildWorldContext(w);
    const ref = ctx.entities.find((e) => e.archetype?.startsWith('asset.') || e.archetype?.startsWith('arch.'))!.ref;
    const seqBefore = store.getState().seq;
    const result = await runHumanLensReview({
      store,
      worldId: 'w1',
      prompt: 'FIXTURE prompt',
      requirements: [],
      capture: FIXTURE_CAPTURE_OK,
      request: fixtureRequest(repairableReview(ref)),
      approve: () => true,
    });
    expect(result.approval).toBe('approved');
    expect(result.cycles[0]!.repairs[0]!.status).toBe('applied');
    expect(store.getState().seq).toBe(seqBefore + 1); // one real undo step, user-approved
  });

  it('treats a throwing approval UI as "not approved", never as consent', async () => {
    const w = world();
    const store = new WorldStore(w);
    const ctx = buildWorldContext(w);
    const ref = ctx.entities.find((e) => e.archetype?.startsWith('asset.') || e.archetype?.startsWith('arch.'))!.ref;
    const seqBefore = store.getState().seq;
    const result = await runHumanLensReview({
      store,
      worldId: 'w1',
      prompt: 'FIXTURE prompt',
      requirements: [],
      capture: FIXTURE_CAPTURE_OK,
      request: fixtureRequest(repairableReview(ref)),
      approve: () => {
        throw new Error('dialog failed');
      },
    });
    expect(result.approval).toBe('declined');
    expect(store.getState().seq).toBe(seqBefore);
  });
});
