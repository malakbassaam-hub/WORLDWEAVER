/**
 * Semantic acceptance gate (rescue, priority 4): reject a world that does not
 * actually contain what the prompt asked for, BEFORE it is presented. This is a
 * deterministic check over the constructed blueprint (not the model's prose), so
 * a "castle" request that produced houses is caught and reported as unsupported
 * rather than silently shown.
 *
 * The gate never mutates the world; it returns the issues so the caller can show
 * a clear unsupported/partial state (and, where possible, try the other strategy).
 */
import type { Interpretation } from './interpret';
import type { ConceptId, WorldBlueprint } from './types';

/** Concepts the gate can verify against the constructed blueprint. */
const STRUCTURE_KINDS: Readonly<Record<string, string>> = {
  castle: 'castle', tower: 'tower', temple: 'temple', house: 'house',
  ruins: 'ruins', windmill: 'windmill', lighthouse: 'lighthouse', monument: 'monument',
};

export interface SemanticCheck {
  readonly ok: boolean;
  /** Missing/violated requirements, in plain English. */
  readonly issues: readonly string[];
}

/** True when the blueprint actually contains the requested concept. */
function satisfies(bp: WorldBlueprint, concept: ConceptId): boolean {
  // Towers are folded into a castle silhouette, so a castle satisfies a tower request.
  if (concept === 'tower') return bp.structures.some((s) => s.structureKind === 'tower' || s.structureKind === 'castle');
  if (concept in STRUCTURE_KINDS) return bp.structures.some((s) => s.structureKind === STRUCTURE_KINDS[concept]);
  switch (concept) {
    case 'island':
    case 'sea':
      return bp.terrain.islandRadius !== null;
    case 'mountain':
    case 'hill':
    case 'cliff':
    case 'valley':
      return bp.terrain.regions.length > 0;
    case 'waterfall':
      return bp.water.waterfalls.length > 0;
    case 'river':
      return bp.water.rivers.length > 0;
    case 'lake':
      return bp.water.lakes.length > 0;
    case 'forest':
    case 'tree':
    case 'flowers':
      return bp.vegetation.length > 0;
    default:
      return true; // facets (biome/theme/time/weather) and unsupported concepts are not gated here
  }
}

/**
 * Checks the preferred blueprint against the requested requirements. Only
 * non-negated requirements with a positive count are enforced. Returns ok=false
 * with the missing concepts when the world does not contain what was asked.
 */
export function checkSemantics(bp: WorldBlueprint, interpretation: Interpretation): SemanticCheck {
  const issues: string[] = [];
  for (const r of interpretation.requirements) {
    if (r.negated || r.count <= 0) continue;
    if (!satisfies(bp, r.concept)) {
      issues.push(`The world does not contain the requested ${r.concept}.`);
    }
  }
  return { ok: issues.length === 0, issues };
}