import { describe, expect, it } from 'vitest';
import { buildLedger } from '../core/ledger';
import { WorldStore } from '../core/store';
import { buildShowcase } from '../worldgen/showcase';
import { buildGeneratedWorld } from '../worldgen/session';
import { applyTranslation } from './apply';
import { listCharacters, observedMemories, OBSERVE_RADIUS, talkToCharacter } from './characterTalk';
import type { ClientResult } from './client';
import { buildWorldContext } from './context';
import { translateProposal } from './translate';
import { validateProposal } from './validate';
import { worldPose } from '../core/pose';

function village() {
  const showcase = buildShowcase();
  if (!showcase.ok) throw new Error(showcase.message);
  const built = buildGeneratedWorld(showcase.blueprint, -17);
  if (!built.ok) throw new Error(built.reason);
  return built.world;
}

function edit(store: WorldStore, ops: unknown[]) {
  const v = validateProposal({ summary: 'Edit.', operations: ops });
  if (!v.ok) throw new Error(JSON.stringify(v.errors));
  const r = applyTranslation(store, translateProposal(store.getState(), v.proposal), { mode: 'recorded' });
  if (!r.ok) throw new Error('apply failed');
}

const ok = (text: string): ClientResult => ({ ok: true, mode: 'live', requestId: 'r1', text, model: 'gemini-test' });

describe('Living Characters: profiles and observed memory', () => {
  it('finds the generated characters with their roles', () => {
    const chars = listCharacters(village());
    expect(chars.length).toBeGreaterThan(0);
    for (const c of chars) {
      expect(c.ref).toMatch(/^e\d+$/);
      expect(c.name.length).toBeGreaterThan(0);
    }
  });

  it('remembers nearby changes still in effect, forgets undone ones, ignores far-away ones', () => {
    const initial = village();
    const store = new WorldStore(initial);
    const ch = listCharacters(initial)[0]!;
    const ctx = buildWorldContext(initial);
    const me = worldPose(initial, ch.id)!.position;
    const dist = (ref: string) => {
      const p = worldPose(initial, ctx.refs.get(ref)!)!.position;
      return Math.hypot(p[0] - me[0], p[2] - me[2]);
    };
    const nearRef = ctx.entities.find((e) => e.ref !== ch.ref && !e.pinned && dist(e.ref) <= OBSERVE_RADIUS * 0.5)!.ref;
    const farRef = ctx.entities.find((e) => !e.pinned && dist(e.ref) > OBSERVE_RADIUS * 1.5)?.ref;

    edit(store, [{ op: 'rename', target: nearRef, name: 'The Old Mill' }]);
    if (farRef) edit(store, [{ op: 'rename', target: farRef, name: 'Far Thing' }]);
    edit(store, [{ op: 'scale', target: nearRef, factor: 2 }]);
    store.undo(); // the scale is undone: not a memory

    const ledger = buildLedger(initial, store.getLog());
    const memories = observedMemories(store.getState(), ledger, ch.id);
    expect(memories).toHaveLength(1);
    expect(memories[0]!.causedBySeq).toBe(ledger.entries[0]!.seqAfter);
    // Deterministic: same history, same memories.
    expect(observedMemories(store.getState(), buildLedger(initial, store.getLog()), ch.id)).toEqual(memories);
  });
});

describe('Living Characters: one turn', () => {
  it('sends the profile, ledger memories and world; returns a validated reply and an unapplied proposal', async () => {
    const initial = village();
    const store = new WorldStore(initial);
    const ch = listCharacters(initial)[0]!;
    const target = buildWorldContext(initial).entities.find((e) => !e.pinned && e.ref !== ch.ref)!.ref;
    let sent: unknown = null;
    const out = await talkToCharacter(
      store.getState(),
      buildLedger(initial, store.getLog()),
      ch.id,
      'Could you make that brighter?',
      async (body) => {
        sent = body;
        return ok(JSON.stringify({ reply: 'Of course, look over there.', proposal: { summary: 'Brighter.', operations: [{ op: 'glow', target, glow: 3 }] } }));
      },
      new AbortController().signal,
    );
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect(out.reply).toBe('Of course, look over there.');
    expect(out.translation?.applicable).toBe(true);
    expect(store.getLog()).toHaveLength(0); // nothing applied without review
    expect(sent).toMatchObject({ character: { ref: ch.ref, name: ch.name }, message: 'Could you make that brighter?', memories: [] });
  });

  it('never shows invalid, non-live or unsafe replies as a character speaking', async () => {
    const initial = village();
    const ch = listCharacters(initial)[0]!;
    const ledger = buildLedger(initial, []);
    const run = (r: ClientResult) => talkToCharacter(initial, ledger, ch.id, 'Hello', async () => r, new AbortController().signal);
    expect(await run({ ok: false, code: 'NOT_LIVE', message: 'Living Characters need live Gemini.', issues: [] })).toMatchObject({ ok: false, code: 'NOT_LIVE' });
    expect(await run({ ok: true, mode: 'recorded', requestId: 'r', text: '{"reply":"hi"}' })).toMatchObject({ ok: false, code: 'NOT_LIVE' });
    expect(await run(ok('not json'))).toMatchObject({ ok: false, code: 'INVALID_REPLY' });
    expect(await run(ok(JSON.stringify({ reply: 'evil\u202e' })))).toMatchObject({ ok: false, code: 'INVALID_REPLY' });
    expect(await run(ok(JSON.stringify({ reply: 'x'.repeat(601) })))).toMatchObject({ ok: false, code: 'INVALID_REPLY' });
    expect(await run(ok(JSON.stringify({ reply: 'ok', proposal: { summary: 'x', operations: [{ op: 'explode' }] } })))).toMatchObject({ ok: false, code: 'INVALID_REPLY' });
  });

  it('refuses entities that are not characters and empty messages', async () => {
    const initial = village();
    const ledger = buildLedger(initial, []);
    const notChar = buildWorldContext(initial).entities.find((e) => !listCharacters(initial).some((c) => c.ref === e.ref))!;
    const id = buildWorldContext(initial).refs.get(notChar.ref)!;
    const never = async (): Promise<ClientResult> => {
      throw new Error('must not be called');
    };
    expect(await talkToCharacter(initial, ledger, id, 'Hi', never, new AbortController().signal)).toMatchObject({ ok: false, code: 'NOT_A_CHARACTER' });
    const ch = listCharacters(initial)[0]!;
    expect(await talkToCharacter(initial, ledger, ch.id, '   ', never, new AbortController().signal)).toMatchObject({ ok: false, code: 'INVALID_PROMPT' });
  });
});
