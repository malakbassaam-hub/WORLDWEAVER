/**
 * Decides what one sentence means, so the user never has to pick a mode:
 *
 *   create-scene      realistic scene pipeline (catalog assets, PBR)   <- the default
 *   create-landscape  terrain/water/landmark generator (procedural look)
 *   edit              Director edit of the current world (add, remove, move, resize, recolour)
 *
 * Pure and deterministic (no model call), so it is unit tested and its decision
 * can be shown to the user ("Realistic scene") instead of hidden.
 */
export type Intent = 'create-scene' | 'create-landscape' | 'edit';

export interface IntentContext {
  /** The world on screen has user-editable objects the Director can address. */
  readonly hasEditableWorld: boolean;
  /** The world on screen was made by the realistic scene pipeline. */
  readonly isSceneWorld: boolean;
}

export interface IntentDecision {
  readonly intent: Intent;
  /** One short human sentence: why. Shown in the details disclosure. */
  readonly reason: string;
}

const EDIT_VERB = /^\s*(please\s+)?(add|put|place|remove|delete|take away|get rid of|move|shift|push|rotate|turn|make (the|it|them|this|that|these|those|every|all)|change|swap|replace|enlarge|shrink|resize|scale|rename|paint|colou?r|recolou?r|hide|show|brighten|darken|raise|lower|plant|cut down|clear)\b|^\s*(أضف|ضع|احذف|أزل|حرك|غيّر|غير|كبّر|كبر|صغّر|صغر|لوّن|لون)/i;
const NEW_WORLD = /\b(create|generate|build|design|imagine|construct|new)\b|(إنشاء|أنشئ|ابن|صمم)/i;
/**
 * Built-environment words that mean "use the realistic scene pipeline" (SceneKit:
 * neighbourhood/interior). Everything else uses the universal WorldGen pipeline.
 */
const RESIDENTIAL_WORDS = /\b(neighbou?rhood|residential|street|road|house|houses|home|apartment|interior|inside|room|rooms|kitchen|bedroom|living room|corridor|hospital|clinic|school|office|furnished|ceiling)\b|(حي|منزل|بيت|شارع|غرفة|مطبخ|مستشفى|مبنى|شقة)/i;
/**
 * Landform / natural-environment words. When present, the request is a landscape
 * (WorldGen + asset-first solver) even if it also mentions houses/village — a
 * "mountain village with houses and a river" is NOT a suburban neighbourhood.
 */
const STRONG_LANDSCAPE_WORDS = /\b(mountain|mountains|forest|forests|pine|river|rivers|waterfall|waterfalls|lake|island|valley|cliff|canyon|volcano|glacier|coast|coastal|sea|ocean|beach|desert|jungle|woods|grove|meadow|hill|highland|alpine)\b|(جبل|غابة|نهر|شلال|بحيرة|جزيرة|وادي|صحراء)/i;
export function routeIntent(prompt: string, ctx: IntentContext): IntentDecision {
  const text = prompt.trim();
  const words = text.split(/\s+/).filter(Boolean).length;
  const explicitNew = NEW_WORLD.test(text);
  const editVerb = EDIT_VERB.test(text);

  // Editing: an edit verb, something to edit, and no "create a whole new world" wording.
  if (ctx.hasEditableWorld && editVerb && !(explicitNew && words >= 8)) {
    return { intent: 'edit', reason: 'Starts like a change to the current world, so the Director edits it.' };
  }
  // A landform/natural environment (mountain, forest, river, coast, ...) makes
  // this a landscape request even if it mentions houses or a village — those are
  // assets within the world, not a suburban neighbourhood template.
  if (STRONG_LANDSCAPE_WORDS.test(text)) {
    return { intent: 'create-landscape', reason: 'Describes a natural landscape, so the asset-first WorldGen pipeline builds it (not a residential template).' };
  }
  // Only clearly residential/interior prompts without landscape content use SceneKit.
  if (RESIDENTIAL_WORDS.test(text)) {
    return { intent: 'create-scene', reason: 'Describes a home or interior, so the realistic scene pipeline is used.' };
  }
  return { intent: 'create-landscape', reason: 'Creative world request, so the universal WorldGen pipeline builds it.' };
}

export const INTENT_LABEL: Readonly<Record<Intent, string>> = {
  'create-scene': 'Realistic scene',
  'create-landscape': 'Landscape',
  edit: 'Edit',
};

/** Label of the single action button for the decision. */
export function actionLabel(intent: Intent): string {
  return intent === 'edit' ? 'Apply' : 'Create';
}
