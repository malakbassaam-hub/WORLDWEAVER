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
