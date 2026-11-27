import { describe, expect, it } from 'vitest';
import { buildGeminiBody, retrievalHintFor, SYSTEM_INSTRUCTION, systemInstructionFor } from './prompt';

const world = { worldName: 'Test', biome: 'test', entityCount: 0, entities: [] };

describe('retrievalHintFor (Priority 5: Context Engineering for edit and morph)', () => {
  it('returns null for task "create" (scene creation already has its own richer retrieval pass)', () => {
    expect(retrievalHintFor('create', 'A research lab with workbenches')).toBeNull();
  });

  it('returns null for an edit prompt with no scenekit-relevant words (a crystal-kingdom edit)', () => {
    expect(retrievalHintFor('edit', 'Move the crystal spire to the left')).toBeNull();
    expect(retrievalHintFor('morph', 'Lift the floating isles into violet dusk')).toBeNull();
  });
  it('is a lexical match, not semantic: "sink" the verb in a morph prompt can match the "sink" fixture tag (a known limitation of word-level retrieval, documented rather than hidden)', () => {
    const hint = retrievalHintFor('morph', 'Sink the kingdom into violet dusk');
    expect(hint).toMatch(/sink/);
  });

  it('surfaces matching catalog entries for an edit that names a real scenekit asset', () => {
    const hint = retrievalHintFor('edit', 'Add a sofa and a bookshelf near the window');
    expect(hint).not.toBeNull();
    expect(hint).toMatch(/sofa/);
    expect(hint).toMatch(/bookshelf/);
  });

  it('surfaces typology guidance for an edit that names a known building type', () => {
    const hint = retrievalHintFor('edit', 'Make this feel like a research laboratory');
    expect(hint).not.toBeNull();
    expect(hint).toMatch(/workbench/i);
  });

  it('never claims to change the allowed operations or schema', () => {
    const hint = retrievalHintFor('edit', 'Add a sofa');
    expect(hint).toMatch(/does not change the allowed operations/);
  });
});

describe('buildGeminiBody: retrieval hint placement (Priority 5)', () => {
  it('keeps SYSTEM_INSTRUCTION identical for create and edit regardless of prompt content (existing contract)', () => {
    expect(systemInstructionFor('create')).toBe(SYSTEM_INSTRUCTION);
    expect(systemInstructionFor('edit')).toBe(SYSTEM_INSTRUCTION);
    expect(buildGeminiBody({ mode: 'create', prompt: 'Add a research lab with workbenches', world }).systemInstruction.parts[0]!.text).toBe(SYSTEM_INSTRUCTION);
    expect(buildGeminiBody({ mode: 'edit', prompt: 'Add a research lab with workbenches', world }).systemInstruction.parts[0]!.text).toBe(SYSTEM_INSTRUCTION);
  });

  it('puts the retrieval hint in the user turn JSON, never in the system instruction', () => {
    const body = buildGeminiBody({ mode: 'edit', prompt: 'Add a sofa and a bookshelf', world });
    const userTurn = JSON.parse(body.contents[0]!.parts[0]!.text);
    expect(userTurn.relevantCatalogContext).toMatch(/sofa/);
    expect(body.systemInstruction.parts[0]!.text).not.toMatch(/relevantCatalogContext/);
  });

  it('omits relevantCatalogContext entirely for a prompt with no match (create, or an irrelevant edit)', () => {
    const createBody = buildGeminiBody({ mode: 'create', prompt: 'Add a sofa', world });
    const createTurn = JSON.parse(createBody.contents[0]!.parts[0]!.text);
    expect('relevantCatalogContext' in createTurn).toBe(false);

    const editBody = buildGeminiBody({ mode: 'edit', prompt: 'Move the crystal spire left', world });
    const editTurn = JSON.parse(editBody.contents[0]!.parts[0]!.text);
    expect('relevantCatalogContext' in editTurn).toBe(false);
  });

  it('does not affect the response schema or generation config', () => {
    const body = buildGeminiBody({ mode: 'edit', prompt: 'Add a sofa', world });
    expect(body.generationConfig.responseSchema.required).toEqual(['summary', 'operations']);
  });
});
