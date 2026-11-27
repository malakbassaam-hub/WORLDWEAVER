/**
 * Realistic scene asset catalog with semantic metadata (no three.js, no DOM).
 *
 * Every entry is something the renderer can actually draw today, either a
 * CC0 Poly Haven glTF model (optimised, in public/assets/photoreal/models) or
 * a procedural PBR recipe (src/render/scenekit-archetypes.ts). The AI plan
 * chooses ONLY from these ids; anything else is reported as unsupported.
 *
 * `height` is the real-world height in metres the model is normalised to.
 * `footprint` [width, depth] in metres is what the layout engine reserves.
 */
import { ASSET_SIZES } from './metrics';

export type Environment = 'exterior' | 'interior';
export type AssetCategory = 'building' | 'vegetation' | 'street' | 'vehicle' | 'furniture' | 'appliance' | 'decor' | 'accessibility' | 'toy' | 'surface';
/**
 * How the layout engine may place the asset.
 * - lot:          a building on a plot facing a street
 * - street-tree:  along the curb line
 * - street-furniture: on the sidewalk, facing the road
 * - curb-parked:  parallel to the curb on the street
 * - yard:         small vegetation/rocks around buildings
 * - garden:       scattered or lined up inside a public garden
 * - garden-feature: a focal structure in a garden
 * - wall:         against a wall, facing into the room
 * - floor:        free-standing on the floor
 * - table-set:    around a table (chairs)
 * - ceiling:      hangs from the ceiling plane
 * - surface:      flat ground cover (roads, lawns, pavements)
 */
export type Placement = 'lot' | 'street-tree' | 'street-furniture' | 'curb-parked' | 'yard' | 'garden' | 'garden-feature' | 'wall' | 'floor' | 'table-set' | 'ceiling' | 'surface';

export type RoomType = 'living' | 'kitchen' | 'dining' | 'bedroom' | 'bathroom' | 'corridor' | 'reception' | 'waiting' | 'exam' | 'play' | 'office' | 'entry' | 'gallery' | 'lobby' | 'possibility-lab' | 'lab';
export const ROOM_TYPES: readonly RoomType[] = ['living', 'kitchen', 'dining', 'bedroom', 'bathroom', 'corridor', 'reception', 'waiting', 'exam', 'play', 'office', 'entry', 'gallery', 'lobby', 'possibility-lab', 'lab'];

export interface SceneAsset {
  /** Short stable id used in plans, e.g. "tree-broadleaf". */
  readonly id: string;
  /** Entity archetype name, `asset.<id>` (models) or `arch.<id>` (procedural). */
  readonly archetype: string;
  readonly kind: 'glb' | 'procedural';
  /** glTF model ids (folders under /assets/photoreal/models). Several = variants chosen per entity. */
  readonly models: readonly string[];
  readonly label: string;
  readonly labelAr: string;
  readonly category: AssetCategory;
  readonly environments: readonly Environment[];
  /** Search words and what the object is for. Shown to the model. */
  readonly tags: readonly string[];
  readonly placement: Placement;
  /** Real height in metres. */
  readonly height: number;
  /** [width, depth] in metres reserved around the object. */
  readonly footprint: readonly [number, number];
  /** Rooms this belongs in (interior furniture). */
  readonly rooms?: readonly RoomType[];
  /** True for objects that make a space usable for a wheelchair user. */
  readonly accessible?: boolean;
  /** Most copies one plan may place. */
  readonly maxCount: number;
  /** Vertical offset of the model's base above the surface, metres (rarely needed). */
  readonly lift?: number;
}

function footprintFromMetrics(model: string, height: number): readonly [number, number] {
  const size = ASSET_SIZES[model];
  if (!size || size[1] <= 0) return [1, 1];
  const k = height / size[1];
  return [Math.round(size[0] * k * 100) / 100, Math.round(size[2] * k * 100) / 100];
}

const glb = (
  id: string,
  models: readonly string[],
  label: string,
  labelAr: string,
  category: AssetCategory,
  environments: readonly Environment[],
  tags: readonly string[],
  placement: Placement,
  height: number,
  extra: { footprint?: readonly [number, number]; rooms?: readonly RoomType[]; accessible?: boolean; maxCount?: number; lift?: number } = {},
): SceneAsset => ({
  id,
  archetype: `asset.${id}`,
  kind: 'glb',
  models,
  label,
  labelAr,
  category,
  environments,
  tags,
  placement,
  height,
  footprint: extra.footprint ?? footprintFromMetrics(models[0] as string, height),
  ...(extra.rooms ? { rooms: extra.rooms } : {}),
  ...(extra.accessible ? { accessible: true } : {}),
  maxCount: extra.maxCount ?? 40,
  ...(extra.lift ? { lift: extra.lift } : {}),
});

const proc = (
  id: string,
  label: string,
  labelAr: string,
  category: AssetCategory,
  environments: readonly Environment[],
  tags: readonly string[],
  placement: Placement,
  height: number,
  footprint: readonly [number, number],
  extra: { rooms?: readonly RoomType[]; accessible?: boolean; maxCount?: number } = {},
): SceneAsset => ({
  id,
  archetype: `arch.${id}`,
  kind: 'procedural',
  models: [],
  label,
  labelAr,
  category,
  environments,
  tags,
  placement,
  height,
  footprint,
  ...(extra.rooms ? { rooms: extra.rooms } : {}),
  ...(extra.accessible ? { accessible: true } : {}),
  maxCount: extra.maxCount ?? 30,
});

const EXT: readonly Environment[] = ['exterior'];
const INT: readonly Environment[] = ['interior'];
const BOTH: readonly Environment[] = ['exterior', 'interior'];

export const SCENE_ASSETS: readonly SceneAsset[] = [
  // ---- buildings (procedural PBR: plaster, brick, timber, tiles; windows, doors, roofs)
  proc('house-modern', 'Modern house', 'منزل حديث', 'building', EXT, ['house', 'home', 'residential', 'modern', 'flat roof', 'contemporary', 'detached'], 'lot', 7, [13, 11], { maxCount: 16 }),
  proc('house-gable', 'Gabled family house', 'منزل بسقف مائل', 'building', EXT, ['house', 'home', 'residential', 'traditional', 'gable roof', 'family', 'detached', 'suburban'], 'lot', 8.5, [11, 9], { maxCount: 16 }),
  proc('house-villa', 'Villa with hip roof', 'فيلا', 'building', EXT, ['villa', 'house', 'residential', 'hip roof', 'mediterranean', 'large', 'detached'], 'lot', 8.5, [14, 12], { maxCount: 10 }),
  proc('townhouse', 'Brick townhouse', 'منزل متلاصق', 'building', EXT, ['townhouse', 'terrace', 'row house', 'brick', 'residential', 'urban'], 'lot', 10, [7, 11], { maxCount: 16 }),
  proc('apartment-block', 'Apartment building', 'مبنى سكني', 'building', EXT, ['apartment', 'flats', 'residential', 'multi-storey', 'block', 'condominium', 'mid-rise', 'urban'], 'lot', 16, [26, 15], { maxCount: 8 }),
  proc('pavilion', 'Garden pavilion', 'جناح حديقة', 'building', EXT, ['pavilion', 'gazebo', 'shelter', 'garden', 'public', 'park'], 'garden-feature', 4, [7, 7], { maxCount: 4 }),
  // ---- ground surfaces (procedural PBR)
  proc('road', 'Asphalt road', 'طريق', 'surface', EXT, ['road', 'street', 'asphalt'], 'surface', 0.02, [8, 8], { maxCount: 40 }),
  proc('sidewalk', 'Pavement', 'رصيف', 'surface', EXT, ['sidewalk', 'pavement', 'footpath', 'concrete'], 'surface', 0.12, [3, 3], { maxCount: 80 }),
  proc('room', 'Room', 'غرفة', 'surface', INT, ['room', 'floor', 'walls'], 'surface', 2.7, [4, 4], { maxCount: 40 }),
  proc('lawn', 'Lawn', 'عشب', 'surface', EXT, ['lawn', 'grass', 'garden', 'park', 'green'], 'surface', 0.03, [10, 10], { maxCount: 40 }),
  proc('plaza', 'Paved plaza', 'ساحة', 'surface', EXT, ['plaza', 'square', 'paved', 'path', 'garden path'], 'surface', 0.06, [6, 6], { maxCount: 40 }),
  // ---- vegetation (glTF)
  glb('tree-broadleaf', ['tree_small_02'], 'Broadleaf tree', 'شجرة عريضة الأوراق', 'vegetation', EXT, ['tree', 'street tree', 'shade', 'park', 'garden', 'leafy'], 'street-tree', 7.5, { footprint: [5, 5], maxCount: 80 }),
  glb('tree-fir', ['fir_tree_01'], 'Fir tree (sparse when simplified)', 'شجرة التنوب', 'vegetation', EXT, ['fir', 'conifer', 'evergreen', 'spruce', 'pine'], 'garden', 11, { footprint: [4.5, 4.5], maxCount: 60 }),
  glb('shrub', ['shrub_02'], 'Shrub', 'شجيرة', 'vegetation', EXT, ['shrub', 'bush', 'hedge', 'garden', 'greenery'], 'yard', 1.4, { footprint: [1.8, 1.8], maxCount: 120 }),
  glb('flowers', ['flower_gazania', 'flower_ursinia'], 'Flower bed', 'زهور', 'vegetation', EXT, ['flowers', 'flower bed', 'garden', 'colourful', 'blossom'], 'garden', 0.45, { footprint: [1.2, 1.2], maxCount: 120 }),
  glb('grass-tuft', ['grass_medium_02'], 'Tall grass', 'عشب طويل', 'vegetation', EXT, ['grass', 'meadow', 'tuft'], 'yard', 0.6, { footprint: [1, 1], maxCount: 120 }),
  glb('rock', ['boulder_01'], 'Boulder', 'صخرة', 'vegetation', EXT, ['rock', 'boulder', 'stone', 'garden feature'], 'garden', 0.9, { footprint: [1.5, 1.5], maxCount: 40 }),
  glb('potted-plant', ['potted_plant_01', 'potted_plant_02'], 'Potted plant', 'نبتة في وعاء', 'decor', BOTH, ['plant', 'potted plant', 'greenery', 'indoor plant', 'decor'], 'floor', 1.0, { footprint: [0.7, 0.7], maxCount: 40, rooms: ['living', 'dining', 'reception', 'waiting', 'entry', 'play', 'office', 'corridor', 'lab'] }),
  glb('planter-box', ['planter_box_01'], 'Planter box', 'حوض زراعة', 'decor', EXT, ['planter', 'flower box', 'garden', 'plants'], 'garden', 0.45, { footprint: [1, 0.5], maxCount: 40 }),
  glb('fern', ['fern_02'], 'Fern', 'سرخس', 'vegetation', EXT, ['fern', 'undergrowth', 'garden'], 'garden', 0.8, { footprint: [1.2, 1.2], maxCount: 60 }),
  // ---- street furniture and vehicles (glTF)
  glb('street-lamp', ['street_lamp_01'], 'Street lamp', 'عمود إنارة', 'street', EXT, ['lamp', 'street light', 'lighting', 'lamp post'], 'street-furniture', 4.2, { footprint: [0.6, 0.6], maxCount: 60 }),
  glb('bench', ['painted_wooden_bench'], 'Wooden bench', 'مقعد خشبي', 'street', EXT, ['bench', 'seating', 'park bench', 'public', 'garden'], 'garden', 0.9, { footprint: [1.7, 0.7], maxCount: 40 }),
  glb('street-seating', ['modular_street_seating'], 'Public seating', 'مقاعد عامة', 'street', EXT, ['seating', 'bench', 'plaza', 'public', 'modern'], 'street-furniture', 0.95, { footprint: [4.3, 0.8], maxCount: 20 }),
  glb('trash-can', ['metal_trash_can'], 'Street bin', 'سلة مهملات', 'street', EXT, ['bin', 'trash', 'waste', 'litter'], 'street-furniture', 0.95, { footprint: [0.7, 0.7], maxCount: 30 }),
  glb('fire-hydrant', ['fire_hydrant'], 'Fire hydrant', 'صنبور حريق', 'street', EXT, ['hydrant', 'fire', 'safety', 'street'], 'street-furniture', 0.8, { footprint: [0.5, 0.5], maxCount: 12 }),
  glb('picnic-table', ['wooden_picnic_table'], 'Picnic table', 'طاولة نزهة', 'street', EXT, ['picnic', 'table', 'park', 'garden', 'public'], 'garden', 0.8, { footprint: [2.3, 3], maxCount: 12 }),
  glb('cafe-set', ['outdoor_table_chair_set_01'], 'Outdoor table and chairs', 'طاولة وكراسي خارجية', 'street', EXT, ['cafe', 'table', 'chairs', 'outdoor', 'terrace', 'garden'], 'garden', 0.9, { footprint: [1.8, 0.9], maxCount: 12 }),
  glb('car-parked', ['covered_car'], 'Parked car', 'سيارة', 'vehicle', EXT, ['car', 'vehicle', 'parked', 'street'], 'curb-parked', 1.4, { footprint: [1.9, 4.4], maxCount: 24 }),
  // ---- interior furniture (glTF)
  glb('sofa', ['sofa_02'], 'Sofa', 'أريكة', 'furniture', INT, ['sofa', 'couch', 'seating', 'living room', 'lounge'], 'wall', 0.75, { rooms: ['living', 'waiting', 'play', 'reception'], maxCount: 12 }),
  glb('armchair', ['ArmChair_01', 'modern_arm_chair_01'], 'Armchair', 'كرسي بذراعين', 'furniture', INT, ['armchair', 'chair', 'seating', 'lounge'], 'floor', 1.0, { rooms: ['living', 'waiting', 'reception', 'bedroom'], maxCount: 16 }),
  glb('dining-table', ['dining_table'], 'Dining table', 'طاولة طعام', 'furniture', INT, ['table', 'dining', 'meal', 'kitchen table'], 'floor', 0.8, { rooms: ['dining', 'kitchen'], maxCount: 6, accessible: true }),
  glb('dining-chair', ['dining_chair_02'], 'Dining chair', 'كرسي طعام', 'furniture', INT, ['chair', 'dining', 'seat'], 'table-set', 0.95, { rooms: ['dining', 'kitchen', 'office', 'waiting'], maxCount: 40 }),
  glb('coffee-table', ['modern_coffee_table_01'], 'Coffee table', 'طاولة قهوة', 'furniture', INT, ['coffee table', 'table', 'living room', 'low table'], 'floor', 0.39, { rooms: ['living', 'waiting', 'play'], maxCount: 10, accessible: true }),
  glb('side-table', ['side_table_01'], 'Side table', 'طاولة جانبية', 'furniture', INT, ['side table', 'nightstand', 'bedside', 'table'], 'wall', 0.55, { rooms: ['bedroom', 'living', 'waiting'], maxCount: 20 }),
  glb('cabinet', ['painted_wooden_cabinet'], 'Cabinet', 'خزانة', 'furniture', INT, ['cabinet', 'storage', 'cupboard', 'sideboard'], 'wall', 1.18, { rooms: ['living', 'kitchen', 'dining', 'exam', 'office', 'reception', 'lab'], maxCount: 20 }),
  glb('drawers', ['drawer_cabinet'], 'Chest of drawers', 'خزانة أدراج', 'furniture', INT, ['drawers', 'dresser', 'storage', 'chest'], 'wall', 1.0, { rooms: ['bedroom', 'living', 'exam'], maxCount: 12 }),
  glb('bookshelf', ['wooden_bookshelf_worn'], 'Bookshelf', 'رف كتب', 'furniture', INT, ['bookshelf', 'books', 'shelf', 'library', 'storage'], 'wall', 2.0, { rooms: ['living', 'office', 'waiting', 'play', 'bedroom', 'lab'], maxCount: 12 }),
  glb('bed', ['old_bed_frame'], 'Bed', 'سرير', 'furniture', INT, ['bed', 'bedroom', 'sleep', 'mattress'], 'wall', 1.2, { rooms: ['bedroom'], maxCount: 8, accessible: true }),
  glb('television', ['television_02'], 'Television', 'تلفاز', 'appliance', INT, ['tv', 'television', 'screen', 'media'], 'wall', 0.41, { rooms: ['living', 'waiting', 'bedroom', 'play'], maxCount: 8 }),
  glb('stove', ['electric_stove'], 'Electric stove', 'موقد كهربائي', 'appliance', INT, ['stove', 'oven', 'cooker', 'kitchen', 'cooking'], 'wall', 0.86, { rooms: ['kitchen'], maxCount: 3 }),
  glb('ceiling-lamp', ['modern_ceiling_lamp_01'], 'Ceiling lamp', 'مصباح سقف', 'decor', INT, ['lamp', 'light', 'ceiling', 'lighting'], 'ceiling', 0.55, { rooms: ROOM_TYPES, maxCount: 40 }),
  glb('wheelchair', ['wheelchair_01'], 'Wheelchair', 'كرسي متحرك', 'accessibility', INT, ['wheelchair', 'accessible', 'mobility', 'disability'], 'floor', 1.1, { rooms: ['living', 'bedroom', 'kitchen', 'waiting', 'corridor', 'reception', 'exam'], accessible: true, maxCount: 4 }),
  glb('office-desk', ['metal_office_desk'], 'Desk', 'مكتب', 'furniture', INT, ['desk', 'reception desk', 'office', 'workstation', 'counter', 'lab bench', 'workbench'], 'floor', 0.79, { rooms: ['office', 'reception', 'exam', 'lab'], maxCount: 12, accessible: true }),
  glb('child-chair', ['SchoolChair_01'], "Child's chair", 'كرسي طفل', 'furniture', INT, ['child', 'chair', 'kids', 'school', 'small chair'], 'table-set', 0.65, { rooms: ['play', 'waiting'], maxCount: 40 }),
  glb('child-desk', ['SchoolDesk_01'], "Child's table", 'طاولة طفل', 'furniture', INT, ['child', 'desk', 'kids', 'table', 'activity table', 'school'], 'floor', 0.6, { rooms: ['play', 'waiting'], maxCount: 12 }),
  glb('toy-duck', ['rubber_duck_toy'], 'Rubber duck toy', 'بطة مطاطية', 'toy', INT, ['toy', 'duck', 'child', 'play'], 'floor', 0.28, { rooms: ['play', 'waiting', 'bathroom'], maxCount: 12, lift: 0 }),
  glb('toy-ball', ['football'], 'Ball', 'كرة', 'toy', INT, ['toy', 'ball', 'football', 'child', 'play'], 'floor', 0.22, { rooms: ['play', 'waiting'], maxCount: 12 }),
  glb('chalkboard', ['standing_chalkboard_01'], 'Standing chalkboard', 'سبورة', 'decor', INT, ['chalkboard', 'board', 'sign', 'education', 'drawing', 'whiteboard', 'research notes'], 'floor', 1.5, { rooms: ['play', 'reception', 'waiting', 'lab'], maxCount: 6 }),
  // ---- procedural interior pieces
  proc('kitchen-counter', 'Kitchen counter run', 'خزائن مطبخ', 'furniture', INT, ['kitchen', 'counter', 'cabinets', 'worktop'], 'wall', 0.9, [2.4, 0.65], { rooms: ['kitchen'], maxCount: 10 }),
  proc('kitchen-island', 'Kitchen island', 'جزيرة مطبخ', 'furniture', INT, ['kitchen', 'island', 'open kitchen', 'counter', 'breakfast bar'], 'floor', 0.9, [2.4, 1.0], { rooms: ['kitchen'], maxCount: 2, accessible: true }),
  proc('refrigerator', 'Refrigerator', 'ثلاجة', 'appliance', INT, ['fridge', 'refrigerator', 'kitchen'], 'wall', 1.8, [0.75, 0.7], { rooms: ['kitchen'], maxCount: 3 }),
  proc('reception-counter', 'Reception counter', 'مكتب استقبال', 'furniture', INT, ['reception', 'counter', 'front desk', 'desk', 'check-in'], 'floor', 1.05, [3.2, 0.9], { rooms: ['reception', 'entry'], maxCount: 2, accessible: true }),
  proc('exam-bed', 'Examination couch', 'سرير فحص', 'furniture', INT, ['exam', 'examination', 'couch', 'clinic', 'medical', 'treatment', 'bed'], 'wall', 0.8, [0.75, 1.95], { rooms: ['exam'], maxCount: 8, accessible: true }),
  proc('play-mat', 'Soft play mat', 'سجادة لعب', 'furniture', INT, ['play', 'mat', 'soft play', 'child', 'rug', 'carpet'], 'floor', 0.04, [3, 3], { rooms: ['play', 'waiting'], maxCount: 8 }),
  proc('rug', 'Rug', 'سجادة', 'decor', INT, ['rug', 'carpet', 'living room'], 'floor', 0.02, [2.8, 2], { rooms: ['living', 'bedroom'], maxCount: 8 }),
  // ---- procedural PBR fixtures and cabinetry (src/render/engine-archetypes.ts)
  // ---- procedural PBR cabinetry, bathroom suite and beds (src/render/engine-archetypes.ts)
  proc('toilet', 'Toilet', 'مرحاض', 'furniture', INT, ['toilet', 'wc', 'lavatory', 'bathroom'], 'wall', 0.83, [0.4, 0.7], { rooms: ['bathroom'], maxCount: 6, accessible: true }),
  proc('roll-in-shower', 'Roll-in shower', 'دش بدون عتبة', 'accessibility', INT, ['shower', 'roll-in shower', 'level-access shower', 'accessible shower', 'shower seat', 'bathroom'], 'wall', 2.1, [1.5, 1.2], { rooms: ['bathroom'], maxCount: 4, accessible: true }),
  proc('kitchen-base', 'Kitchen base cabinet', 'خزانة مطبخ سفلية', 'furniture', INT, ['kitchen', 'cabinet', 'base unit', 'counter', 'worktop'], 'wall', 0.9, [0.6, 0.62], { rooms: ['kitchen'], maxCount: 24 }),
  proc('kitchen-drawers', 'Kitchen drawer unit', 'وحدة أدراج مطبخ', 'furniture', INT, ['kitchen', 'drawers', 'base unit', 'counter'], 'wall', 0.9, [0.6, 0.62], { rooms: ['kitchen'], maxCount: 12 }),
  proc('kitchen-sink', 'Kitchen sink unit', 'حوض مطبخ', 'furniture', INT, ['kitchen', 'sink', 'washing up', 'tap'], 'wall', 1.15, [0.6, 0.62], { rooms: ['kitchen'], maxCount: 3 }),
  proc('kitchen-upper', 'Wall cabinet', 'خزانة جدارية', 'furniture', INT, ['kitchen', 'wall cabinet', 'upper cabinet', 'cupboard'], 'wall', 0.7, [0.6, 0.35], { rooms: ['kitchen'], maxCount: 20 }),
  proc('bed-double', 'Double bed', 'سرير مزدوج', 'furniture', INT, ['bed', 'double bed', 'bedroom', 'sleep'], 'wall', 0.95, [1.7, 2.1], { rooms: ['bedroom'], maxCount: 4, accessible: true }),
  proc('bed-single', 'Single bed', 'سرير مفرد', 'furniture', INT, ['bed', 'single bed', 'bedroom', 'sleep', 'child'], 'wall', 0.95, [1.05, 2.1], { rooms: ['bedroom', 'exam'], maxCount: 6, accessible: true }),
  proc('wardrobe', 'Wardrobe', 'خزانة ملابس', 'furniture', INT, ['wardrobe', 'closet', 'clothes', 'storage', 'bedroom'], 'wall', 2.1, [1.2, 0.55], { rooms: ['bedroom'], maxCount: 4 }),
  // ---- museum and exhibition (simple procedural models vendored from src/render/kilo/museum-equipment.ts)
  proc('pedestal', 'Exhibition pedestal', 'قاعدة عرض', 'decor', INT, ['pedestal', 'plinth', 'exhibit stand', 'museum', 'gallery', 'sculpture stand'], 'floor', 1.05, [0.62, 0.62], { rooms: ['gallery', 'lobby'], maxCount: 30 }),
  proc('display-case', 'Glass display case', 'خزانة عرض زجاجية', 'furniture', INT, ['display case', 'vitrine', 'showcase', 'glass case', 'museum', 'exhibition display', 'exhibit'], 'floor', 1.1, [1.25, 0.65], { rooms: ['gallery', 'lobby'], maxCount: 24 }),
  proc('museum-bench', 'Gallery bench', 'مقعد معرض', 'furniture', INT, ['bench', 'seating', 'museum', 'gallery', 'comfortable seating'], 'floor', 0.5, [1.8, 0.5], { rooms: ['gallery', 'lobby', 'waiting'], maxCount: 20 }),
  proc('artwork', 'Framed artwork', 'لوحة فنية', 'decor', INT, ['painting', 'artwork', 'picture', 'canvas', 'museum', 'gallery', 'wall art', 'exhibit'], 'wall', 1.2, [1.0, 0.05], { rooms: ['gallery', 'lobby', 'living', 'reception', 'waiting', 'corridor'], maxCount: 40 }),
  proc('sculpture', 'Abstract sculpture', 'منحوتة تجريدية', 'decor', INT, ['sculpture', 'statue', 'art piece', 'modern art', 'museum', 'gallery', 'exhibit'], 'floor', 1.5, [0.8, 0.8], { rooms: ['gallery', 'lobby'], maxCount: 20 }),
  proc('info-stand', 'Information stand', 'حامل معلومات', 'furniture', INT, ['information', 'info stand', 'label', 'museum', 'kiosk'], 'floor', 1.3, [0.4, 0.3], { rooms: ['gallery', 'lobby', 'reception'], maxCount: 12 }),
  proc('space-exhibit', 'Interactive exhibit', 'معروضة تفاعلية', 'furniture', INT, ['interactive exhibit', 'science exhibit', 'planetarium', 'space', 'museum'], 'floor', 1.5, [1.0, 1.0], { rooms: ['gallery'], maxCount: 6 }),
  // ---- clinic and paediatric (simple procedural models vendored from src/render/kilo/medical-equipment.ts)
  proc('medical-monitor', 'Patient monitor', 'شاشة مراقبة', 'appliance', INT, ['monitor', 'patient monitor', 'vital signs', 'medical equipment', 'medical', 'instrument readout', 'lab equipment'], 'floor', 1.2, [0.5, 0.5], { rooms: ['exam', 'lab'], maxCount: 6 }),
  proc('iv-stand', 'IV stand', 'حامل محلول', 'appliance', INT, ['iv stand', 'drip stand', 'infusion', 'medical equipment', 'medical'], 'floor', 1.8, [0.6, 0.6], { rooms: ['exam'], maxCount: 6 }),
  proc('medical-cabinet', 'Medical cabinet', 'خزانة طبية', 'furniture', INT, ['medical cabinet', 'supplies', 'storage', 'medical equipment', 'medical', 'lab storage', 'reagent cabinet', 'specimen cabinet'], 'wall', 1.8, [1.2, 0.5], { rooms: ['exam', 'office', 'lab'], maxCount: 8 }),
  proc('exam-lamp', 'Examination lamp', 'مصباح فحص', 'appliance', INT, ['exam light', 'examination lamp', 'medical light', 'medical equipment', 'medical'], 'floor', 1.6, [0.4, 0.4], { rooms: ['exam'], maxCount: 6 }),
  proc('pediatric-bed', 'Paediatric bed', 'سرير أطفال', 'furniture', INT, ['pediatric bed', 'paediatric bed', 'child bed', 'cot', 'medical bed', 'children', 'ward'], 'wall', 0.75, [1.5, 0.85], { rooms: ['exam', 'bedroom'], maxCount: 8, accessible: true }),
  proc('play-structure', 'Soft play structure', 'هيكل لعب', 'toy', INT, ['play structure', 'play equipment', 'climbing', 'soft play', 'play corner', 'children', 'play'], 'floor', 1.0, [1.2, 1.2], { rooms: ['play', 'waiting', 'exam'], maxCount: 6 }),
  proc('family-seating', 'Family seating', 'مقاعد عائلية', 'furniture', INT, ['family seating', 'waiting seats', 'parents seating', 'comfortable seating', 'bench', 'waiting'], 'wall', 0.8, [1.6, 0.6], { rooms: ['waiting', 'reception', 'exam', 'lobby'], maxCount: 12 }),
  proc('sensory-panel', 'Sensory panel', 'لوحة حسية', 'decor', INT, ['sensory', 'sensory panel', 'calming', 'light panel', 'children'], 'wall', 1.2, [1.0, 0.08], { rooms: ['play', 'waiting', 'exam'], maxCount: 8 }),
  // ---- Possibility Lab (simple procedural models vendored from src/render/kilo/possibility-lab-components.ts)
  proc('tech-desk', 'Curved tech desk', 'مكتب تقني منحني', 'furniture', INT, ['desk', 'curved desk', 'tech', 'workstation', 'futuristic', 'possibility lab'], 'floor', 0.75, [2.0, 0.8], { rooms: ['possibility-lab'], maxCount: 6, accessible: true }),
  proc('display-frame', 'Futuristic display frame', 'شاشة عرض مستقبلية', 'decor', INT, ['display', 'screen', 'futuristic', 'frame', 'tech', 'possibility lab'], 'wall', 1.0, [1.6, 0.1], { rooms: ['possibility-lab'], maxCount: 10 }),
  proc('circular-platform', 'Circular platform', 'منصة دائرية', 'furniture', INT, ['platform', 'circular platform', 'stage', 'tech', 'possibility lab'], 'floor', 0.15, [2.0, 2.0], { rooms: ['possibility-lab'], maxCount: 4, accessible: true }),
  proc('tech-glass-panel', 'Glass partition panel', 'لوحة زجاجية', 'decor', INT, ['glass panel', 'partition', 'divider', 'tech', 'possibility lab'], 'floor', 1.5, [2.0, 0.05], { rooms: ['possibility-lab'], maxCount: 8 }),
  proc('screen-mount', 'Wall screen mount', 'حامل شاشة جداري', 'appliance', INT, ['screen', 'screen mount', 'monitor', 'tech', 'possibility lab'], 'wall', 0.7, [1.2, 0.05], { rooms: ['possibility-lab'], maxCount: 10 }),
  // ---- accessibility fixtures and architecture (procedural, src/render/engine-archetypes.ts)
  proc('grab-bar', 'Grab bar', 'مقبض دعم', 'accessibility', INT, ['grab bar', 'grab rail', 'support rail', 'handrail', 'accessible bathroom'], 'wall', 0.05, [0.8, 0.08], { rooms: ['bathroom', 'corridor', 'exam'], maxCount: 12, accessible: true }),
  proc('wall-basin', 'Wall-hung accessible basin', 'حوض معلّق', 'accessibility', INT, ['basin', 'sink', 'accessible sink', 'wall hung', 'knee space', 'wheelchair'], 'wall', 0.85, [0.6, 0.5], { rooms: ['bathroom', 'exam'], maxCount: 6, accessible: true }),
  proc('lowered-worktop', 'Lowered kitchen worktop', 'سطح عمل منخفض', 'accessibility', INT, ['kitchen', 'accessible', 'lowered', 'worktop', 'counter', 'knee space', 'wheelchair'], 'wall', 0.8, [1.2, 0.62], { rooms: ['kitchen'], maxCount: 4, accessible: true }),
  proc('pwall', 'Wall', 'جدار', 'surface', INT, ['wall'], 'surface', 2.7, [1, 0.2], { maxCount: 80 }),
  proc('opening-marker', 'Opening marker', 'علامة فتحة', 'surface', INT, ['window', 'door'], 'surface', 0.1, [0.3, 0.3], { maxCount: 120 }),
  proc('slab', 'Floor and ceiling', 'أرضية وسقف', 'surface', INT, ['floor', 'ceiling'], 'surface', 2.7, [4, 4], { maxCount: 40 }),
  proc('bathroom-fixtures', 'Accessible bathroom fixtures', 'تجهيزات حمام', 'furniture', INT, ['toilet', 'washbasin', 'sink', 'shower', 'bathroom', 'grab rail', 'accessible bathroom'], 'wall', 1.0, [2.4, 0.8], { rooms: ['bathroom'], maxCount: 6, accessible: true }),
];

/** Marker entities (one per window and doorway) so an edit can point at an opening. They draw nothing. */
export const MARKER_ASSET_ID = 'opening-marker';

/**
 * What an asset looks like, in plain words. Shown to the model in edit mode so a request such as
 * "remove the black sofas" can be matched to entities. Only assets with a fixed, known look are listed.
 */
export const LOOKS: Readonly<Record<string, string>> = {
  sofa: 'black tufted leather',
  armchair: 'white upholstery with dark carved wood',
  'dining-chair': 'brown tufted leather',
  'dining-table': 'wood with a checked cloth',
  'coffee-table': 'wood and metal',
  'side-table': 'dark wood',
  bookshelf: 'worn brown wood',
  cabinet: 'painted wood',
  drawers: 'wood',
  television: 'black screen',
  wheelchair: 'dark frame, green seat',
  'potted-plant': 'green leaves in a pot',
  'ceiling-lamp': 'white glass globe',
  'kitchen-base': 'white cabinet, dark worktop',
  'kitchen-drawers': 'white drawers, dark worktop',
  'kitchen-sink': 'white cabinet, steel sink',
  'kitchen-upper': 'white wall cabinet',
  toilet: 'white ceramic',
  'roll-in-shower': 'grey tiles, glass screen, teak seat',
  'bed-double': 'grey duvet, white pillows',
  'bed-single': 'grey duvet, white pillow',
  wardrobe: 'cream wardrobe',
};
export const lookOf = (archetype: string | null | undefined): string => (archetype ? (ASSET_BY_ARCHETYPE.get(archetype) ? (LOOKS[ASSET_BY_ARCHETYPE.get(archetype)!.id] ?? '') : '') : '');

export const ASSET_BY_ID: ReadonlyMap<string, SceneAsset> = new Map(SCENE_ASSETS.map((a) => [a.id, a]));
export const ASSET_BY_ARCHETYPE: ReadonlyMap<string, SceneAsset> = new Map(SCENE_ASSETS.map((a) => [a.archetype, a]));
export const SCENE_ARCHETYPES: readonly string[] = SCENE_ASSETS.map((a) => a.archetype);
export const ASSET_IDS: readonly string[] = SCENE_ASSETS.map((a) => a.id);

export const isSceneArchetype = (name: string): boolean => ASSET_BY_ARCHETYPE.has(name);

/**
 * Things people ask for that the current assets cannot show. A plan that asks
 * for one of these is told so (warning), never given a stand-in that pretends.
 */
export const UNSUPPORTED_TOPICS: readonly { readonly words: readonly string[]; readonly message: string }[] = [
  { words: ['hospital bed', 'iv stand', 'stethoscope', 'x-ray', 'mri', 'defibrillator', 'medical equipment', 'incubator'], message: 'No hospital-specific equipment models (hospital beds, monitors, scanners) exist in the asset catalog; plain examination couches and furniture are used.' },
  { words: ['pyramid', 'sphinx', 'pharaoh', 'hieroglyph', 'obelisk', 'sarcophagus', 'egyptian', 'ancient egypt', 'temple column', 'papyrus'], message: 'The catalog has no ancient Egyptian architecture or artefacts (pyramids, columns, statues). The scene cannot show this environment yet.' },
  { words: ['skyscraper', 'high-rise', 'tower block'], message: 'Skyscrapers are not in the catalog; apartment buildings (about 5 storeys) are the tallest building.' },
  { words: ['swimming pool', 'pool'], message: 'Swimming pools are not in the asset catalog.' },
  { words: ['playground', 'swing', 'slide'], message: 'Playground equipment is not in the asset catalog; benches, lawns and planting are used for public gardens.' },
  { words: ['people', 'crowd', 'pedestrian', 'children playing', 'animals', 'dog', 'cat', 'bird'], message: 'People and animals are not in the asset catalog; the scene is shown without them.' },
  { words: ['fountain', 'statue', 'pond', 'lake', 'river'], message: 'Fountains, statues and water features are not in the scene catalog (use the landscape World Generator for water).' },
];

export interface VocabularyEntry {
  readonly id: string;
  readonly label: string;
  readonly category: AssetCategory;
  readonly environments: readonly Environment[];
  readonly tags: readonly string[];
  readonly rooms?: readonly RoomType[];
}

/** Compact catalog shown to the model: it chooses from these ids only. */
export function vocabulary(): VocabularyEntry[] {
  return SCENE_ASSETS.filter((a) => a.category !== 'surface').map((a) => ({
    id: a.id,
    label: a.label,
    category: a.category,
    environments: a.environments,
    tags: a.tags.slice(0, 6),
    ...(a.rooms ? { rooms: a.rooms } : {}),
  }));
}

/**
 * Lightweight lexical retrieval over the catalog: ranks every asset by how many of the prompt's
 * words it matches (id, label, tags), restricted to the right environment for the scene kind. This
 * is Context Engineering, not RAG with embeddings — proportionate to 83 catalog entries and a
 * zero-budget, no-extra-service constraint. It narrows an indiscriminate "send the whole catalog"
 * prompt down to what the request actually needs, and always keeps a sane minimum per category so
 * common room programs (a bed, a toilet, a light) are never filtered away by a prompt that never
 * mentions them by name.
 */
export function retrieveCatalog(prompt: string, env: Environment, limit = 45): VocabularyEntry[] {
  const words = prompt
    .toLowerCase()
    .replace(/[^\p{L}\p{N} ]+/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2);
  const pool = vocabulary().filter((a) => a.environments.includes(env));
  if (words.length === 0 || pool.length <= limit) return pool;
  const scored = pool.map((a) => {
    const hay = `${a.id} ${a.label.toLowerCase()} ${a.tags.join(' ').toLowerCase()}`;
    let s = 0;
    for (const w of words) if (hay.includes(w)) s++;
    return { a, s };
  });
  // Always-included baseline: one of every room-program essential (beds, bathroom fixtures, kitchen
  // units, lights) regardless of score, so a prompt that never says "bed" still gets bedrooms right.
  const ALWAYS = new Set(['bed-double', 'bed-single', 'toilet', 'wall-basin', 'roll-in-shower', 'kitchen-base', 'kitchen-sink', 'refrigerator', 'stove', 'ceiling-lamp', 'bathroom-fixtures']);
  const always = scored.filter((x) => ALWAYS.has(x.a.id)).map((x) => x.a);
  const ranked = scored
    .filter((x) => x.s > 0 && !ALWAYS.has(x.a.id))
    .sort((a, b) => b.s - a.s)
    .map((x) => x.a);
  const rest = Math.max(0, limit - always.length);
  const chosen = [...always, ...ranked.slice(0, rest)];
  // Still short of the limit (a generic prompt matched few assets by keyword): fill with the
  // highest-category-coverage remainder so the model always has enough to build a plausible room.
  if (chosen.length < limit) {
    const have = new Set(chosen.map((a) => a.id));
    for (const a of pool) {
      if (chosen.length >= limit) break;
      if (!have.has(a.id)) chosen.push(a);
    }
  }
  return chosen;
}

export function unsupportedWarnings(prompt: string): string[] {
  const text = prompt.toLowerCase();
  const out: string[] = [];
  for (const topic of UNSUPPORTED_TOPICS) if (topic.words.some((w) => text.includes(w))) out.push(topic.message);
  return out;
}
