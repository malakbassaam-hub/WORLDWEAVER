/**
 * Universal scene assembly (V3, Phase 4). Extends the proven WorldGen events
 * with dynamic-geometry entities for concepts the base catalog does not cover
 * (gateway, dome, tunnel, ...). The AI names the concept in the prompt; the
 * bridge composes a validated GeometrySpec and emits a `dyn.dynamic` entity, so
 * genuinely new structures appear in the RENDERED world — not just metadata.
 *
 * CRITICAL: every entity path (blueprint, solver, dynamic, alpine) must apply the
 * SAME `yOffset` (seaLevel) the terrain uses, or objects float/sink.
 */
import { asEntityId, type EntityDraft, type WorldEvent } from '../core/types';
import { blueprintToEvents, sampleHeightfield, worldFromEvents, type AdapterOptions } from './adapter';
import { conceptsInPrompt, specForConcept, type DynamicConcept } from './dynamicSpecs';
import { solveEnvironment, solveLayout, sampleHeight } from './layoutSolver';
import { compositionEvents } from './sceneComposition';
import type { GeometrySpec } from './geometrySpec';
import type { WorldBlueprint } from './types';

const DYN_KIND = 'dyn';

function dynEntity(concept: DynamicConcept, index: number, spec: ReturnType<typeof specForConcept>, at: [number, number], yOffset: number): EntityDraft {
  return {
    id: asEntityId(`dyn-${concept}-${index}`),
    name: `${concept} ${index + 1}`,
    kind: DYN_KIND,
    parentId: null,
    pinned: false,
    tags: ['worldgen', `dyn-spec:${JSON.stringify(spec)}`],
    components: {
      transform: { position: [at[0], yOffset, at[1]], rotation: [0, 0, 0], scale: [1, 1, 1] },
      visual: { archetype: 'dyn.dynamic', color: '#cccccc', emissive: '#000000', emissiveIntensity: 0, visible: true },
    },
  };
}

/**
 * Builds the full event list for a blueprint + prompt: the base WorldGen events
 * plus one dynamic entity per detected concept. Deterministic; no AI code.
 */
export function universalEvents(bp: WorldBlueprint, prompt: string, interpretation?: { readonly geometry?: GeometrySpec }, yOffset = 0): WorldEvent[] {
  // Pass yOffset to the base blueprint events too — otherwise every wg.* entity
  // floats by seaLevel relative to the terrain.
  const events: WorldEvent[] = blueprintToEvents(bp, { archetypes: 'semantic', yOffset });
  const hero = bp.structures.find((s) => s.isLandmark) ?? bp.structures[0];
  const hx = hero?.transform.position[0] ?? 0;
  const hz = hero?.transform.position[2] ?? 0;
  if (interpretation?.geometry && interpretation.geometry.nodes.length > 0) {
    events.push({ type: 'entity/added', entity: dynEntity('gateway', 0, interpretation.geometry, [hx + 18, hz], yOffset), source: 'system' });
    return events;
  }
  const concepts = conceptsInPrompt(prompt);
  concepts.forEach((concept, i) => {
    const angle = (i / Math.max(concepts.length, 1)) * Math.PI * 2;
    const at: [number, number] = [hx + Math.cos(angle) * 18, hz + Math.sin(angle) * 18];
    events.push({ type: 'entity/added', entity: dynEntity(concept, i, specForConcept(concept), at, yOffset), source: 'system' });
  });
  if (concepts.length === 0) {
    events.push(...compositionEvents(solveEnvironment(bp, prompt, bp.identity.seed, yOffset)));
    if (/village|chalet|hamlet|house|church|alpine/i.test(prompt)) {
      const spots = solveLayout(bp, [{ id: 'chalet', footprint: [8, 10] }], { seed: bp.identity.seed + 1, count: 4, margin: 3 });
      // solveLayout returns raw terrain height; add yOffset so chalets sit on the
      // rendered terrain, not at y=0.
      spots.forEach((p, i) => events.push({ type: 'entity/added', entity: alpineEntity('alpine.chalet', i, [p.position[0], p.position[1] + yOffset, p.position[2]], p.rotation), source: 'system' }));
      const hf = sampleHeightfield(bp, 129);
      const churchY = sampleHeight(hf, hx + 22, hz - 22) + yOffset;
      events.push({ type: 'entity/added', entity: alpineEntity('alpine.church', 99, [hx + 22, churchY, hz - 22], 0), source: 'system' });
    }
  }
  return events;
}

function alpineEntity(archetype: 'alpine.chalet' | 'alpine.church', i: number, at: readonly [number, number, number], rotation: number): EntityDraft {
  return {
    id: asEntityId(`alpine-${i}`),
    name: `${archetype} ${i + 1}`,
    kind: 'alpine',
    parentId: null,
    pinned: false,
    tags: ['worldgen', archetype],
    components: {
      transform: { position: at, rotation: [0, rotation, 0], scale: [1, 1, 1] },
      visual: { archetype, color: '#cccccc', emissive: '#000000', emissiveIntensity: 0, visible: true },
    },
  };
}

/** Builds a world from a blueprint + prompt using the universal (dynamic) events. */
export function universalWorld(bp: WorldBlueprint, prompt: string, options: AdapterOptions = {}) {
  const g = globalThis as { document?: { documentElement: { dataset: Record<string, string> } } };
  if (g.document) g.document.documentElement.dataset.wwLayout = 'asset-first-solver';
  const yOffset = options.yOffset ?? 0;
  return worldFromEvents(universalEvents(bp, prompt, undefined, yOffset), bp, options);
}