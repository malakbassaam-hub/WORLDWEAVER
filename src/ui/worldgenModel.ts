/**
 * World Generator view model (no DOM). Runs deterministic WorldGen and turns
 * the result into what the panel shows. Unit-tested in worldgenModel.test.ts.
 *
 * Honesty rule: this generator is a deterministic planner with a keyword
 * interpreter. Every view says so; nothing here calls a model or the network.
 */
import { generateWorldDeterministic, type Candidate, type GenerateResult } from '../worldgen/generate';
import { PROMPT_MAX_LENGTH } from '../worldgen/interpret';
import type { StrategyId, WorldBlueprint } from '../worldgen/types';

export const GENERATOR_LABEL = 'Deterministic planner · not AI';
export const SEED_MAX = 0xffffffff;
export { PROMPT_MAX_LENGTH };

export const STRATEGY_TITLES: Readonly<Record<StrategyId, string>> = {
  'constraint-first': 'Constraint-first',
  'composition-first': 'Composition-first',
};

export interface CandidateView {
  readonly strategy: StrategyId;
  readonly title: string;
  readonly preferred: boolean;
  readonly valid: boolean;
  readonly total: number;
  readonly errors: number;
  readonly warnings: number;
  /** One line of contents, e.g. "1 river · 6 structures · 1 bridge". */
  readonly contents: string;
  /** Up to three diagnostics, errors first. */
  readonly issues: readonly string[];
  /** Entities the studio will create (structures, bridges, vegetation, characters). */
  readonly entityCount: number;
}

export type GeneratorView =
  | { readonly state: 'idle' }
  | { readonly state: 'error'; readonly message: string }
  | {
      readonly state: 'ready';
      readonly seed: number;
      readonly note: string;
      readonly candidates: readonly CandidateView[];
      readonly reasons: readonly string[];
      readonly warnings: readonly string[];
    };

export type SeedParse = { readonly ok: true; readonly seed: number | undefined } | { readonly ok: false; readonly error: string };

const ARABIC_INDIC = '٠١٢٣٤٥٦٧٨٩';
const PERSIAN_INDIC = '۰۱۲۳۴۵۶۷۸۹';

/** Empty means "derive from the prompt". Accepts ASCII, Arabic-Indic and Persian digits. */
export function parseSeedInput(text: string): SeedParse {
  const t = text
    .trim()
    .replace(/[\u0660-\u0669]/g, (d) => String(ARABIC_INDIC.indexOf(d)))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(PERSIAN_INDIC.indexOf(d)));
  if (t === '') return { ok: true, seed: undefined };
  if (!/^[0-9]{1,10}$/.test(t)) return { ok: false, error: 'Seed must be a whole number from 0 to 4294967295, or empty.' };
  const n = Number(t);
  if (n > SEED_MAX) return { ok: false, error: 'Seed must be a whole number from 0 to 4294967295, or empty.' };
  return { ok: true, seed: n };
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function entityCountOf(bp: WorldBlueprint): number {
  return bp.structures.length + bp.bridges.length + bp.vegetation.length + bp.characters.length;
}

function contents(bp: WorldBlueprint): string {
  const parts = [
    bp.water.rivers.length ? plural(bp.water.rivers.length, 'river') : '',
    bp.water.waterfalls.length ? plural(bp.water.waterfalls.length, 'waterfall') : '',
    bp.water.lakes.length ? plural(bp.water.lakes.length, 'lake') : '',
    plural(bp.structures.length, 'structure'),
    bp.settlements.length ? plural(bp.settlements.length, 'settlement') : '',
    bp.bridges.length ? plural(bp.bridges.length, 'bridge') : '',
    bp.paths.length ? plural(bp.paths.length, 'path') : '',
  ];
  return parts.filter(Boolean).join(' · ');
}

function candidateView(c: Candidate, preferred: boolean): CandidateView {
  const issues = [...c.report.diagnostics]
    .sort((a, b) => Number(b.severity === 'error') - Number(a.severity === 'error'))
    .filter((d) => d.severity !== 'info')
    .slice(0, 3)
    .map((d) => `${d.severity === 'error' ? 'Error' : 'Warning'}: ${d.message}`);
  return {
    strategy: c.strategy,
    title: STRATEGY_TITLES[c.strategy],
    preferred,
    valid: c.report.valid,
    total: c.score.total,
    errors: c.report.counts.error,
    warnings: c.report.counts.warning,
    contents: contents(c.blueprint),
    issues,
    entityCount: entityCountOf(c.blueprint),
  };
}

export function viewOf(result: GenerateResult): GeneratorView {
  if (!result.ok) return { state: 'error', message: result.message };
  const preferred = result.comparison.preferred;
  // Preferred first, then the ranking order.
  const order = result.comparison.ranking.map((r) => r.strategy);
  const candidates = [...result.candidates]
    .sort((a, b) => order.indexOf(a.strategy) - order.indexOf(b.strategy))
    .map((c) => candidateView(c, c.strategy === preferred));
  return { state: 'ready', seed: result.seed, note: result.generator.note, candidates, reasons: result.comparison.reasons, warnings: result.warnings };
}

export interface GenerationRun {
  readonly view: GeneratorView;
  /** Blueprints of buildable (valid) candidates, by strategy. */
  readonly buildable: ReadonlyMap<StrategyId, WorldBlueprint>;
}

/** Validates the inputs, runs both planners and returns the view plus buildable blueprints. */
export function runGeneration(prompt: string, seedText: string): GenerationRun {
  const seed = parseSeedInput(seedText);
  if (!seed.ok) return { view: { state: 'error', message: seed.error }, buildable: new Map() };
  const result = generateWorldDeterministic({ prompt, ...(seed.seed !== undefined ? { seed: seed.seed } : {}) });
  const buildable = new Map<StrategyId, WorldBlueprint>();
  if (result.ok) for (const c of result.candidates) if (c.report.valid) buildable.set(c.strategy, c.blueprint);
  return { view: viewOf(result), buildable };
}
