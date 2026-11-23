/**
 * Showcase worlds: fixed prompts and seeds run through the same deterministic
 * planners and validation as any generated world. They are reproducible, and
 * honestly labelled: no AI is involved in building them.
 */
import { generateWorldDeterministic } from './generate';
import type { WorldBlueprint } from './types';

export interface ShowcaseSpec {
  readonly id: 'verdant-village';
  readonly title: string;
  readonly titleAr: string;
  readonly description: string;
  readonly prompt: string;
  readonly seed: number;
}

/**
 * Verdant Village: cottages beside a river with a waterfall and a bridge, a
 * windmill landmark, forest and flower meadows, at golden hour. Seed 2 gives a
 * composition-first candidate with no validation errors or warnings (checked
 * by showcase.test.ts on every run).
 */
export const VERDANT_VILLAGE: ShowcaseSpec = {
  id: 'verdant-village',
  title: 'Verdant Village',
  titleAr: 'القرية الخضراء',
  description:
    'A peaceful village of cottages in lush countryside beside a river and waterfall, crossed by a stone bridge, with a windmill, forest and flower meadows at golden hour.',
  prompt: 'A peaceful village of six cottages in lush countryside beside a river with a waterfall, a stone bridge, a windmill, a forest, flower meadows and villagers at sunset',
  seed: 2,
};

export type ShowcaseResult = { readonly ok: true; readonly blueprint: WorldBlueprint } | { readonly ok: false; readonly message: string };

/**
 * Plans the showcase deterministically and returns its composition-first
 * candidate (the cinematic one), or the recommended one if that is invalid.
 * Only a candidate with no validation errors is ever returned.
 */
export function buildShowcase(spec: ShowcaseSpec = VERDANT_VILLAGE): ShowcaseResult {
  const result = generateWorldDeterministic({ prompt: spec.prompt, seed: spec.seed });
  if (!result.ok) return { ok: false, message: result.message };
  const valid = result.candidates.filter((c) => c.report.valid);
  const pick = valid.find((c) => c.strategy === 'composition-first') ?? valid.find((c) => c.strategy === result.comparison.preferred) ?? valid[0];
  if (!pick) return { ok: false, message: 'The showcase did not produce a valid world.' };
  const bp = pick.blueprint;
  return {
    ok: true,
    blueprint: {
      ...bp,
      identity: {
        ...bp.identity,
        title: spec.title,
        description: spec.description,
        generator: { ...bp.identity.generator, note: `Showcase world "${spec.title}", planned deterministically from a fixed prompt and seed ${spec.seed}. Not AI.` },
      },
    },
  };
}
