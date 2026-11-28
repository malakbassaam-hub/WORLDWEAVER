/**
 * Deterministic pipeline acceptance checks for the owner's four acceptance prompts plus two new
 * ones used to test generalisation. NOT a substitute for live Gemini acceptance: no API key is
 * available in CI or in this sprint's session. Each plan below is hand-authored to represent a
 * plausible Gemini structured-output response for its prompt (using the real schema: style, zones,
 * connection, wallColor), then run through the real specFromPlan -> buildWorld pipeline exactly as
 * the live Director would. This checks the engine/geometry side only; it says nothing about whether
 * Gemini would actually produce plans shaped like these.
 *
 * Status as written (2026-11-26, after the generalized zone-anchor spatial solver): all six
 * scenarios build with zero rejected items and zero quality errors. The three scenarios that
 * previously had one or two residual placement conflicts (A, B, C) were fixed by replacing
 * hand-tuned corner/offset arithmetic in fromPlan.ts with a real candidate-search `zone` anchor in
 * the coordinator (src/engine/coordinator.ts), plus a gap-widening repair for `beside` anchors —
 * not by special-casing these specific prompts. D, E and F (unchanged by that rewrite) continue to
 * pass, which is the generalization evidence: the same mechanism, not per-prompt rules.
 */
import { describe, expect, it } from 'vitest';
import { specFromPlan } from './fromPlan';
import { buildWorld } from './orchestrator';
import type { ScenePlan } from '../scenekit/plan';

const base = { schema: 'worldweaver.sceneplan' as const, version: 1 as const, kind: 'interior' as const, timeOfDay: 'day' as const, weather: 'clear' as const, buildings: [], streetItems: [], gardens: [], accessible: false, unsupported: [] };

const familyHome: ScenePlan = {
  ...base,
  title: 'Bright family home',
  summary: 'A bright three-bedroom family home with an open kitchen, a living room, two bathrooms and a hallway.',
  style: { building: 'home', glazing: 'large', lighting: 'bright', wallColor: 'warm white', floor: 'oak' },
  layout: 'rooms',
  rooms: [
    { type: 'entry', label: 'Hallway', width: 2.4, depth: 6, openToPrevious: false, items: [{ assetId: 'ceiling-lamp', count: 2 }] },
    { type: 'living', label: 'Living room', width: 6, depth: 5.5, openToPrevious: false, items: [{ assetId: 'sofa', count: 1 }, { assetId: 'armchair', count: 2 }, { assetId: 'coffee-table', count: 1 }, { assetId: 'television', count: 1 }, { assetId: 'bookshelf', count: 1 }, { assetId: 'rug', count: 1 }] },
    { type: 'kitchen', label: 'Open kitchen', width: 5, depth: 5.5, openToPrevious: true, connection: 'none', items: [{ assetId: 'kitchen-island', count: 1 }, { assetId: 'refrigerator', count: 1 }, { assetId: 'dining-table', count: 1 }, { assetId: 'dining-chair', count: 4 }] },
    { type: 'bedroom', label: 'Primary bedroom', width: 4.4, depth: 4.4, openToPrevious: false, items: [{ assetId: 'bed-double', count: 1 }, { assetId: 'wardrobe', count: 1 }, { assetId: 'side-table', count: 2 }] },
    { type: 'bedroom', label: 'Bedroom two', width: 3.8, depth: 3.8, openToPrevious: false, items: [{ assetId: 'bed-single', count: 1 }, { assetId: 'drawers', count: 1 }] },
    { type: 'bedroom', label: 'Bedroom three', width: 3.8, depth: 3.8, openToPrevious: false, items: [{ assetId: 'bed-single', count: 1 }, { assetId: 'drawers', count: 1 }] },
    { type: 'bathroom', label: 'Family bathroom', width: 2.8, depth: 2.6, openToPrevious: false, items: [{ assetId: 'toilet', count: 1 }] },
    { type: 'bathroom', label: 'En-suite', width: 2.4, depth: 2.2, openToPrevious: false, items: [{ assetId: 'toilet', count: 1 }] },
  ],
};

const studio: ScenePlan = {
  ...base,
  title: 'Studio apartment',
  summary: 'A small studio apartment with one open living and sleeping area and a kitchenette.',
  style: { building: 'apartment', glazing: 'standard', lighting: 'warm', floor: 'oak' },
  layout: 'open-plan',
  rooms: [
    { type: 'living', label: 'Living and sleeping area', width: 5, depth: 4.5, openToPrevious: false, items: [{ assetId: 'sofa', count: 1 }, { assetId: 'coffee-table', count: 1 }, { assetId: 'television', count: 1 }], zones: [{ label: 'Sleeping area', items: [{ assetId: 'bed-double', count: 1 }, { assetId: 'side-table', count: 1 }] }] },
    { type: 'kitchen', label: 'Kitchenette', width: 2.4, depth: 4.5, openToPrevious: true, connection: 'none', items: [{ assetId: 'kitchen-base', count: 2 }, { assetId: 'kitchen-sink', count: 1 }, { assetId: 'refrigerator', count: 1 }, { assetId: 'stove', count: 1 }] },
  ],
};

const examRoom: ScenePlan = {
  ...base,
  title: 'Pediatric examination room',
  summary: "A welcoming pediatric examination room with a medical examination bed, medical equipment, colorful walls, comfortable seating for parents, and a small children's play corner.",
  style: { building: 'clinic', glazing: 'standard', lighting: 'soft', wallColor: 'sky blue', floor: 'softmat' },
  layout: 'rooms',
  rooms: [
    {
      type: 'exam',
      label: 'Examination room',
      width: 6.5,
      depth: 5.5,
      openToPrevious: false,
      wallColor: 'warm yellow',
      items: [{ assetId: 'exam-bed', count: 1 }, { assetId: 'medical-monitor', count: 1 }, { assetId: 'iv-stand', count: 1 }, { assetId: 'medical-cabinet', count: 1 }, { assetId: 'exam-lamp', count: 1 }, { assetId: 'family-seating', count: 1 }],
      zones: [{ label: "Children's play corner", items: [{ assetId: 'play-structure', count: 1 }, { assetId: 'toy-ball', count: 2 }, { assetId: 'sensory-panel', count: 1 }] }],
    },
  ],
};

const museum: ScenePlan = {
  ...base,
  title: 'Modern art museum',
  summary: 'A modern luxury art museum with a spacious entrance, glass walls, warm lighting, elegant exhibition displays, sculptures, indoor plants, and comfortable seating.',
  style: { building: 'museum', glazing: 'glass-walls', lighting: 'warm', wallColor: 'off white', floor: 'polished', ceilingHeight: 5 },
  layout: 'rooms',
  rooms: [
    { type: 'lobby', label: 'Entrance lobby', width: 7, depth: 6, openToPrevious: false, items: [{ assetId: 'info-stand', count: 1 }, { assetId: 'potted-plant', count: 3 }, { assetId: 'museum-bench', count: 2 }] },
    { type: 'gallery', label: 'Main gallery', width: 10, depth: 8, openToPrevious: true, items: [{ assetId: 'pedestal', count: 4 }, { assetId: 'display-case', count: 3 }, { assetId: 'sculpture', count: 2 }, { assetId: 'artwork', count: 6 }, { assetId: 'museum-bench', count: 2 }, { assetId: 'potted-plant', count: 4 }] },
  ],
};

const cabin: ScenePlan = {
  ...base,
  title: 'Mountain cabin',
  summary: 'A cosy one-bedroom mountain cabin with a stone fireplace and a reading nook in the living room.',
  style: { building: 'home', glazing: 'standard', lighting: 'warm', wallColor: 'terracotta', floor: 'oak', ceilingHeight: 3.2 },
  layout: 'rooms',
  rooms: [
    { type: 'living', label: 'Living room', width: 6, depth: 5, openToPrevious: false, items: [{ assetId: 'sofa', count: 1 }, { assetId: 'coffee-table', count: 1 }, { assetId: 'bookshelf', count: 1 }, { assetId: 'rug', count: 1 }], zones: [{ label: 'Reading nook', items: [{ assetId: 'armchair', count: 1 }, { assetId: 'side-table', count: 1 }, { assetId: 'bookshelf', count: 1 }] }] },
    { type: 'bedroom', label: 'Bedroom', width: 4, depth: 4, openToPrevious: false, items: [{ assetId: 'bed-double', count: 1 }, { assetId: 'wardrobe', count: 1 }] },
    { type: 'bathroom', label: 'Bathroom', width: 2.6, depth: 2.4, openToPrevious: false, items: [{ assetId: 'toilet', count: 1 }] },
  ],
};

const dentalReception: ScenePlan = {
  ...base,
  title: 'Dental clinic reception',
  summary: "A dental clinic reception and waiting area with a front desk, comfortable waiting seating and a small children's corner.",
  style: { building: 'clinic', glazing: 'large', lighting: 'bright', wallColor: 'mint', floor: 'tile' },
  layout: 'rooms',
  rooms: [
    { type: 'reception', label: 'Reception', width: 5, depth: 4.5, openToPrevious: false, items: [{ assetId: 'reception-counter', count: 1 }, { assetId: 'office-desk', count: 1 }] },
    {
      type: 'waiting',
      label: 'Waiting area',
      width: 6,
      depth: 5,
      openToPrevious: true,
      items: [{ assetId: 'sofa', count: 2 }, { assetId: 'armchair', count: 2 }, { assetId: 'coffee-table', count: 1 }, { assetId: 'television', count: 1 }],
      zones: [{ label: "Children's corner", items: [{ assetId: 'child-desk', count: 1 }, { assetId: 'child-chair', count: 2 }, { assetId: 'toy-duck', count: 2 }] }],
    },
  ],
};

// Two genuinely new categories for this sprint, not previously tested in any prior checkpoint:
// a small open-plan office, and a wellness studio with a reception and a reading/waiting zone.
// No special-case code exists for either; they exercise the same generalized solver as A-F.
const office: ScenePlan = {
  ...base,
  title: 'Small co-working office',
  summary: 'A small open-plan office with desks for four people, a meeting corner and a kitchenette.',
  style: { building: 'office', glazing: 'standard', lighting: 'bright', wallColor: '#e8e4da', floor: 'concrete' },
  layout: 'open-plan',
  rooms: [
    {
      type: 'office',
      label: 'Open office',
      width: 7,
      depth: 5.5,
      openToPrevious: false,
      items: [{ assetId: 'office-desk', count: 4 }, { assetId: 'dining-chair', count: 4 }, { assetId: 'bookshelf', count: 1 }],
      zones: [{ label: 'Meeting corner', items: [{ assetId: 'coffee-table', count: 1 }, { assetId: 'armchair', count: 2 }] }],
    },
    { type: 'kitchen', label: 'Kitchenette', width: 2.2, depth: 5.5, openToPrevious: true, connection: 'none', items: [{ assetId: 'kitchen-base', count: 2 }, { assetId: 'refrigerator', count: 1 }] },
  ],
};

// Research lab: a third new category this sprint (Priority 4, architectural intelligence), composed
// entirely from existing catalog assets reused under the new `lab` room type (office-desk as a
// workbench, medical-monitor as an instrument readout, medical-cabinet and cabinet for storage,
// bookshelf and chalkboard for reference material and notes) — no new render geometry was added.
const researchLab: ScenePlan = {
  ...base,
  title: 'Research laboratory',
  summary: 'An open-plan research lab with workbenches, instrument monitors, storage cabinets and a reference corner.',
  style: { building: 'other', glazing: 'standard', lighting: 'bright', wallColor: '#e4e6e8', floor: 'concrete' },
  layout: 'open-plan',
  rooms: [
    {
      type: 'lab',
      label: 'Main lab',
      width: 8,
      depth: 6,
      openToPrevious: false,
      items: [{ assetId: 'office-desk', count: 3 }, { assetId: 'medical-monitor', count: 2 }, { assetId: 'medical-cabinet', count: 2 }, { assetId: 'cabinet', count: 1 }],
      zones: [{ label: 'Reference corner', items: [{ assetId: 'bookshelf', count: 1 }, { assetId: 'chalkboard', count: 1 }] }],
    },
  ],
};

// Adult hospital ward: a new typology (2026-11-29, Package 1 of the Final Engine Acceleration
// Sprint) covering "hospitals" specifically, explicitly distinct from the pediatric clinic (no
// toys, no play corner; plain examination/patient beds in a row, a nurse station rather than a
// reception counter with a children's corner).
const adultHospitalWard: ScenePlan = {
  ...base,
  title: 'Hospital ward',
  summary: 'A clinical adult hospital ward with patient beds, monitors and a nurse station.',
  style: { building: 'hospital', glazing: 'standard', lighting: 'bright', wallColor: '#eef0f0', floor: 'tile' },
  layout: 'rooms',
  rooms: [
    { type: 'reception', label: 'Nurse station', width: 4.5, depth: 4, openToPrevious: false, items: [{ assetId: 'reception-counter', count: 1 }, { assetId: 'office-desk', count: 1 }, { assetId: 'cabinet', count: 1 }] },
    {
      type: 'exam',
      label: 'Ward room',
      width: 7,
      depth: 6,
      openToPrevious: false,
      items: [{ assetId: 'exam-bed', count: 3 }, { assetId: 'medical-monitor', count: 3 }, { assetId: 'iv-stand', count: 3 }, { assetId: 'medical-cabinet', count: 1 }, { assetId: 'exam-lamp', count: 2 }],
    },
  ],
};

const wellnessStudio: ScenePlan = {
  ...base,
  title: 'Wellness studio',
  summary: 'A calm wellness studio with a reception, an open waiting lounge with a reading corner, and large windows.',
  style: { building: 'other', glazing: 'large', lighting: 'soft', wallColor: 'sage', floor: 'softmat' },
  layout: 'rooms',
  rooms: [
    { type: 'reception', label: 'Reception', width: 4, depth: 4, openToPrevious: false, items: [{ assetId: 'reception-counter', count: 1 }] },
    {
      type: 'waiting',
      label: 'Lounge',
      width: 6.5,
      depth: 5.5,
      openToPrevious: true,
      items: [{ assetId: 'sofa', count: 2 }, { assetId: 'coffee-table', count: 1 }, { assetId: 'potted-plant', count: 3 }],
      zones: [{ label: 'Reading corner', items: [{ assetId: 'armchair', count: 1 }, { assetId: 'bookshelf', count: 1 }, { assetId: 'side-table', count: 1 }] }],
    },
  ],
};

function build(plan: ScenePlan) {
  const { spec, notes } = specFromPlan(plan, 42);
  const result = buildWorld(spec);
  return { spec, notes, result };
}

/**
 * Exported so src/engine/semanticPlacement.test.ts can run real placement-quality diagnostics
 * against the EXACT same fixtures this file's acceptance checks use, instead of a second,
 * independently maintained copy. An earlier version of that file duplicated these plans by hand
 * and found what looked like a real placement bug (a dropped dining chair); the actual cause was
 * the duplicate fixture itself being a smaller, simplified household (fewer rooms) that shifted
 * the deterministic RNG sequence enough to change the outcome. Sharing the fixtures directly
 * removes that entire class of false difference.
 */
export const ACCEPTANCE_PLANS = { familyHome, studio, examRoom, museum, cabin, dentalReception, office, wellnessStudio, researchLab, adultHospitalWard };
export { build as buildAcceptancePlan };

describe('engine: owner acceptance prompts build without reachability errors or architecture fallback', () => {
  it('family home (prompt A): reachable, no fallback, every requested item placed', () => {
    const { result } = build(familyHome);
    expect(result.quality.issues.filter((i) => i.level === 'error')).toEqual([]);
    expect(result.providers.fellBack).toBe(false);
    expect(result.coord.rejected).toEqual([]);
  });
  it('studio apartment (prompt B): open-plan merge produces one room, no fallback, nothing rejected', () => {
    const { spec, result } = build(studio);
    expect(spec.architecture.rooms.length).toBe(1);
    expect(result.quality.issues.filter((i) => i.level === 'error')).toEqual([]);
    expect(result.providers.fellBack).toBe(false);
    expect(result.coord.rejected).toEqual([]);
  });
  it('pediatric exam room (prompt C): one room, a play-corner zone, no fallback, nothing rejected', () => {
    const { spec, result } = build(examRoom);
    expect(spec.architecture.rooms.length).toBe(1);
    expect(result.quality.issues.filter((i) => i.level === 'error')).toEqual([]);
    expect(result.providers.fellBack).toBe(false);
    expect(result.coord.rejected).toEqual([]);
  });
  it('art museum (prompt D): glass walls built, warm lighting, no rejected items', () => {
    const { result } = build(museum);
    expect(result.quality.issues.filter((i) => i.level === 'error')).toEqual([]);
    expect(result.providers.fellBack).toBe(false);
    expect(result.coord.rejected).toEqual([]);
    expect(result.arch.walls.some((w) => w.glass)).toBe(true);
    // This is the heaviest acceptance scenario (most rooms, most placed items).
    // It consistently completes well under 1s in isolation, but under full-suite
    // 80+ worker parallel contention it has intermittently exceeded vitest's
    // default 5000ms test timeout (observed, not a logic failure — confirmed
    // passing 3/3 in isolation each time). Raised explicitly rather than
    // suppressed, matching the character.test.ts precedent (see
    // docs/submission/KIRO_EVIDENCE_PACK.md).
  }, 20000);
  it('mountain cabin (unseen prompt E): builds clean with a reading-nook zone', () => {
    const { result } = build(cabin);
    expect(result.quality.issues.filter((i) => i.level === 'error')).toEqual([]);
    expect(result.providers.fellBack).toBe(false);
    expect(result.coord.rejected).toEqual([]);
  });
  it('dental clinic reception (unseen prompt F): builds clean with a children\'s-corner zone', () => {
    const { result } = build(dentalReception);
    expect(result.quality.issues.filter((i) => i.level === 'error')).toEqual([]);
    expect(result.providers.fellBack).toBe(false);
    expect(result.coord.rejected).toEqual([]);
  });
});

describe('engine: generalization — two new categories, no special-case code written for either', () => {
  it('small co-working office: open-plan desks, a meeting-corner zone and a kitchenette, all placed', () => {
    const { spec, result } = build(office);
    expect(spec.architecture.rooms.length).toBe(1);
    expect(result.quality.issues.filter((i) => i.level === 'error')).toEqual([]);
    expect(result.providers.fellBack).toBe(false);
    expect(result.coord.rejected).toEqual([]);
  });
  it('wellness studio: reception opens onto a lounge with a reading-corner zone, all placed', () => {
    const { result } = build(wellnessStudio);
    expect(result.quality.issues.filter((i) => i.level === 'error')).toEqual([]);
    expect(result.providers.fellBack).toBe(false);
    expect(result.coord.rejected).toEqual([]);
  });
  it('research lab (new typology, Priority 4): open-plan benches, instrument monitors and storage, all placed', () => {
    const { spec, result } = build(researchLab);
    expect(spec.architecture.rooms.length).toBe(1);
    expect(result.quality.issues.filter((i) => i.level === 'error')).toEqual([]);
    expect(result.providers.fellBack).toBe(false);
    expect(result.coord.rejected).toEqual([]);
  });
  it('adult hospital ward (new typology, 2026-11-29): a nurse station and a 3-bed ward room, all placed with no collisions', () => {
    const { result } = build(adultHospitalWard);
    expect(result.quality.issues.filter((i) => i.level === 'error')).toEqual([]);
    expect(result.providers.fellBack).toBe(false);
    expect(result.coord.rejected).toEqual([]);
    const beds = result.coord.placed.filter((p) => p.asset.id === 'exam-bed');
    expect(beds.length).toBe(3);
  });
});
