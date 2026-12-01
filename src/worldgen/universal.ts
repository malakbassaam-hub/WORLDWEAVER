/**
 * Universal scene assembly (V3, Phase 4). Extends the proven WorldGen events
 * with dynamic-geometry entities for concepts the base catalog does not cover
 * (gateway, dome, tunnel, ...). The AI names the concept in the prompt; the
 * bridge composes a validated GeometrySpec and emits a `dyn.dynamic` entity, so
 * genuinely new structures appear in the RENDERED world — not just metadata.
 */
import { asEntityId, type EntityDraft, type WorldEvent } from '../core/types';
import { blueprintToEvents } from './adapter';
import { conceptsInPrompt, specForConcept, type DynamicConcept } from './dynamicSpecs';
import type { WorldBlueprint } from './types';

const DYN_KIND = 'dyn';

function dynEntity(concept: DynamicConcept, index: number, spec: ReturnType<typeof specForConcept>, at: [number, number]): EntityDraft {
  return {
    id: asEntityId(`dyn-${concept}-${index}`),
    name: `${concept} ${index + 1}`,
    kind: DYN_KIND,
    parentId: null,
    pinned: false,
    tags: ['worldgen', `dyn-spec:${JSON.stringify(spec)}`],
    components: {
      transform: { position: [at[0], 0, at[1]], rotation: [0, 0, 0], scale: [1, 1, 1] },
      visual: { archetype: 'dyn.dynamic', color: '#cccccc', emissive: '#000000', emissiveIntensity: 0, visible: true },
    },
  };
}

/**
 * Builds the full event list for a blueprint + prompt: the base WorldGen events
 * plus one dynamic entity per detected concept. Deterministic; no AI code.
 */
export function universalEvents(bp: WorldBlueprint, prompt: string): WorldEvent[] {
  const events: WorldEvent[] = blueprintToEvents(bp, { archetypes: 'semantic' });
  const concepts = conceptsInPrompt(prompt);
  const hero = bp.structures.find((s) => s.isLandmark) ?? bp.structures[0];
  const hx = hero?.transform.position[0] ?? 0;
  const hz = hero?.transform.position[2] ?? 0;
  concepts.forEach((concept, i) => {
    const angle = (i / Math.max(concepts.length, 1)) * Math.PI * 2;
    const at: [number, number] = [hx + Math.cos(angle) * 18, hz + Math.sin(angle) * 18];
    events.push({ type: 'entity/added', entity: dynEntity(concept, i, specForConcept(concept), at), source: 'system' });
  });
  return events;
}