/**
 * Realistic scene generation view model (no DOM). Same honesty rules as
 * worldgenModel.ts: the label always says who produced the plan, and a
 * deterministic fallback is never presented as AI.
 *
 * Gemini picks catalog assets and counts; `buildSceneWorld` lays them out
 * deterministically. Nothing here applies a change: the studio does that when
 * the user presses Build.
 */
import type { World } from '../core/types';
import { buildSceneWorld, type BuiltScene } from '../scenekit/build';
import { ASSET_BY_ID, unsupportedWarnings } from '../scenekit/catalog';
import { looksLikeInterior, parseScenePlan, planFromKeywords, type ScenePlan } from '../scenekit/plan';
import type { AiSceneResult } from '../scenekit/aiClient';
import { defaultSeed } from '../worldgen/generate';
import { checkPrompt } from '../worldgen/interpret';
import { deterministicGenerator } from '../worldgen/provider';
import type { GeneratorInfo, WorldBlueprint } from '../worldgen/types';
import { geminiGenerator, parseSeedInput, type AiStatus } from './worldgenModel';

export const SCENE_AI_LABEL = 'Gemini plan · deterministic layout';
export const SCENE_FALLBACK_LABEL = 'Keyword plan · not AI';

export interface SceneView {
  readonly state: 'ready';
  readonly label: string;
  readonly aiInference: boolean;
  readonly title: string;
  readonly summary: string;
  readonly kind: ScenePlan['kind'];
  readonly seed: number;
  /** "44 Broadleaf tree" style lines, largest first (ground surfaces excluded). */
  readonly contents: readonly string[];
  readonly objectCount: number;
  /** Plan problems, dropped items and things the catalog cannot show. Always shown. */
  readonly warnings: readonly string[];
  readonly note: string;
}

export type SceneResultView = SceneView | { readonly state: 'idle' } | { readonly state: 'error'; readonly message: string };

export interface BuildableScene {
  readonly world: World;
  readonly blueprint: WorldBlueprint;
  readonly built: BuiltScene;
}

export interface SceneRun {
  readonly view: SceneResultView;
  readonly buildable: BuildableScene | null;
  readonly status: AiStatus | { readonly state: 'deterministic' };
}

export type SceneInterpreter = (prompt: string, signal: AbortSignal) => Promise<AiSceneResult>;
export type ImageSceneInterpreter = (image: { mimeType: 'image/png' | 'image/jpeg'; data: string }, prompt: string, signal: AbortSignal) => Promise<AiSceneResult>;

function describe(plan: ScenePlan, built: BuiltScene, generator: GeneratorInfo, seed: number, extraWarnings: readonly string[]): SceneView {
  const entries = Object.entries(built.counts)
    .map(([id, n]) => ({ asset: ASSET_BY_ID.get(id), n }))
    .filter((e) => e.asset && e.asset.category !== 'surface')
    .sort((a, b) => b.n - a.n);
  const contents = entries.slice(0, 10).map((e) => `${e.n} × ${e.asset!.label}`);
  const rooms = built.counts.room ?? 0;
  if (rooms > 0) contents.unshift(`${rooms} rooms`);
  const objectCount = built.events.length;
  const ai = generator.aiInference;
  return {
    state: 'ready',
    label: ai ? SCENE_AI_LABEL : SCENE_FALLBACK_LABEL,
    aiInference: ai,
    title: plan.title,
    summary: plan.summary,
    kind: plan.kind,
    seed,
    contents,
    objectCount,
    warnings: [...new Set([...extraWarnings, ...built.warnings])],
    note: generator.note,
  };
}

function finish(plan: ScenePlan, prompt: string, seed: number, generator: GeneratorInfo, extraWarnings: readonly string[], studioSeaLevel: number): { view: SceneResultView; buildable: BuildableScene | null } {
  const r = buildSceneWorld(plan, { prompt, seed, generator, studioSeaLevel });
  if (!r.ok) return { view: { state: 'error', message: `The scene could not be built: ${r.reason}` }, buildable: null };
  return { view: describe(plan, r.built, generator, seed, extraWarnings), buildable: { world: r.world, blueprint: r.built.blueprint, built: r.built } };
}

/** Keyword plan, no network. Always labelled "not AI". */
export function runSceneDeterministic(prompt: string, seedText: string, studioSeaLevel: number, note = 'Deterministic keyword plan (not AI).'): SceneRun {
  const seed = parseSeedInput(seedText);
  if (!seed.ok) return { view: { state: 'error', message: seed.error }, buildable: null, status: { state: 'deterministic' } };
  const checked = checkPrompt(prompt);
  if (!checked.ok) return { view: { state: 'error', message: checked.error }, buildable: null, status: { state: 'deterministic' } };
  const plan = planFromKeywords(checked.prompt);
  const kindNote = looksLikeInterior(checked.prompt) ? 'interior' : 'neighborhood';
  const out = finish(plan, checked.prompt, seed.seed ?? defaultSeed(checked.prompt), deterministicGenerator(`${note} Chose a generic ${kindNote} program from keywords.`), unsupportedWarnings(checked.prompt), studioSeaLevel);
  return { ...out, status: { state: 'deterministic' } };
}

const NOT_AVAILABLE = new Set(['NOT_LIVE', 'NO_KEY']);

export async function runSceneAi(prompt: string, seedText: string, interpret: SceneInterpreter, signal: AbortSignal, studioSeaLevel: number): Promise<SceneRun> {
  const seed = parseSeedInput(seedText);
  if (!seed.ok) return { view: { state: 'error', message: seed.error }, buildable: null, status: { state: 'cancelled', message: seed.error } };
  const checked = checkPrompt(prompt);
  if (!checked.ok) return { view: { state: 'error', message: checked.error }, buildable: null, status: { state: 'cancelled', message: checked.error } };
  const fallback = (note: string) => runSceneDeterministic(checked.prompt, seedText, studioSeaLevel, note);

  const ai = await interpret(checked.prompt, signal);
  if (signal.aborted || (!ai.ok && ai.code === 'CANCELLED')) return { view: { state: 'idle' }, buildable: null, status: { state: 'cancelled', message: 'Generation was cancelled.' } };
  if (!ai.ok) {
    const shown = fallback('Gemini was not used for this plan.');
    if (NOT_AVAILABLE.has(ai.code)) return { ...shown, status: { state: 'fallback', code: ai.code, message: `Gemini is not available (${ai.message}). Showing the deterministic keyword plan (not AI).` } };
    if (ai.code === 'INVALID_INTERPRETATION') {
      return { ...shown, status: { state: 'validation-failure', stage: 'interpretation', message: "Gemini's scene plan failed validation. Showing the deterministic keyword plan (not AI).", issues: ai.issues } };
    }
    const tries = ai.attempts && ai.attempts > 1 ? ` after ${ai.attempts} attempts` : '';
    const cause = ai.detail ? ` Google said: ${ai.detail}` : '';
    return {
      ...shown,
      status: {
        state: 'api-error',
        code: ai.code,
        message: `Gemini request failed${tries}: ${ai.message}${cause} Showing the deterministic keyword plan (not AI).`,
        ...(ai.retryAfterSec !== undefined ? { retryAfterSec: ai.retryAfterSec } : {}),
      },
    };
  }
  const parsed = parseScenePlan(ai.plan);
  if (!parsed.ok) {
    return { ...fallback('Gemini was not used for this plan.'), status: { state: 'validation-failure', stage: 'interpretation', message: "Gemini's scene plan failed validation in the browser. Showing the deterministic keyword plan (not AI).", issues: parsed.errors.slice(0, 5) } };
  }
  const out = finish(parsed.plan, checked.prompt, seed.seed ?? defaultSeed(checked.prompt), geminiGenerator(ai.model), [...parsed.warnings, ...unsupportedWarnings(checked.prompt)], studioSeaLevel);
  if (!out.buildable) return { ...out, status: { state: 'validation-failure', stage: 'blueprint', message: 'Gemini planned the scene, but the layout could not be built.', issues: out.view.state === 'error' ? [out.view.message] : [] } };
  return { ...out, status: { state: 'ai-success', model: ai.model, message: `Planned by Gemini (${ai.model}); layout built deterministically from the asset catalog.` } };
}

/**
 * Image-guided generation (Master Engine Development Mission, P0, 2026-11-29): no deterministic
 * fallback exists for "no AI, interpret this image" -- unlike text prompts, there is no keyword
 * heuristic that can read pixels, so a failed or unavailable Gemini call simply fails honestly
 * here rather than silently substituting an unrelated built-in world. This is the same honesty
 * rule the rest of the app already follows (never present a different result as if it answered
 * the actual request), applied to the one case where "fall back to a deterministic plan" is not
 * a real option.
 */
export async function runSceneFromImage(
  image: { mimeType: 'image/png' | 'image/jpeg'; data: string },
  prompt: string,
  interpret: ImageSceneInterpreter,
  signal: AbortSignal,
  studioSeaLevel: number,
): Promise<SceneRun> {
  const seed = defaultSeed(prompt || 'image-guided-world');
  const ai = await interpret(image, prompt, signal);
  if (signal.aborted || (!ai.ok && ai.code === 'CANCELLED')) return { view: { state: 'idle' }, buildable: null, status: { state: 'cancelled', message: 'Generation was cancelled.' } };
  if (!ai.ok) {
    if (NOT_AVAILABLE.has(ai.code)) {
      return { view: { state: 'error', message: 'Gemini is not available on this server, so an image cannot be interpreted into a world. Image-guided generation needs live Gemini.' }, buildable: null, status: { state: 'fallback', code: ai.code, message: ai.message } };
    }
    if (ai.code === 'INVALID_INTERPRETATION') {
      return { view: { state: 'error', message: "Gemini's interpretation of the image did not pass validation. Try a different image, or add a short text instruction describing what you want." }, buildable: null, status: { state: 'validation-failure', stage: 'interpretation', message: ai.message, issues: ai.issues } };
    }
    const tries = ai.attempts && ai.attempts > 1 ? ` after ${ai.attempts} attempts` : '';
    const cause = ai.detail ? ` Google said: ${ai.detail}` : '';
    return {
      view: { state: 'error', message: `Gemini request failed${tries}: ${ai.message}${cause}` },
      buildable: null,
      status: { state: 'api-error', code: ai.code, message: `${ai.message}${cause}`, ...(ai.retryAfterSec !== undefined ? { retryAfterSec: ai.retryAfterSec } : {}) },
    };
  }
  const parsed = parseScenePlan(ai.plan);
  if (!parsed.ok) {
    return { view: { state: 'error', message: "Gemini's interpretation of the image failed validation in the browser." }, buildable: null, status: { state: 'validation-failure', stage: 'interpretation', message: 'Validation failed.', issues: parsed.errors.slice(0, 5) } };
  }
  const out = finish(parsed.plan, prompt || '(image-guided, no text instruction)', seed, geminiGenerator(ai.model), parsed.warnings, studioSeaLevel);
  if (!out.buildable) return { ...out, status: { state: 'validation-failure', stage: 'blueprint', message: 'Gemini interpreted the image, but the layout could not be built.', issues: out.view.state === 'error' ? [out.view.message] : [] } };
  return { ...out, status: { state: 'ai-success', model: ai.model, message: `Interpreted from the uploaded image by Gemini (${ai.model}); layout built deterministically from the asset catalog.` } };
}
