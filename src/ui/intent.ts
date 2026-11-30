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
const SCENE_WORDS = /\b(neighbou?rhood|residential|street|road|house|houses|home|apartment|building|suburb|district|city|town|block|park|garden|interior|inside|room|rooms|kitchen|bedroom|living room|corridor|hospital|clinic|school|office|furnished|ceiling|realistic|photo-?real)\b|(حي|منزل|بيت|شارع|غرفة|مطبخ|مستشفى|حديقة|مبنى|شقة)/i;
const LANDSCAPE_WORDS = /\b(river|waterfall|lake|sea|ocean|mountain|island|lighthouse|castle|cliff|valley|desert|volcano|canyon|glacier|coast|coastal|forest|jungle|ruins|windmill|bridge)\b|(نهر|شلال|بحيرة|جبل|جزيرة|منارة|قلعة|صحراء|غابة)/i;
/**
 * Built-environment words that mean "use the realistic scene pipeline" (SceneKit:
 * neighbourhood/interior). These WIN over a stray "realistic" so a home stays a home.
 */
const RESIDENTIAL_WORDS = /\b(neighbou?rhood|residential|street|road|house|houses|home|apartment|building|suburb|district|city|town|block|interior|inside|room|rooms|kitchen|bedroom|living room|corridor|hospital|clinic|school|office|furnished|ceiling)\b|(حي|منزل|بيت|شارع|غرفة|مطبخ|مستشفى|مبنى|شقة)/i;
/**
 * Structure / fantasy / landform words that must reach the WorldGen landscape
 * planner (which can build castles, towers, islands, forests, waterfalls) even
 * when the prompt also says "realistic". Without this, "realistic medieval
 * castle" was captured by the realistic-scene default and built as a house.
 */
const STRONG_LANDSCAPE_WORDS = /\b(castle|tower|towers|temple|fantasy|magical|medieval|island|mountain|mountains|forest|waterfall|waterfalls|volcano|canyon|glacier|cliff|valley|lighthouse|windmill|ruins)\b|(قلعة|برج|معبد|جزيرة|جبل|غابة|شلال|بركان|وادي|منارة)/i;

export function routeIntent(prompt: string, ctx: IntentContext): IntentDecision {
  const text = prompt.trim();
  const words = text.split(/\s+/).filter(Boolean).length;
  const explicitNew = NEW_WORLD.test(text);
  const editVerb = EDIT_VERB.test(text);

  // Editing: an edit verb, something to edit, and no "create a whole new world" wording.
  if (ctx.hasEditableWorld && editVerb && !(explicitNew && words >= 8)) {
    return { intent: 'edit', reason: 'Starts like a change to the current world, so the Director edits it.' };
  }
  const scene = SCENE_WORDS.test(text);
  const land = LANDSCAPE_WORDS.test(text);
  const residential = RESIDENTIAL_WORDS.test(text);
  const strongLand = STRONG_LANDSCAPE_WORDS.test(text);
  // A strong structure/landform word (castle, island, forest, waterfall, museum...)
  // routes to the landscape generator even if the prompt also says "realistic",
  // unless it is clearly a home/interior (which stays on the realistic scene path).
  if (strongLand && !residential) {
    return { intent: 'create-landscape', reason: 'Names a castle, landform or fantasy structure, so the landscape generator builds it (not a residential template).' };
  }
  if (residential) {
    return { intent: 'create-scene', reason: 'Describes a home, interior or built neighbourhood, so the realistic scene pipeline is used.' };
  }
  if (/realistic|photo-?real/i.test(text) || scene || !land) {
    return {
      intent: 'create-scene',
      reason: scene || /realistic|photo-?real/i.test(text) ? 'Describes a built environment, so the realistic scene pipeline is used.' : 'No landscape-only words found, so the realistic scene pipeline is the default.',
    };
  }
  return { intent: 'create-landscape', reason: 'Describes terrain, water or landmarks, so the landscape generator is used.' };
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
