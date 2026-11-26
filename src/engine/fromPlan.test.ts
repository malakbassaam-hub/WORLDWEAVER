import { describe, expect, it } from 'vitest';
import { planFromKeywords, type ScenePlan } from '../scenekit/plan';
import { specFromPlan } from './fromPlan';
import { planLayout } from './planLayout';

const studio: ScenePlan = {
  schema: 'worldweaver.sceneplan',
  version: 1,
  title: 'Two-room studio',
  summary: 'A bright studio flat with an open kitchen and a sleeping area.',
  kind: 'interior',
  timeOfDay: 'day',
  weather: 'clear',
  buildings: [],
  streetItems: [],
  gardens: [],
  rooms: [
    { type: 'living', label: 'Studio', width: 6.5, depth: 5, openToPrevious: false, items: [{ assetId: 'sofa-long', count: 1 }, { assetId: 'table-round', count: 1 }, { assetId: 'chair-simple', count: 3 }, { assetId: 'bookshelf', count: 1 }] },
    { type: 'kitchen', label: 'Kitchenette', width: 3.4, depth: 5, openToPrevious: true, items: [] },
  ],
  accessible: false,
  unsupported: [],
};

const PROMPTS = [
  ['an accessible home for a wheelchair user with an open kitchen', 'home'],
  ['a welcoming pediatric clinic with reception, waiting, examination rooms and a play area', 'clinic'],
] as const;

describe('engine: plans become different floor plans', () => {
  it('a home and a clinic from keyword plans have different room counts and layouts, and build without errors', () => {
    const out = PROMPTS.map(([p]) => {
      const plan = planFromKeywords(p);
      const r = planLayout(plan, 7);
      return { plan, r };
    });
    const [home, clinic] = out;
    const sig = (o: (typeof out)[number]) => o.r.result.arch.walls.map((w) => `${w.cx},${w.cz},${w.length}`).join('|');
    expect(sig(home!)).not.toBe(sig(clinic!));
    for (const o of out) {
      expect(o.r.result.providers.fellBack).toBe(false);
      expect(o.r.result.quality.issues.filter((i) => i.level === 'error').map((i) => i.message)).toEqual([]);
    }
  });
  it('a two-room studio is a single row with an open archway between the rooms', () => {
    const { spec } = specFromPlan(studio, 3);
    expect(spec.architecture.rooms.length).toBe(2);
    expect(spec.architecture.openings.filter((o) => o.kind === 'archway').length).toBe(1);
    const r = planLayout(studio, 3);
    expect(r.result.coord.rejected.map((x) => `${x.requestId}: ${x.reason}`)).toEqual([]);
    expect(r.result.quality.issues.filter((i) => i.level === 'error').map((i) => i.message).join(' | ')).toBe('');
  });
  it('reports what it added to meet a room minimum instead of hiding it', () => {
    const { notes } = specFromPlan(studio, 3);
    expect(notes.some((n) => /kitchen run/.test(n))).toBe(true);
  });
  it('is deterministic for the same plan and seed', () => {
    const a = planLayout(studio, 11).layout.items.map((i) => `${i.assetId}${i.x}${i.z}${i.yaw}`).join();
    const b = planLayout(studio, 11).layout.items.map((i) => `${i.assetId}${i.x}${i.z}${i.yaw}`).join();
    expect(a).toBe(b);
  });
});

const openPlanStudio: ScenePlan = {
  ...studio,
  rooms: [
    { type: 'living', label: 'Living area', width: 4, depth: 5, openToPrevious: false, items: [{ assetId: 'sofa', count: 1 }] },
    { type: 'kitchen', label: 'Kitchenette', width: 3, depth: 5, openToPrevious: true, connection: 'none', items: [{ assetId: 'stove', count: 1 }, { assetId: 'refrigerator', count: 1 }] },
  ],
};

const glassMuseum: ScenePlan = {
  ...studio,
  style: { building: 'museum', glazing: 'glass-walls', lighting: 'warm', wallColor: '#f5f3ee', ceilingHeight: 4.2 },
  rooms: [{ type: 'gallery', label: 'Main gallery', width: 8, depth: 6, openToPrevious: false, wallColor: '#e4d6bd', items: [{ assetId: 'pedestal', count: 2 }, { assetId: 'sculpture', count: 1 }] }],
};

const zonedExamRoom: ScenePlan = {
  ...studio,
  rooms: [
    {
      type: 'exam',
      label: 'Examination room',
      width: 6,
      depth: 5,
      openToPrevious: false,
      items: [{ assetId: 'exam-bed', count: 1 }],
      zones: [{ label: 'Play corner', items: [{ assetId: 'play-structure', count: 1 }, { assetId: 'toy-ball', count: 2 }] }],
    },
  ],
};

describe('engine: open-plan, zones, style', () => {
  it('connection "none" merges two plan rooms into one RoomSpec with no wall between them', () => {
    const { spec } = specFromPlan(openPlanStudio, 5);
    // One merged architectural room, not two.
    expect(spec.architecture.rooms.length).toBe(1);
    const r = planLayout(openPlanStudio, 5);
    expect(r.result.providers.fellBack).toBe(false);
    // No door or archway was requested between the merged rooms (connection: none means no wall at all).
    expect(spec.architecture.openings.filter((o) => o.kind === 'archway' || (o.kind === 'door' && o.x !== spec.architecture.openings[0]!.x)).length).toBe(0);
    // Items from both plan rooms (the living area's sofa and the kitchenette's stove/fridge) are all placed.
    expect(r.result.coord.rejected).toEqual([]);
    const placedConcepts = r.result.coord.placed.map((p) => p.asset.id);
    expect(placedConcepts).toContain('stove');
    expect(placedConcepts).toContain('refrigerator');
    expect(placedConcepts).toContain('sofa');
  });

  it('glazing "glass-walls" and a per-room wall colour reach the built architecture', () => {
    const r = planLayout(glassMuseum, 9);
    expect(r.result.providers.fellBack).toBe(false);
    expect(r.result.quality.issues.filter((i) => i.level === 'error')).toEqual([]);
    const exteriorWalls = r.result.arch.walls.filter((w) => w.exterior !== 'none');
    expect(exteriorWalls.some((w) => w.glass)).toBe(true);
    expect(exteriorWalls.every((w) => w.roomColor === '#e4d6bd')).toBe(true);
    expect(r.result.layout.items.some((i) => i.assetId === 'pwall' && i.tags?.includes('gl:1'))).toBe(true);
  });

  it('ceiling height from style reaches the wall height', () => {
    const { spec } = specFromPlan(glassMuseum, 9);
    expect(spec.architecture.wallHeight).toBe(4.2);
  });

  it('a zone inside one room clusters its items away from the room-level furniture', () => {
    const { spec } = specFromPlan(zonedExamRoom, 13);
    const zoneFurniture = spec.furniture.filter((f) => f.id.includes('-z0-'));
    expect(zoneFurniture.length).toBeGreaterThan(0);
    expect(zoneFurniture.some((f) => f.concept === 'play-structure')).toBe(true);
    const r = planLayout(zonedExamRoom, 13);
    expect(r.result.coord.rejected).toEqual([]);
    // Still one room: a zone is not a second architectural room.
    expect(spec.architecture.rooms.length).toBe(1);
  });
});
