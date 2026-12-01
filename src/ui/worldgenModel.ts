/**
 * World Generator view model (no DOM). Runs deterministic WorldGen and turns
 * the result into what the panel shows. Unit-tested in worldgenModel.test.ts.
 *
 * Honesty rule: this generator is a deterministic planner with a keyword
 * interpreter. Every view says so; nothing here calls a model or the network.
 */
import type { AiInterpretationResult } from '../worldgen/aiClient';
import { generateFromInterpretation, generateWorldDeterministic, defaultSeed, type Candidate, type GenerateResult } from '../worldgen/generate';
import { PROMPT_MAX_LENGTH, checkPrompt, parseInterpretation, unsupportedWarning } from '../worldgen/interpret';
import { detectLanguage } from '../worldgen/lexicon';
import { retrieveForRequirements } from '../worldgen/assetRegistry';
import type { GeneratorInfo, StrategyId, WorldBlueprint } from '../worldgen/types';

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

export const AI_LABEL = 'Gemini interpretation · deterministic layout';

export type GeneratorView =
  | { readonly state: 'idle' }
  | { readonly state: 'error'; readonly message: string }
  | {
      readonly state: 'ready';
      /** Who produced these candidates: AI_LABEL or GENERATOR_LABEL. */
      readonly label: string;
      readonly aiInference: boolean;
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
  const ai = result.generator.aiInference;
  return { state: 'ready', label: ai ? AI_LABEL : GENERATOR_LABEL, aiInference: ai, seed: result.seed, note: result.generator.note, candidates, reasons: result.comparison.reasons, warnings: result.warnings };
}

export interface GenerationRun {
  readonly view: GeneratorView;
  /** Blueprints of buildable (valid) candidates, by strategy. */
  readonly buildable: ReadonlyMap<StrategyId, WorldBlueprint>;
}

function toRun(result: GenerateResult): GenerationRun {
  const buildable = new Map<StrategyId, WorldBlueprint>();
  if (result.ok) for (const c of result.candidates) if (c.report.valid) buildable.set(c.strategy, c.blueprint);
  return { view: viewOf(result), buildable };
}

/** Validates the inputs, runs both deterministic planners and returns the view plus buildable blueprints. */
export function runGeneration(prompt: string, seedText: string): GenerationRun {
  const seed = parseSeedInput(seedText);
  if (!seed.ok) return { view: { state: 'error', message: seed.error }, buildable: new Map() };
  return toRun(generateWorldDeterministic({ prompt, ...(seed.seed !== undefined ? { seed: seed.seed } : {}) }));
}

// ---------------------------------------------------------------------------
// Gemini interpretation (through the server proxy) + deterministic layout
// ---------------------------------------------------------------------------

/**
 * What happened with AI, shown to the user verbatim. Every state except
 * 'ai-success' means the candidates on screen are NOT AI-interpreted.
 */
export type AiStatus =
  | { readonly state: 'ai-success'; readonly model: string; readonly message: string }
  | { readonly state: 'fallback'; readonly code: string; readonly message: string }
  | { readonly state: 'validation-failure'; readonly stage: 'interpretation' | 'blueprint'; readonly message: string; readonly issues: readonly string[] }
  | { readonly state: 'api-error'; readonly code: string; readonly message: string; readonly retryAfterSec?: number }
  | { readonly state: 'cancelled'; readonly message: string };

export interface AiGenerationRun extends GenerationRun {
  readonly status: AiStatus;
}

export type AiInterpreter = (prompt: string, signal: AbortSignal) => Promise<AiInterpretationResult>;

/** Codes meaning "no AI is available here", as opposed to "AI was tried and failed". */
const NOT_AVAILABLE = new Set(['NOT_LIVE', 'NO_KEY']);

export function geminiGenerator(model: string): GeneratorInfo {
  return {
    name: 'worldweaver-worldgen',
    version: 1,
    mode: 'provider-assisted',
    providerId: 'gemini-proxy',
    aiInference: true,
    note: `Prompt interpreted by Gemini (${model}) through the WORLDWEAVER server. Layout planned deterministically and validated.`,
  };
}

/**
 * Asks Gemini (via the proxy) to interpret the prompt, validates the answer,
 * plans both strategies from it and validates the blueprints. If AI is not
 * available, fails, or returns an invalid interpretation, the deterministic
 * planners run instead and the status says so.
 */
export async function runAiGeneration(prompt: string, seedText: string, interpret: AiInterpreter, signal: AbortSignal): Promise<AiGenerationRun> {
  const empty = new Map<StrategyId, WorldBlueprint>();
  const seed = parseSeedInput(seedText);
  if (!seed.ok) return { view: { state: 'error', message: seed.error }, buildable: empty, status: { state: 'cancelled', message: seed.error } };
  const checked = checkPrompt(prompt);
  if (!checked.ok) return { view: { state: 'error', message: checked.error }, buildable: empty, status: { state: 'cancelled', message: checked.error } };
  const req = { prompt: checked.prompt, ...(seed.seed !== undefined ? { seed: seed.seed } : {}) };
  const fallback = () => toRun(generateWorldDeterministic(req));

  const ai = await interpret(checked.prompt, signal);
  if (signal.aborted || (!ai.ok && ai.code === 'CANCELLED')) {
    return { view: { state: 'idle' }, buildable: empty, status: { state: 'cancelled', message: 'Generation was cancelled.' } };
  }
  if (!ai.ok) {
    const shown = fallback();
    if (NOT_AVAILABLE.has(ai.code)) {
      return { ...shown, status: { state: 'fallback', code: ai.code, message: `Gemini is not available (${ai.message}). Showing deterministic planner results (not AI).` } };
    }
    if (ai.code === 'INVALID_INTERPRETATION') {
      return { ...shown, status: { state: 'validation-failure', stage: 'interpretation', message: "Gemini's interpretation failed validation. Showing deterministic planner results (not AI).", issues: ai.issues } };
    }
    const tries = ai.attempts && ai.attempts > 1 ? ` after ${ai.attempts} attempts` : '';
    const cause = ai.detail ? ` Google said: ${ai.detail}` : '';
    return {
      ...shown,
      status: {
        state: 'api-error',
        code: ai.code,
        message: `Gemini request failed${tries}: ${ai.message}${cause} Showing deterministic planner results (not AI).`,
        ...(ai.retryAfterSec !== undefined ? { retryAfterSec: ai.retryAfterSec } : {}),
      },
    };
  }

  // The server validated it; validate again here (the response is untrusted).
  return buildFromAi(req, ai, fallback);
}

/** Shared post-interpretation step: validate, plan both strategies, report honestly. */
function buildFromAi(req: { prompt: string; seed?: number }, ai: Extract<AiInterpretationResult, { ok: true }>, fallback: () => GenerationRun): AiGenerationRun {
  const parsed = parseInterpretation(ai.interpretation);
  if (!parsed.ok) {
    return { ...fallback(), status: { state: 'validation-failure', stage: 'interpretation', message: "Gemini's interpretation failed validation in the browser. Showing deterministic planner results (not AI).", issues: parsed.errors.slice(0, 5) } };
  }
  // Gemini can only choose from the closed vocabulary, so words outside it are
  // reported here (deterministic check) rather than silently dropped.
  const unsupported = unsupportedWarning(req.prompt);
  const interpretation = {
    ...parsed.value,
    language: detectLanguage(req.prompt),
    ...(unsupported ? { warnings: [unsupported, ...parsed.value.warnings.filter((w) => w !== unsupported)] } : {}),
  };
  const run = toRun(generateFromInterpretation(req, interpretation, geminiGenerator(ai.model)));
  if (run.buildable.size === 0) {
    // The AI interpretation produced no valid layout: fall back to the deterministic
    // planner so the user still gets a real world (honestly labelled as a fallback).
    const det = toRun(generateWorldDeterministic(req));
    if (det.buildable.size > 0) {
      return { ...det, status: { state: 'fallback', code: 'AI_BLUEPRINT_INVALID', message: 'The AI interpretation produced no valid layout; the deterministic planner built the world instead.' } };
    }
    const issues = run.view.state === 'ready' ? run.view.candidates.flatMap((c) => c.issues).slice(0, 5) : [];
    return { ...run, status: { state: 'validation-failure', stage: 'blueprint', message: 'Gemini interpreted the prompt, but no planned blueprint passed validation, so nothing can be built. Try the deterministic planner or rephrase.', issues } };
  }
  return { ...run, status: { state: 'ai-success', model: ai.model, message: `Interpreted by Gemini (${ai.model}); layout planned deterministically and validated.` } };
}

export type ImageWorldInterpreter = (
  image: { mimeType: 'image/png' | 'image/jpeg'; data: string },
  prompt: string,
  signal: AbortSignal,
) => Promise<AiInterpretationResult>;

/**
 * Image-guided WORLD generation: Gemini interprets the image into a WorldGen
 * interpretation and the deterministic planners build a real world (castle,
 * island, forest...). No deterministic image fallback exists (pixels cannot be
 * read by keywords), so an unavailable/failed call fails honestly.
 */
export async function runWorldFromImage(
  image: { mimeType: 'image/png' | 'image/jpeg'; data: string },
  prompt: string,
  interpret: ImageWorldInterpreter,
  signal: AbortSignal,
): Promise<AiGenerationRun> {
  const empty = new Map<StrategyId, WorldBlueprint>();
  const req = { prompt: prompt || 'image-guided world', seed: defaultSeed(prompt || 'image-guided world') };
  const ai = await interpret(image, prompt, signal);
  if (signal.aborted || (!ai.ok && ai.code === 'CANCELLED')) {
    return { view: { state: 'idle' }, buildable: empty, status: { state: 'cancelled', message: 'Generation was cancelled.' } };
  }
  if (!ai.ok) {
    const unavailable = ai.code === 'NOT_LIVE' || ai.code === 'NO_KEY';
    return {
      view: { state: 'error', message: unavailable ? 'Gemini is not available on this server, so an image cannot be interpreted into a world. Image-guided generation needs live Gemini.' : `Gemini could not interpret the image: ${ai.message}` },
      buildable: empty,
      status: { state: unavailable ? 'fallback' : 'api-error', code: ai.code, message: ai.message },
    };
  }
  if (ai.ok) {
    // Runtime asset retrieval: the registry entries matching the interpretation
    // participate by enriching the run the user sees (labels + materials).
    const parsed = parseInterpretation(ai.interpretation);
    let run = await buildFromAi(req, ai, () => ({ view: { state: 'error', message: 'No world could be planned from the image.' }, buildable: empty }));
    // Image-derived dominant colours override the theme palette so they reach
    // the constructed structure materials (via blueprintToEvents).
    const palette = parsed.ok ? parsed.value.palette : undefined;
    if (palette && palette.length > 0 && run.buildable.size > 0) {
      const mapped = new Map<StrategyId, WorldBlueprint>();
      const colorPalette = palette as readonly `#${string}`[];
      for (const [k, bp] of run.buildable) mapped.set(k, { ...bp, theme: { ...bp.theme, palette: colorPalette } });
      run = { ...run, buildable: mapped };
    }
    if (parsed.ok && run.status.state === 'ai-success') {
      const assets = retrieveForRequirements(parsed.value.requirements.map((r) => r.concept));
      if (assets.length > 0) {
        const sample = assets.slice(0, 3).map((a) => a.label).join(', ');
        return { ...run, status: { ...run.status, message: `${run.status.message} Retrieved ${assets.length} matching asset${assets.length === 1 ? '' : 's'} (${sample}${assets.length > 3 ? ', …' : ''}).` } };
      }
    }
    return run;
  }
  return buildFromAi(req, ai, () => ({ view: { state: 'error', message: 'No world could be planned from the image.' }, buildable: empty }));
}
