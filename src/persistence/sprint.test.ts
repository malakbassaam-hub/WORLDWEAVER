/**
 * Sprint 2026-11-24 §9: persistence regression for this sprint's state.
 * A generated world edited by the Director (including the new scale
 * operation) saves and loads exactly, with its terrain blueprint.
 *
 * Documented limitation (unchanged, see saveFile.ts header): undo/redo
 * history, the session log, the Causal Ledger and Parallel Futures are NOT
 * saved. After a reload the ledger starts from the loaded world as genesis.
 */
import { describe, expect, it } from 'vitest';
import { WorldStore } from '../core/store';
import { buildLedger } from '../core/ledger';
import { applyTranslation } from '../director/apply';
import { buildWorldContext } from '../director/context';
import { translateProposal } from '../director/translate';
import { validateProposal } from '../director/validate';
import { buildShowcase } from '../worldgen/showcase';
import { buildGeneratedWorld } from '../worldgen/session';
import { parseSaveFile, sameWorld, serializeWorld } from './saveFile';

describe('persistence of an edited generated world', () => {
  it('round-trips a scaled entity and the terrain blueprint exactly; history is not carried over', () => {
    const showcase = buildShowcase();
    if (!showcase.ok) throw new Error(showcase.message);
    const built = buildGeneratedWorld(showcase.blueprint, -17);
    if (!built.ok) throw new Error(built.reason);
    const store = new WorldStore(built.world);
    const ref = buildWorldContext(built.world).entities.find((e) => !e.pinned)!.ref;
    const v = validateProposal({ summary: 'Bigger.', operations: [{ op: 'scale', target: ref, factor: 1.5 }] });
    if (!v.ok) throw new Error('invalid');
    expect(applyTranslation(store, translateProposal(built.world, v.proposal), { mode: 'recorded' }).ok).toBe(true);
    const edited = store.getState();

    const saved = serializeWorld(edited, { savedAt: '2026-11-24T12:00:00.000Z', blueprint: showcase.blueprint });
    expect(saved.ok).toBe(true);
    if (!saved.ok) return;
    const loaded = parseSaveFile(saved.text);
    expect(loaded.ok).toBe(true);
    if (!loaded.ok) return;
    expect(sameWorld(loaded.world, edited)).toBe(true);
    const id = buildWorldContext(built.world).refs.get(ref)!;
    expect(loaded.world.entities[id]!.components.transform.scale).toEqual(edited.entities[id]!.components.transform.scale);
    expect(loaded.blueprint?.identity.id).toBe(showcase.blueprint.identity.id);

    // The loaded world is a new genesis: no entries, nothing invented.
    const fresh = new WorldStore(loaded.world);
    expect(fresh.getLog()).toHaveLength(0);
    expect(buildLedger(loaded.world, fresh.getLog()).entries).toHaveLength(0);
  });

  it('rejects a tampered save (checksum) instead of loading altered geometry', () => {
    const showcase = buildShowcase();
    if (!showcase.ok) throw new Error(showcase.message);
    const built = buildGeneratedWorld(showcase.blueprint, -17);
    if (!built.ok) throw new Error(built.reason);
    const saved = serializeWorld(built.world, { savedAt: null, blueprint: showcase.blueprint });
    if (!saved.ok) throw new Error('save failed');
    const data = JSON.parse(saved.text);
    const firstId = data.world.order[0];
    data.world.entities[firstId].components.transform.scale = [9, 9, 9];
    const loaded = parseSaveFile(JSON.stringify(data));
    expect(loaded.ok).toBe(false);
  });
});
