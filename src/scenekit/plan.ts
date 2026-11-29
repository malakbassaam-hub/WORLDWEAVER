/**
 * ScenePlan: what an AI (or the deterministic fallback) decides for a
 * realistic scene. It chooses WHICH catalog assets and HOW MANY, plus rooms
 * and mood. It never contains coordinates: `layout.ts` places everything.
 *
 * Model output is untrusted. `parseScenePlan` accepts only catalog ids that fit
 * the scene kind, clamps counts, and reports every dropped or clamped item as
 * a warning instead of hiding it.
 */
import { ASSET_BY_ID, ASSET_IDS, ROOM_TYPES, SCENE_ASSETS, unsupportedWarnings, type RoomType } from './catalog';
import { TIMES_OF_DAY, type TimeOfDay } from '../worldgen/types';
import { parseColor } from './color';

export const SCENE_PLAN_SCHEMA = 'worldweaver.sceneplan' as const;
export const SCENE_KINDS = ['neighborhood', 'interior'] as const;
export type SceneKind = (typeof SCENE_KINDS)[number];
export const SCENE_WEATHER = ['clear', 'fog', 'rain'] as const;
export type SceneWeather = (typeof SCENE_WEATHER)[number];

export const PLAN_LIMITS = {
  items: 24,
  gardens: 4,
  rooms: 14,
  roomItems: 16,
  count: 120,
  buildings: 28,
  title: 80,
  text: 160,
  warnings: 8,
  roomMin: 2.2,
  roomMax: 14,
} as const;

export interface PlanItem {
  readonly assetId: string;
  readonly count: number;
}
export interface PlanGarden {
  readonly name: string;
  readonly items: readonly PlanItem[];
}
export const BUILDING_STYLES = ['home', 'apartment', 'clinic', 'hospital', 'museum', 'gallery', 'office', 'school', 'shop', 'restaurant', 'other'] as const;
export type BuildingStyle = (typeof BUILDING_STYLES)[number];
export const GLAZING = ['standard', 'large', 'glass-walls'] as const;
export type Glazing = (typeof GLAZING)[number];
export const LIGHTING = ['bright', 'warm', 'soft', 'dramatic'] as const;
export type LightingMood = (typeof LIGHTING)[number];
export const FLOOR_KINDS = ['oak', 'tile', 'concrete', 'polished', 'stone', 'carpet', 'softmat'] as const;
export type PlanFloor = (typeof FLOOR_KINDS)[number];
export const CONNECTIONS = ['open', 'door', 'none'] as const;
export type Connection = (typeof CONNECTIONS)[number];

/** Whole-building character. Every field is optional; absent fields fall back to what the building type implies. */
export interface PlanStyle {
  readonly building: BuildingStyle;
  readonly glazing: Glazing;
  /** Ceiling height in metres (2.4 to 8), absent = by building type. */
  readonly ceilingHeight?: number;
  readonly lighting: LightingMood;
  /** `#rrggbb` after parsing (the model may write a colour word). */
  readonly wallColor?: string;
  readonly accentColor?: string;
  readonly floor?: PlanFloor;
}
/** A functional area inside one room (a play corner, a sleeping area). It has no walls of its own. */
export interface PlanZone {
  readonly label: string;
  readonly items: readonly PlanItem[];
}
export interface PlanRoom {
  /** Functional zones inside this room; their items are placed in separate parts of the same space. */
  readonly zones?: readonly PlanZone[];
  /** Colours and floor for this room only (`#rrggbb`). */
  readonly wallColor?: string;
  readonly floor?: PlanFloor;
  /** How this room joins the previous one: open (no door, wide opening), door, or none (no wall at all). */
  readonly connection?: Connection;
  readonly type: RoomType;
  readonly label: string;
  /** Metres, x extent. */
  readonly width: number;
  /** Metres, z extent. */
  readonly depth: number;
  /** True when the room has no wall toward the previous room (open-plan). */
  readonly openToPrevious: boolean;
  readonly items: readonly PlanItem[];
}
export interface ScenePlan {
  readonly schema: typeof SCENE_PLAN_SCHEMA;
  readonly version: 1;
  readonly title: string;
  readonly summary: string;
  readonly kind: SceneKind;
  readonly timeOfDay: TimeOfDay;
  readonly weather: SceneWeather;
  /** Buildings on plots (neighborhood only). */
  readonly buildings: readonly PlanItem[];
  /** Street trees, lamps, parked cars, yard planting (neighborhood only). */
  readonly streetItems: readonly PlanItem[];
  readonly gardens: readonly PlanGarden[];
  readonly rooms: readonly PlanRoom[];
  /** Wider corridors and doors, accessible furniture clearances. */
  readonly accessible: boolean;
  /** Building character; absent for plans from before this field existed. */
  readonly style?: PlanStyle;
  /** open-plan: rooms that can share space do; rooms: separate rooms joined by doors and openings. */
  readonly layout?: 'rooms' | 'open-plan';
  /** What was asked for but cannot be shown with the catalog. */
  readonly unsupported: readonly string[];
}

// ----------------------------------------------------------------------
// Gemini response schema (OpenAPI subset; strictness is enforced by the parser)
// ----------------------------------------------------------------------

const GENERATABLE_IDS = SCENE_ASSETS.filter((a) => a.category !== 'surface').map((a) => a.id);
const itemSchema = {
  type: 'object',
  properties: { assetId: { type: 'string', enum: GENERATABLE_IDS }, count: { type: 'integer' } },
  required: ['assetId', 'count'],
} as const;

export const SCENE_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    title: { type: 'string' },
    summary: { type: 'string' },
    kind: { type: 'string', enum: [...SCENE_KINDS] },
    timeOfDay: { type: 'string', enum: [...TIMES_OF_DAY] },
    weather: { type: 'string', enum: [...SCENE_WEATHER] },
    accessible: { type: 'boolean' },
    layout: { type: 'string', enum: ['rooms', 'open-plan'] },
    style: {
      type: 'object',
      properties: {
        building: { type: 'string', enum: [...BUILDING_STYLES] },
        glazing: { type: 'string', enum: [...GLAZING] },
        ceilingHeight: { type: 'number' },
        lighting: { type: 'string', enum: [...LIGHTING] },
        wallColor: { type: 'string' },
        accentColor: { type: 'string' },
        floor: { type: 'string', enum: [...FLOOR_KINDS] },
      },
      required: ['building'],
    },
    buildings: { type: 'array', items: itemSchema },
    streetItems: { type: 'array', items: itemSchema },
    gardens: {
      type: 'array',
      items: { type: 'object', properties: { name: { type: 'string' }, items: { type: 'array', items: itemSchema } }, required: ['name', 'items'] },
    },
    rooms: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          type: { type: 'string', enum: [...ROOM_TYPES] },
          label: { type: 'string' },
          width: { type: 'number' },
          depth: { type: 'number' },
          openToPrevious: { type: 'boolean' },
          connection: { type: 'string', enum: [...CONNECTIONS] },
          wallColor: { type: 'string' },
          floor: { type: 'string', enum: [...FLOOR_KINDS] },
          zones: {
            type: 'array',
            items: { type: 'object', properties: { label: { type: 'string' }, items: { type: 'array', items: itemSchema } }, required: ['label', 'items'] },
          },
          items: { type: 'array', items: itemSchema },
        },
        required: ['type', 'label', 'width', 'depth', 'items'],
      },
    },
    unsupported: { type: 'array', items: { type: 'string' } },
  },
  // `rooms` is required so an INTERIOR plan can never satisfy Gemini's own structured-output
  // schema while omitting the array `parseScenePlan` needs: without this, a feature/mood-heavy
  // prompt (materials, lighting, "cohesive and welcoming") with no explicit room-by-room request
  // could validly produce a response with no "rooms" key at all, which the system instruction
  // already tells the model to fill in but nothing in the SCHEMA enforced — parseScenePlan then
  // correctly, strictly rejects the whole plan with "An interior plan needs at least one valid
  // room," surfaced to the user as a generic "failed validation" error with no obvious cause.
  // `required` only means "the key must be present," not "non-empty": a neighborhood plan can
  // still satisfy this with `rooms: []`, so this does not force rooms into an exterior scene.
  required: ['title', 'summary', 'kind', 'timeOfDay', 'weather', 'accessible', 'rooms'],
} as const;

// ----------------------------------------------------------------------
// Parsing untrusted output
// ----------------------------------------------------------------------

export type PlanParse = { readonly ok: true; readonly plan: ScenePlan; readonly warnings: readonly string[] } | { readonly ok: false; readonly errors: readonly string[] };

const isObj = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v);
const CONTROL = /[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g;
const clean = (v: unknown, max: number): string => (typeof v === 'string' ? v.replace(CONTROL, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '');

function parseItems(raw: unknown, environment: 'exterior' | 'interior', where: string, warnings: string[], max: number): PlanItem[] {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw)) {
    warnings.push(`${where}: expected a list; ignored.`);
    return [];
  }
  const merged = new Map<string, number>();
  for (const entry of raw.slice(0, max)) {
    if (!isObj(entry) || typeof entry.assetId !== 'string') {
      warnings.push(`${where}: an item without an assetId was ignored.`);
      continue;
    }
    const asset = ASSET_BY_ID.get(entry.assetId);
    if (!asset || asset.category === 'surface') {
      warnings.push(`${where}: "${clean(entry.assetId, 40)}" is not in the asset catalog and was dropped.`);
      continue;
    }
    if (!asset.environments.includes(environment)) {
      warnings.push(`${where}: ${asset.label} does not belong in an ${environment} scene and was dropped.`);
      continue;
    }
    let count = typeof entry.count === 'number' && Number.isFinite(entry.count) ? Math.round(entry.count) : 1;
    const cap = Math.min(asset.maxCount, PLAN_LIMITS.count);
    if (count < 1) continue;
    if (count > cap) {
      warnings.push(`${where}: ${asset.label} count ${count} was reduced to ${cap}.`);
      count = cap;
    }
    merged.set(asset.id, Math.min(cap, (merged.get(asset.id) ?? 0) + count));
  }
  return [...merged].map(([assetId, count]) => ({ assetId, count }));
}

export function parseScenePlan(raw: unknown): PlanParse {
  if (!isObj(raw)) return { ok: false, errors: ['The plan must be a JSON object.'] };
  const errors: string[] = [];
  const warnings: string[] = [];
  const kind = SCENE_KINDS.find((k) => k === raw.kind);
  if (!kind) errors.push(`kind must be one of: ${SCENE_KINDS.join(', ')}.`);
  const timeOfDay = TIMES_OF_DAY.find((t) => t === raw.timeOfDay) ?? 'day';
  if (raw.timeOfDay !== undefined && !TIMES_OF_DAY.some((t) => t === raw.timeOfDay)) warnings.push('timeOfDay was not recognised; day was used.');
  const weather = SCENE_WEATHER.find((w) => w === raw.weather) ?? 'clear';
  const title = clean(raw.title, PLAN_LIMITS.title) || 'Untitled scene';
  const summary = clean(raw.summary, PLAN_LIMITS.text * 2);
  if (!kind) return { ok: false, errors };

  const env = kind === 'neighborhood' ? 'exterior' : 'interior';
  const buildings = kind === 'neighborhood' ? parseItems(raw.buildings, 'exterior', 'buildings', warnings, PLAN_LIMITS.items).filter((i) => ASSET_BY_ID.get(i.assetId)?.placement === 'lot') : [];
  const streetItems = kind === 'neighborhood' ? parseItems(raw.streetItems, 'exterior', 'streetItems', warnings, PLAN_LIMITS.items) : [];

  const gardens: PlanGarden[] = [];
  if (kind === 'neighborhood' && Array.isArray(raw.gardens)) {
    for (const g of raw.gardens.slice(0, PLAN_LIMITS.gardens)) {
      if (!isObj(g)) continue;
      const items = parseItems(g.items, 'exterior', `garden "${clean(g.name, 30)}"`, warnings, PLAN_LIMITS.items);
      gardens.push({ name: clean(g.name, 40) || 'Public garden', items });
    }
  }

  const rooms: PlanRoom[] = [];
  if (kind === 'interior' && Array.isArray(raw.rooms)) {
    for (const r of raw.rooms.slice(0, PLAN_LIMITS.rooms)) {
      if (!isObj(r)) continue;
      const type = ROOM_TYPES.find((t) => t === r.type);
      if (!type) {
        warnings.push(`rooms: unknown room type "${clean(r.type, 24)}" was dropped.`);
        continue;
      }
      const num = (v: unknown, fallback: number) => {
        const n = typeof v === 'number' && Number.isFinite(v) ? v : fallback;
        return Math.round(Math.min(PLAN_LIMITS.roomMax, Math.max(PLAN_LIMITS.roomMin, n)) * 10) / 10;
      };
      const roomLabel = clean(r.label, 24) || type;
      const connection = CONNECTIONS.find((c) => c === r.connection);
      if (r.connection !== undefined && !connection) warnings.push(`room "${roomLabel}": unknown connection "${clean(r.connection, 20)}" was ignored.`);
      const wallColor = r.wallColor !== undefined ? parseColor(r.wallColor) : null;
      if (r.wallColor !== undefined && !wallColor) warnings.push(`room "${roomLabel}": wallColor "${clean(r.wallColor, 20)}" was not recognised and was ignored.`);
      const floor = FLOOR_KINDS.find((f) => f === r.floor);
      if (r.floor !== undefined && !floor) warnings.push(`room "${roomLabel}": unknown floor "${clean(r.floor, 20)}" was ignored.`);
      const zones: PlanZone[] = [];
      if (Array.isArray(r.zones)) {
        for (const z of r.zones.slice(0, 6)) {
          if (!isObj(z)) continue;
          const zoneLabel = clean(z.label, 32);
          if (!zoneLabel) {
            warnings.push(`room "${roomLabel}": a zone without a label was ignored.`);
            continue;
          }
          const zoneItems = parseItems(z.items, 'interior', `zone "${zoneLabel}" in room "${roomLabel}"`, warnings, PLAN_LIMITS.roomItems);
          if (zoneItems.length === 0) continue;
          zones.push({ label: zoneLabel, items: zoneItems });
        }
      }
      rooms.push({
        type,
        label: clean(r.label, 40) || type,
        width: num(r.width, 4.5),
        depth: num(r.depth, 4.2),
        openToPrevious: r.openToPrevious === true,
        ...(connection ? { connection } : {}),
        ...(wallColor ? { wallColor } : {}),
        ...(floor ? { floor } : {}),
        ...(zones.length > 0 ? { zones } : {}),
        items: parseItems(r.items, 'interior', `room "${roomLabel}"`, warnings, PLAN_LIMITS.roomItems),
      });
    }
  }
  if (kind === 'interior' && rooms.length === 0) errors.push('An interior plan needs at least one valid room.');
  if (kind === 'neighborhood' && buildings.length === 0 && gardens.length === 0 && streetItems.length === 0) errors.push('A neighborhood plan needs buildings, gardens or street items from the catalog.');
  if (kind === 'neighborhood' && buildings.reduce((n, b) => n + b.count, 0) > PLAN_LIMITS.buildings) warnings.push(`Only the first ${PLAN_LIMITS.buildings} buildings are placed.`);
  if (errors.length > 0) return { ok: false, errors };

  const unsupported = (Array.isArray(raw.unsupported) ? raw.unsupported : []).slice(0, PLAN_LIMITS.warnings).map((u) => clean(u, PLAN_LIMITS.text)).filter(Boolean);
  void env;

  let style: PlanStyle | undefined;
  if (kind === 'interior' && isObj(raw.style)) {
    const s = raw.style;
    const building = BUILDING_STYLES.find((b) => b === s.building);
    if (!building) {
      warnings.push(`style: unknown building "${clean(s.building, 24)}" was ignored.`);
    } else {
      const glazing = GLAZING.find((g) => g === s.glazing) ?? 'standard';
      if (s.glazing !== undefined && !GLAZING.some((g) => g === s.glazing)) warnings.push('style: unknown glazing was ignored; standard was used.');
      const lighting = LIGHTING.find((l) => l === s.lighting) ?? 'warm';
      if (s.lighting !== undefined && !LIGHTING.some((l) => l === s.lighting)) warnings.push('style: unknown lighting mood was ignored; warm was used.');
      const ceilingHeight = typeof s.ceilingHeight === 'number' && Number.isFinite(s.ceilingHeight) ? Math.round(Math.min(8, Math.max(2.4, s.ceilingHeight)) * 10) / 10 : undefined;
      const wallColor = s.wallColor !== undefined ? parseColor(s.wallColor) : null;
      if (s.wallColor !== undefined && !wallColor) warnings.push(`style: wallColor "${clean(s.wallColor, 20)}" was not recognised and was ignored.`);
      const accentColor = s.accentColor !== undefined ? parseColor(s.accentColor) : null;
      if (s.accentColor !== undefined && !accentColor) warnings.push(`style: accentColor "${clean(s.accentColor, 20)}" was not recognised and was ignored.`);
      const floor = FLOOR_KINDS.find((f) => f === s.floor);
      if (s.floor !== undefined && !floor) warnings.push('style: unknown floor was ignored.');
      style = {
        building,
        glazing,
        lighting,
        ...(ceilingHeight !== undefined ? { ceilingHeight } : {}),
        ...(wallColor ? { wallColor } : {}),
        ...(accentColor ? { accentColor } : {}),
        ...(floor ? { floor } : {}),
      };
    }
  } else if (kind === 'interior' && raw.style !== undefined) {
    warnings.push('style was not an object and was ignored.');
  }

  const layout = kind === 'interior' && (raw.layout === 'rooms' || raw.layout === 'open-plan') ? raw.layout : undefined;
  if (kind === 'interior' && raw.layout !== undefined && !layout) warnings.push('layout was not recognised; rooms was used.');

  const plan: ScenePlan = {
    schema: SCENE_PLAN_SCHEMA,
    version: 1,
    title,
    summary,
    kind,
    timeOfDay,
    weather,
    buildings,
    streetItems,
    gardens,
    rooms,
    accessible: raw.accessible === true,
    ...(style ? { style } : {}),
    ...(layout ? { layout } : {}),
    unsupported,
  };
  return { ok: true, plan, warnings: warnings.slice(0, 30) };
}

/** True when `id` is a valid catalog id (for tests and the server prompt). */
export const isAssetId = (id: string): boolean => ASSET_IDS.includes(id);

// ----------------------------------------------------------------------
// Deterministic fallback plan (NOT AI): keyword program for the two scene kinds
// ----------------------------------------------------------------------

const has = (text: string, ...words: string[]) => words.some((w) => text.includes(w));

const item = (assetId: string, count: number): PlanItem => ({ assetId, count });

const INTERIOR_WORDS = [
  'interior',
  'inside',
  'room',
  'rooms',
  'kitchen',
  'bedroom',
  'bathroom',
  'dining room',
  'living room',
  'living space',
  'living area',
  'accessible home',
  'hospital',
  'clinic',
  'apartment',
  'loft',
  'penthouse',
  'furnished',
  'corridor',
  'ward',
  'museum',
  'gallery',
  'exhibition',
  'exhibit',
  'lobby',
  'classroom',
  'school',
  'library',
  'study',
  'office',
  'laboratory',
  'lab',
  'studio apartment',
  'great hall',
  'throne room',
];

export function looksLikeInterior(prompt: string): boolean {
  const t = prompt.toLowerCase();
  if (has(t, 'neighborhood', 'neighbourhood', 'streets', 'street', 'district', 'suburb', 'village', 'town', 'cottages')) {
    return has(t, 'interior', 'inside');
  }
  return (
    has(t, ...INTERIOR_WORDS) ||
    (/\b(home|house|residence|villa)\b/.test(t) &&
      has(t, 'wheelchair', 'accessible', 'open kitchen', 'corridor', 'furnished', 'modern', 'cozy', 'cosy', 'family', 'bedroom', 'bathroom', 'dining'))
  );
}

export function planFromKeywords(prompt: string): ScenePlan {
  const t = prompt.toLowerCase();
  const timeOfDay: TimeOfDay = has(t, 'night') ? 'night' : has(t, 'sunset', 'golden hour', 'evening') ? 'sunset' : has(t, 'dawn', 'sunrise', 'morning') ? 'dawn' : 'day';
  const weather: SceneWeather = has(t, 'fog', 'mist') ? 'fog' : has(t, 'rain') ? 'rain' : 'clear';
  const warnings = unsupportedWarnings(prompt);
  if (!looksLikeInterior(prompt)) {
    const isVillage = has(t, 'village', 'alpine', 'cottage', 'cottages', 'rural', 'countryside', 'hamlet');
    if (isVillage) {
      const villageWarnings = [...warnings];
      if (has(t, 'castle', 'fortress') && !villageWarnings.some((w) => /castle/i.test(w))) {
        villageWarnings.push('Medieval castle walls and towers are available in the landscape generator; the scene catalog uses gabled houses and garden pavilions.');
      }
      return {
        schema: SCENE_PLAN_SCHEMA,
        version: 1,
        title: has(t, 'alpine') ? 'Alpine village' : 'Countryside village',
        summary: 'A quiet village of gabled houses, villas, evergreen and broadleaf trees, garden benches and stone-lined paths.',
        kind: 'neighborhood',
        timeOfDay,
        weather,
        buildings: [item('house-gable', 5), item('house-villa', 3), item('house-modern', 2)],
        streetItems: [item('tree-fir', 24), item('tree-broadleaf', 22), item('street-lamp', 10), item('shrub', 28), item('flowers', 24), item('rock', 8)],
        gardens: [{ name: 'Village green', items: [item('bench', 6), item('tree-fir', 10), item('tree-broadleaf', 8), item('flowers', 20), item('fern', 10), item('rock', 6), item('picnic-table', 2), item('pavilion', 1)] }],
        rooms: [],
        accessible: false,
        unsupported: villageWarnings,
      };
    }
    return {
      schema: SCENE_PLAN_SCHEMA,
      version: 1,
      title: 'Residential neighborhood',
      summary: 'A residential neighborhood with a mix of houses, apartment buildings, tree-lined streets and a public garden.',
      kind: 'neighborhood',
      timeOfDay,
      weather,
      buildings: [item('house-modern', 4), item('house-gable', 4), item('townhouse', 4), item('house-villa', 2), item('apartment-block', 1)],
      streetItems: [item('tree-broadleaf', 44), item('street-lamp', 16), item('fire-hydrant', 4), item('trash-can', 6), item('car-parked', 10), item('shrub', 30), item('flowers', 20), item('planter-box', 6)],
      gardens: [{ name: 'Public garden', items: [item('bench', 8), item('tree-broadleaf', 14), item('flowers', 24), item('fern', 8), item('rock', 4), item('picnic-table', 2), item('pavilion', 1)] }],
      rooms: [],
      accessible: false,
      unsupported: warnings,
    };
  }
  const accessible = has(t, 'wheelchair', 'accessible', 'disab', 'mobility', 'grab bar', 'ramp');
  const castle = has(t, 'castle', 'great hall', 'throne', 'palace', 'fortress');
  if (castle) {
    const castleWarnings = [...warnings];
    castleWarnings.push('Stone battlements, castle towers and drawbridges are not in the interior catalog; interpreted with tall stone-floored halls, banquet tables, sculptures and artwork.');
    return {
      schema: SCENE_PLAN_SCHEMA,
      version: 1,
      title: 'Castle great hall',
      summary: 'A grand stone-floored castle interior with tall ceilings, dramatic lighting, an entrance hall, a banquet dining room and exhibition sculptures.',
      kind: 'interior',
      timeOfDay,
      weather,
      buildings: [],
      streetItems: [],
      gardens: [],
      style: { building: 'other', glazing: 'standard', lighting: 'dramatic', floor: 'stone', ceilingHeight: 4.8 },
      layout: 'rooms',
      rooms: [
        { type: 'lobby', label: 'Entrance hall', width: 7, depth: 6, openToPrevious: false, items: [item('pedestal', 2), item('sculpture', 2), item('museum-bench', 2), item('artwork', 4), item('potted-plant', 2)] },
        { type: 'dining', label: 'Great banquet hall', width: 9, depth: 7, openToPrevious: true, connection: 'open', items: [item('dining-table', 1), item('dining-chair', 6), item('bookshelf', 2), item('artwork', 4), item('museum-bench', 2)] },
      ],
      accessible,
      unsupported: castleWarnings,
    };
  }
  const museum = has(t, 'museum', 'gallery', 'exhibition', 'exhibit');
  if (museum) {
    // Room shapes mirror src/engine/acceptance.test.ts's hand-authored, already-verified museum
    // fixture (glass walls, pedestals, display cases, sculptures, artwork, benches) rather than
    // inventing new dimensions here. A museum reads as a museum through these objects and glass,
    // not through residential furniture with paintings added (src/scenekit/typology.ts's own
    // art-museum identity note) -- this branch exists so the deterministic, no-AI fallback no
    // longer produces a generic house floor plan for an explicit museum/gallery request.
    return {
      schema: SCENE_PLAN_SCHEMA,
      version: 1,
      title: 'Art museum',
      summary: 'A modern art museum with a spacious entrance lobby, glass walls, warm lighting, exhibition pedestals, display cases, sculptures and artwork.',
      kind: 'interior',
      timeOfDay,
      weather,
      buildings: [],
      streetItems: [],
      gardens: [],
      style: { building: 'museum', glazing: 'glass-walls', lighting: 'warm', floor: 'polished' },
      layout: 'rooms',
      rooms: [
        { type: 'lobby', label: 'Entrance lobby', width: 7, depth: 6, openToPrevious: false, items: [item('info-stand', 1), item('potted-plant', 3), item('museum-bench', 2)] },
        { type: 'gallery', label: 'Main gallery', width: 10, depth: 8, openToPrevious: true, items: [item('pedestal', 4), item('display-case', 3), item('sculpture', 2), item('artwork', 6), item('museum-bench', 2), item('potted-plant', 4)] },
      ],
      accessible,
      unsupported: warnings,
    };
  }
  const school = has(t, 'school', 'classroom', 'library', 'lecture', 'learning', 'study');
  if (school) {
    return {
      schema: SCENE_PLAN_SCHEMA,
      version: 1,
      title: has(t, 'library') ? 'Study library' : 'School classroom',
      summary: 'A bright educational interior with an entrance lobby, a furnished classroom with desks, chalkboard and bookshelves, and a quiet study room.',
      kind: 'interior',
      timeOfDay,
      weather,
      buildings: [],
      streetItems: [],
      gardens: [],
      style: { building: 'school', glazing: 'large', lighting: 'bright', floor: 'oak' },
      layout: 'rooms',
      rooms: [
        { type: 'lobby', label: 'School lobby', width: 6, depth: 5.5, openToPrevious: false, items: [item('info-stand', 1), item('museum-bench', 1), item('potted-plant', 2), item('ceiling-lamp', 1)] },
        {
          type: 'office',
          label: 'Classroom',
          width: 8,
          depth: 6.5,
          openToPrevious: false,
          items: [item('office-desk', 2), item('dining-chair', 2), item('chalkboard', 1), item('bookshelf', 2), item('potted-plant', 2), ...(accessible ? [item('wheelchair', 1)] : []), item('ceiling-lamp', 2)],
        },
        { type: 'play', label: 'Reading & activity corner', width: 6.5, depth: 6.5, openToPrevious: true, connection: 'open', items: [item('child-desk', 2), item('child-chair', 2), item('bookshelf', 1), item('chalkboard', 1), item('play-mat', 1), item('ceiling-lamp', 1)] },
      ],
      accessible,
      unsupported: warnings,
    };
  }
  const hospital = has(t, 'hospital', 'clinic', 'pediatric', 'paediatric', 'ward');
  if (hospital) {
    return {
      schema: SCENE_PLAN_SCHEMA,
      version: 1,
      title: 'Pediatric clinic',
      summary: 'A welcoming clinic with reception, waiting area, examination rooms and a children\'s play area.',
      kind: 'interior',
      timeOfDay,
      weather,
      buildings: [],
      streetItems: [],
      gardens: [],
      rooms: [
        { type: 'reception', label: 'Reception', width: 7, depth: 6, openToPrevious: false, items: [item('reception-counter', 1), item('office-desk', 1), item('potted-plant', 2), item('ceiling-lamp', 2)] },
        { type: 'waiting', label: 'Waiting area', width: 7, depth: 5.5, openToPrevious: true, items: [item('sofa', 2), item('armchair', 2), item('coffee-table', 1), item('potted-plant', 2), item('television', 1), item('ceiling-lamp', 2)] },
        { type: 'exam', label: 'Examination room 1', width: 4, depth: 4.2, openToPrevious: false, items: [item('exam-bed', 1), item('office-desk', 1), item('dining-chair', 2), item('cabinet', 1), item('ceiling-lamp', 1)] },
        { type: 'exam', label: 'Examination room 2', width: 4, depth: 4.2, openToPrevious: false, items: [item('exam-bed', 1), item('office-desk', 1), item('dining-chair', 2), item('cabinet', 1), item('ceiling-lamp', 1)] },
        { type: 'play', label: "Children's play area", width: 8, depth: 6, openToPrevious: false, items: [item('play-mat', 2), item('child-desk', 2), item('child-chair', 6), item('toy-duck', 4), item('toy-ball', 3), item('bookshelf', 1), item('chalkboard', 1), item('potted-plant', 2), item('ceiling-lamp', 2)] },
      ],
      accessible: true,
      unsupported: warnings,
    };
  }
  const isModern = has(t, 'modern', 'minimalist', 'contemporary', 'loft', 'penthouse', 'glass');
  const isFamily = has(t, 'family', 'three-bedroom', 'three bedroom', 'two-bedroom', 'two bedroom', 'bedrooms', 'bathrooms');
  return {
    schema: SCENE_PLAN_SCHEMA,
    version: 1,
    title: accessible ? 'Accessible contemporary home' : isFamily ? 'Furnished family house' : isModern ? 'Modern interior' : 'Contemporary home',
    summary: isFamily
      ? 'A furnished family home with separate bedrooms, bathroom, an open living room and kitchen, and bright interior lighting.'
      : 'A single-storey home with open living and kitchen space, wide corridors, a bedroom and an accessible bathroom.',
    kind: 'interior',
    timeOfDay,
    weather,
    buildings: [],
    streetItems: [],
    gardens: [],
    ...(isModern ? { style: { building: 'apartment' as const, glazing: 'large' as const, lighting: 'warm' as const, floor: 'oak' as const }, layout: 'open-plan' as const } : {}),
    rooms: [
      { type: 'entry', label: 'Entrance', width: 3.2, depth: 3, openToPrevious: false, items: [item('potted-plant', 1), item('cabinet', 1), item('ceiling-lamp', 1)] },
      { type: 'living', label: 'Living room', width: 6, depth: 5, openToPrevious: false, items: [item('sofa', 1), item('armchair', 1), item('coffee-table', 1), item('television', 1), item('bookshelf', 1), item('rug', 1), item('potted-plant', 2), ...(accessible ? [item('wheelchair', 1)] : []), item('ceiling-lamp', 2)] },
      { type: 'kitchen', label: 'Open kitchen', width: 5, depth: 5, openToPrevious: true, connection: isModern ? 'none' : 'open', items: [item('kitchen-counter', 2), item('kitchen-island', 1), item('refrigerator', 1), item('stove', 1), item('dining-table', 1), item('dining-chair', 4), item('ceiling-lamp', 2)] },
      { type: 'bedroom', label: isFamily ? 'Primary bedroom' : 'Bedroom', width: 4.4, depth: 4.4, openToPrevious: false, items: [item('bed-double', 1), item('side-table', 2), item('drawers', 1), item('wardrobe', 1), item('rug', 1), item('ceiling-lamp', 1)] },
      ...(isFamily ? [{ type: 'bedroom' as const, label: 'Second bedroom', width: 4.0, depth: 4.0, openToPrevious: false, items: [item('bed-single', 1), item('side-table', 1), item('bookshelf', 1), item('ceiling-lamp', 1)] }] : []),
      { type: 'bathroom', label: accessible ? 'Accessible bathroom' : 'Bathroom', width: 3.4, depth: 3.2, openToPrevious: false, items: [item('toilet', 1), item('wall-basin', 1), item('roll-in-shower', 1), ...(accessible ? [item('grab-bar', 2)] : []), item('ceiling-lamp', 1)] },
    ],
    accessible,
    unsupported: warnings,
  };
}
