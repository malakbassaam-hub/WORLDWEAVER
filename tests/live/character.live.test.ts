/**
 * LIVE Gemini check for Living Characters (sprint 2026-11-24 §6). One request,
 * hard cap of 3 upstream attempts (transient retry), BLOCKED without a key.
 * The character is a Verdant Village villager; its only memory comes from a
 * real ledger entry. Results go to test-results/live-character.json.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { afterAll, describe, expect, it } from 'vitest';
import { buildLedger } from '../../src/core/ledger';
import { WorldStore } from '../../src/core/store';
import { applyTranslation } from '../../src/director/apply';
import { listCharacters, observedMemories, talkToCharacter } from '../../src/director/characterTalk';
import { requestCharacterTurn } from '../../src/director/client';
import { buildWorldContext } from '../../src/director/context';
import { translateProposal } from '../../src/director/translate';
import { validateProposal } from '../../src/director/validate';
import { buildShowcase } from '../../src/worldgen/showcase';
import { buildGeneratedWorld } from '../../src/worldgen/session';
import { createDirectorServer, readConfig } from '../../server/director/index';
import type { FetchLike } from '../../server/director/gemini';

const KEY_PRESENT = Boolean(process.env.GEMINI_API_KEY?.trim());
const MAX_UPSTREAM = 3;
let upstream = 0;
let result: Record<string, unknown> = {};

describe.skipIf(!KEY_PRESENT)('LIVE Gemini: Living Character turn', () => {
  afterAll(() => {
    mkdirSync('test-results', { recursive: true });
    writeFileSync('test-results/live-character.json', JSON.stringify({ when: new Date().toISOString(), upstreamAttempts: upstream, ...result }, null, 2));
  });

  it('answers in character, grounded in its one real memory', async () => {
    const capped: FetchLike = (input, init) => {
      if (upstream >= MAX_UPSTREAM) return Promise.reject(new Error('cap'));
      upstream += 1;
      return fetch(input, init) as unknown as ReturnType<FetchLike>;
    };
    const config = readConfig(process.env);
    const server = await createDirectorServer({ config, fetchImpl: capped, logger: { info: () => undefined } });
    try {
      const s = buildShowcase();
      if (!s.ok) throw new Error(s.message);
      const b = buildGeneratedWorld(s.blueprint, -17);
      if (!b.ok) throw new Error(b.reason);
      const store = new WorldStore(b.world);
      const ch = listCharacters(b.world)[0]!;
      const near = buildWorldContext(b.world).entities.find((e) => e.ref !== ch.ref && !e.pinned)!.ref;
      const v = validateProposal({ summary: 'Renamed a landmark.', operations: [{ op: 'rename', target: near, name: 'Lantern Hall' }] });
      if (!v.ok) throw new Error('invalid');
      applyTranslation(store, translateProposal(b.world, v.proposal), { mode: 'recorded' });
      const ledger = buildLedger(b.world, store.getLog());
      const memories = observedMemories(store.getState(), ledger, ch.id);
      const out = await talkToCharacter(store.getState(), ledger, ch.id, 'Hello! What has changed around here lately?', (body, signal) => requestCharacterTurn(body, { signal, fetchImpl: (i, init) => fetch(`${server.url}${i}`, init) }), new AbortController().signal);
      result = { character: ch.name, memories: memories.map((m) => m.text), outcome: out };
      expect(out.ok, JSON.stringify(out)).toBe(true);
    } finally {
      await server.close();
    }
  }, 120_000);
});

describe.skipIf(KEY_PRESENT)('LIVE Gemini Living Character: BLOCKED', () => {
  it('is BLOCKED because GEMINI_API_KEY is not set (no live calls made)', () => {
    mkdirSync('test-results', { recursive: true });
    writeFileSync('test-results/live-character.json', JSON.stringify({ when: new Date().toISOString(), status: 'BLOCKED', reason: 'GEMINI_API_KEY not set', upstreamAttempts: 0 }, null, 2));
    expect(upstream).toBe(0);
  });
});
