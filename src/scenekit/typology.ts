/**
 * Architectural typology knowledge base: a small, lightweight retrieval source (not a vector
 * database — exact + lexical lookup over a few dozen hand-verified records) that tells the
 * planner what a *kind of place* actually looks and functions like.
 *
 * This exists because the schema (style, zones, connection, glazing) was correct but useless on
 * its own: Gemini was never told a museum needs glass walls and pedestals, or that a pediatric
 * exam room with a play corner should be ONE room with a zone, not three rooms. Each record below
 * is a verified construction recipe: a building type, the room types and assets it actually uses,
 * whether it tends to be open-plan, and the catalog ids retrieval should surface first for it.
 *
 * Retrieval here is intentionally simple: keyword match against the prompt, ranked by how many of
 * a typology's trigger words appear. No embeddings, no external service, nothing that needs a
 * network call or a model download — proportionate to WORLDWEAVER's zero-budget, browser-only
 * constraint. If a prompt matches no typology, the planner falls back to the full catalog exactly
 * as before; this module only ever narrows and informs, never blocks.
 */
import type { BuildingStyle } from './plan';
import type { RoomType } from './catalog';

export interface RoomProgram {
  readonly type: RoomType;
  /** Plain-word description shown to the model, not just the room type id. */
  readonly note: string;
  /** Catalog ids this room type should draw from first. */
  readonly assets: readonly string[];
}

export interface Typology {
  readonly id: string;
  readonly building: BuildingStyle;
  /** Words in the user's prompt that suggest this typology (matched case-insensitively). */
  readonly triggers: readonly string[];
  /** One sentence describing what makes this kind of place recognizable. */
  readonly identity: string;
  readonly rooms: readonly RoomProgram[];
  /** True when this typology is normally one open room rather than several separate rooms. */
  readonly prefersOpenPlan: boolean;
  /** Suggested style defaults; the model may still override from explicit user words. */
  readonly style: { readonly glazing?: 'standard' | 'large' | 'glass-walls'; readonly lighting?: 'bright' | 'warm' | 'soft' | 'dramatic'; readonly floor?: string; readonly ceilingHeight?: number };
  /** Short phrases describing functional zones this typology commonly needs inside one room. */
  readonly commonZones: readonly string[];
}

export const TYPOLOGIES: readonly Typology[] = [
  {
    id: 'art-museum',
    building: 'museum',
    triggers: ['museum', 'art museum', 'gallery', 'exhibition', 'exhibit'],
    identity: 'A museum reads as a museum through glass walls or large windows, pedestals, display cases, sculptures and artwork on the walls — not through furniture alone. A residential floor plan with paintings added is not a museum.',
    rooms: [
      { type: 'lobby', note: 'spacious entrance, information stand, seating, plants', assets: ['info-stand', 'museum-bench', 'potted-plant', 'reception-counter'] },
      { type: 'gallery', note: 'the exhibition space itself: pedestals, display cases, sculptures, artwork on the walls, benches to sit and look', assets: ['pedestal', 'display-case', 'sculpture', 'artwork', 'museum-bench', 'info-stand', 'space-exhibit'] },
    ],
    prefersOpenPlan: false,
    style: { glazing: 'glass-walls', lighting: 'warm', floor: 'polished' },
    commonZones: [],
  },
  {
    id: 'pediatric-clinic',
    building: 'clinic',
    // Narrowed from a generic 'clinic'/'doctor' match (2026-11-29): those words alone also fit an
    // adult hospital ward, which must NOT get pediatric styling (toys, a play corner) just
    // because it mentions a doctor's visit. 'pediatric'/'paediatric'/'children' are now required
    // alongside the generic clinic words, not any one of them alone.
    triggers: ['pediatric', 'paediatric', 'pediatric clinic', 'paediatric clinic', 'children\'s clinic', 'kids clinic', 'play corner', 'children'],
    identity: 'A welcoming pediatric space is colourful and calm, not clinical-white. A play corner inside the exam room is a ZONE in the same room, not a separate room: splitting one requested room into several is a planning mistake.',
    rooms: [
      { type: 'exam', note: 'examination bed/couch, monitor, IV stand, cabinet, light, family seating; a play corner as a zone inside this same room when asked for, never a separate room', assets: ['exam-bed', 'medical-monitor', 'iv-stand', 'medical-cabinet', 'exam-lamp', 'family-seating', 'play-structure', 'sensory-panel', 'toy-ball', 'toy-duck'] },
      { type: 'waiting', note: 'comfortable seating, a television, a children\'s corner', assets: ['sofa', 'armchair', 'coffee-table', 'television', 'child-desk', 'child-chair'] },
      { type: 'reception', note: 'reception counter, desk', assets: ['reception-counter', 'office-desk'] },
    ],
    prefersOpenPlan: false,
    style: { glazing: 'standard', lighting: 'soft', floor: 'softmat' },
    commonZones: ["children's play corner", 'parent seating area'],
  },
  {
    id: 'adult-hospital-ward',
    building: 'hospital',
    triggers: ['hospital', 'hospital ward', 'ward', 'inpatient', 'patient room', 'patient bed', 'nurse station', 'clinic'],
    identity: 'An adult hospital ward or clinic reads as clinical and efficient: plain examination beds in a row (or one per room), monitors, IV stands and storage, bright even lighting, hard-wearing floors. No toys, no play corner, no bright primary colours unless the request specifically asks for a children\'s/pediatric space.',
    rooms: [
      { type: 'exam', note: 'one or more examination/patient beds, a monitor and IV stand per bed, a medical cabinet, an exam lamp; family seating only if the request mentions visitors', assets: ['exam-bed', 'medical-monitor', 'iv-stand', 'medical-cabinet', 'exam-lamp', 'family-seating'] },
      { type: 'waiting', note: 'plain waiting seating, a television', assets: ['sofa', 'armchair', 'coffee-table', 'television'] },
      { type: 'reception', note: 'reception/nurse-station counter, desk', assets: ['reception-counter', 'office-desk', 'cabinet'] },
    ],
    prefersOpenPlan: false,
    style: { glazing: 'standard', lighting: 'bright', floor: 'tile' },
    commonZones: [],
  },
  {
    id: 'studio-apartment',
    building: 'apartment',
    triggers: ['studio apartment', 'studio flat', 'one open', 'bedsit'],
    identity: 'A studio is ONE open room holding the living and sleeping functions together (a sleeping zone inside the main room, not a separate bedroom), plus a kitchenette that may be its own small open-plan area.',
    rooms: [{ type: 'living', note: 'sofa, coffee table, television; a sleeping zone (bed, side table) inside the same room', assets: ['sofa', 'coffee-table', 'television', 'bed-double', 'bed-single', 'side-table'] }, { type: 'kitchen', note: 'small kitchenette, usually open to the living area', assets: ['kitchen-base', 'kitchen-sink', 'refrigerator', 'stove'] }],
    prefersOpenPlan: true,
    style: { glazing: 'standard', lighting: 'warm' },
    commonZones: ['sleeping area'],
  },
  {
    id: 'family-home',
    building: 'home',
    triggers: ['family home', 'house for a family', 'bedroom home', 'three-bedroom', 'three bedroom', 'townhouse', 'villa'],
    identity: 'A family home has clearly separate bedrooms and bathrooms off a hallway, usually with one open-plan living/kitchen area; it is not one open shell.',
    rooms: [
      { type: 'entry', note: 'hallway linking the rooms', assets: ['ceiling-lamp'] },
      { type: 'living', note: 'sofa, armchairs, coffee table, television, bookshelf, rug', assets: ['sofa', 'armchair', 'coffee-table', 'television', 'bookshelf', 'rug'] },
      { type: 'kitchen', note: 'often open to the living room; island, fridge, dining table and chairs', assets: ['kitchen-island', 'kitchen-counter', 'refrigerator', 'stove', 'dining-table', 'dining-chair'] },
      { type: 'bedroom', note: 'bed, wardrobe, side tables, drawers', assets: ['bed-double', 'bed-single', 'wardrobe', 'side-table', 'drawers'] },
      { type: 'bathroom', note: 'toilet, basin, shower', assets: ['toilet', 'wall-basin', 'roll-in-shower', 'bathroom-fixtures'] },
    ],
    prefersOpenPlan: false,
    style: { glazing: 'standard', lighting: 'bright' },
    commonZones: [],
  },
  {
    id: 'office',
    building: 'office',
    triggers: ['office', 'co-working', 'coworking', 'workspace'],
    identity: 'A small office is usually one open room of desks, with a meeting or lounge area as a zone rather than a separate room, plus a kitchenette.',
    rooms: [{ type: 'office', note: 'desks and chairs, bookshelf; a meeting corner as a zone', assets: ['office-desk', 'dining-chair', 'bookshelf', 'coffee-table', 'armchair'] }, { type: 'kitchen', note: 'small kitchenette, often open-plan', assets: ['kitchen-base', 'refrigerator'] }],
    prefersOpenPlan: true,
    style: { glazing: 'standard', lighting: 'bright', floor: 'concrete' },
    commonZones: ['meeting corner'],
  },
  {
    id: 'wellness-studio',
    building: 'other',
    triggers: ['wellness', 'yoga studio', 'spa', 'therapy studio', 'wellness studio'],
    identity: 'A wellness space reads as calm through soft lighting, large windows and a reception that opens onto a lounge; it should not look clinical or office-like.',
    rooms: [{ type: 'reception', note: 'reception counter', assets: ['reception-counter'] }, { type: 'waiting', note: 'lounge seating, plants; a reading or quiet corner as a zone', assets: ['sofa', 'coffee-table', 'potted-plant', 'armchair', 'bookshelf', 'side-table'] }],
    prefersOpenPlan: false,
    style: { glazing: 'large', lighting: 'soft', floor: 'softmat' },
    commonZones: ['reading corner', 'quiet corner'],
  },
  {
    id: 'research-lab',
    building: 'other',
    triggers: ['lab', 'laboratory', 'research lab', 'science lab', 'research facility'],
    identity: 'A research lab reads through workbenches, instrument monitors, storage cabinets and a concrete or polished floor, lit brightly and evenly; it is not a kitchen or an office with different labels.',
    rooms: [{ type: 'lab', note: 'workbenches (desks), instrument monitors, storage cabinets, bookshelf for reference material, a whiteboard for notes', assets: ['office-desk', 'medical-monitor', 'medical-cabinet', 'cabinet', 'bookshelf', 'chalkboard', 'ceiling-lamp'] }],
    prefersOpenPlan: true,
    style: { glazing: 'standard', lighting: 'bright', floor: 'concrete' },
    commonZones: ['instrument bench', 'reading corner'],
  },
  {
    id: 'dental-reception',
    building: 'clinic',
    triggers: ['dental', 'dentist', 'reception and waiting'],
    identity: "A clinic reception and waiting area is bright and welcoming; a children's corner inside the waiting room is a zone, not an extra room.",
    rooms: [{ type: 'reception', note: 'front desk', assets: ['reception-counter', 'office-desk'] }, { type: 'waiting', note: "seating, television; a children's corner as a zone", assets: ['sofa', 'armchair', 'coffee-table', 'television', 'child-desk', 'child-chair', 'toy-duck'] }],
    prefersOpenPlan: true,
    style: { glazing: 'large', lighting: 'bright', floor: 'tile' },
    commonZones: ["children's corner"],
  },
  {
    id: 'school-classroom',
    building: 'school',
    triggers: ['school', 'classroom', 'lecture', 'library', 'study room', 'learning center', 'learning centre', 'university'],
    identity: 'An educational space reads through student desks and chairs, a chalkboard, bookshelves and clear circulation between rows, with bright daylight and large windows.',
    rooms: [
      { type: 'lobby', note: 'school entrance or hallway with information stand and seating', assets: ['info-stand', 'museum-bench', 'potted-plant'] },
      { type: 'office', note: 'classroom or study area with desks, chairs, chalkboard and bookshelves; optionally a reading corner zone', assets: ['child-desk', 'child-chair', 'office-desk', 'dining-chair', 'chalkboard', 'bookshelf', 'potted-plant'] },
    ],
    prefersOpenPlan: false,
    style: { glazing: 'large', lighting: 'bright', floor: 'oak' },
    commonZones: ['reading corner'],
  },
  {
    id: 'modern-interior',
    building: 'apartment',
    triggers: ['modern interior', 'minimalist', 'modern apartment', 'modern loft', 'contemporary interior', 'penthouse'],
    identity: 'A modern interior uses open-plan living/kitchen areas joined with connection "none", large windows or glass walls, clean seating, low coffee table, bookshelves and warm even lighting.',
    rooms: [
      { type: 'living', note: 'sofa, armchair, coffee table, rug, bookshelf, television', assets: ['sofa', 'armchair', 'coffee-table', 'rug', 'bookshelf', 'television', 'potted-plant'] },
      { type: 'kitchen', note: 'open-plan kitchen with island, counters, dining table and chairs', assets: ['kitchen-island', 'kitchen-counter', 'refrigerator', 'stove', 'dining-table', 'dining-chair'] },
      { type: 'bedroom', note: 'bed, side tables, wardrobe', assets: ['bed-double', 'side-table', 'wardrobe'] },
    ],
    prefersOpenPlan: true,
    style: { glazing: 'glass-walls', lighting: 'warm', floor: 'oak' },
    commonZones: ['reading nook', 'dining area'],
  },
  {
    id: 'castle-interior',
    building: 'other',
    triggers: ['castle', 'great hall', 'throne room', 'palace', 'fortress', 'keep'],
    identity: 'A castle interior is interpreted using tall stone-floored halls with dramatic lighting, long dining/banquet tables, sculptures, pedestals, framed artwork and benches; battlements, moats or towers go into "unsupported".',
    rooms: [
      { type: 'lobby', note: 'grand entrance hall with stone floor, tall ceilings, sculptures, pedestals, benches', assets: ['pedestal', 'sculpture', 'museum-bench', 'artwork', 'potted-plant'] },
      { type: 'dining', note: 'banquet or great hall with dining table, chairs, bookshelves and artwork', assets: ['dining-table', 'dining-chair', 'bookshelf', 'artwork', 'museum-bench'] },
    ],
    prefersOpenPlan: false,
    style: { glazing: 'standard', lighting: 'dramatic', floor: 'stone', ceilingHeight: 4.8 },
    commonZones: [],
  },
];

/** How strongly `typology` matches `prompt` (count of distinct trigger phrases found), 0 = no match. */
function score(typology: Typology, promptLower: string): number {
  let n = 0;
  for (const t of typology.triggers) {
    // Word-boundary match: a short trigger like "spa" must not match inside "spaceship". Multi-word
    // triggers ("art museum") still match as a substring since \b around a space is unaffected.
    const re = new RegExp(`\\b${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
    if (re.test(promptLower)) n++;
  }
  return n;
}

/** Up to `limit` typologies whose trigger words appear in the prompt, best match first. Empty if none match. */
export function retrieveTypologies(prompt: string, limit = 2): readonly Typology[] {
  const lower = prompt.toLowerCase();
  return TYPOLOGIES.map((t) => ({ t, s: score(t, lower) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s)
    .slice(0, limit)
    .map((x) => x.t);
}

/** Plain-text block for the planner prompt: identity statement, suggested rooms/zones/style for each match. */
export function typologyContext(prompt: string): string | null {
  const matches = retrieveTypologies(prompt);
  if (matches.length === 0) return null;
  const lines: string[] = [];
  for (const t of matches) {
    lines.push(`- ${t.identity}`);
    lines.push(`  Suggested rooms: ${t.rooms.map((r) => `${r.type} (${r.note})`).join('; ')}.`);
    if (t.commonZones.length) lines.push(`  Common zones inside one room (use "zones", not a separate room): ${t.commonZones.join(', ')}.`);
    lines.push(`  Suggested style: layout ${t.prefersOpenPlan ? '"open-plan"' : '"rooms"'}, glazing ${t.style.glazing ?? 'standard'}, lighting ${t.style.lighting ?? 'warm'}${t.style.floor ? `, floor ${t.style.floor}` : ''}${t.style.ceilingHeight ? `, ceilingHeight ${t.style.ceilingHeight}` : ''}.`);
  }
  return lines.join('\n');
}
