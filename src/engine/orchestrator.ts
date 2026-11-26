/**
 * World Orchestrator: WorldSpec -> SceneLayout, by running the specialists in dependency order.
 *
 *   architecture (primary, fallback on failure)
 *        |-- environment (needs wall openings)        } independent of each other
 *        `-- spatial coordination (needs rooms+doors) }
 *   quality validation (needs everything)
 *
 * No model call happens here: a Gemini plan is turned into a WorldSpec before this point
 * (src/engine/fromPlan.ts) and developer-authored HUMANOVA worlds are specs already.
 * The layout it returns is the existing SceneLayout, so entities, undo, save/restore, the inspector
 * and Director edits work on engine worlds exactly as on every other scene.
 */
import { round2, type Placed, type SceneLayout } from '../scenekit/layoutCommon';
import { boxProvider, pascalProvider } from './architecture';
import { coordinate } from './coordinator';
import { environmentItems } from './environment';
import { noCharacterProvider } from './characters';
import { catalogResolver } from './resolver';
import type { ArchitectureResult, AssetResolver, CoordinatorResult, WorldSpec } from './spec';
import { validateWorld, type WorldQuality } from './validator';

export interface EngineResult {
  readonly spec: WorldSpec;
  readonly layout: SceneLayout;
  readonly arch: ArchitectureResult;
  readonly coord: CoordinatorResult;
  readonly quality: WorldQuality;
  readonly providers: { readonly architecture: string; readonly fellBack: boolean; readonly reason: string | null };
  readonly millis: number;
}

export interface EngineOptions {
  readonly resolver?: AssetResolver;
  /** Force the fallback architecture provider (tests, comparisons). */
  readonly forceFallback?: boolean;
}

const hex = (c: string) => (/^#[0-9a-f]{6}$/i.test(c) ? c.toLowerCase() : '#f1ede4');

export function buildWorld(spec: WorldSpec, options: EngineOptions = {}): EngineResult {
  const t0 = Date.now();
  const resolver = options.resolver ?? catalogResolver;
  let arch: ArchitectureResult;
  let fellBack = false;
  let reason: string | null = null;
  try {
    if (options.forceFallback) throw new Error('fallback forced');
    arch = pascalProvider.build(spec.architecture);
  } catch (e) {
    fellBack = true;
    reason = e instanceof Error ? e.message : String(e);
    arch = boxProvider.build(spec.architecture);
  }

  const coord = coordinate(spec.furniture, spec.runs, { arch, resolver, wallHeight: spec.architecture.wallHeight });
  const env = environmentItems(spec.environment, arch, spec.seed);
  const quality = validateWorld(spec, arch, coord, spec.furniture);

  const H = spec.architecture.wallHeight;
  const items: Placed[] = [];
  // Point lights are costly in forward rendering: how many rooms get one depends on the lighting
  // mood. "dramatic" lights only the single largest room, leaving the rest to IBL and contrast;
  // "bright" lights every room so nothing reads as dim; the rest keep the original two-room cap.
  const mood = spec.environment.lighting ?? 'warm';
  const roomsByArea = [...arch.rooms].sort((a, b) => (b.spec.x1 - b.spec.x0) * (b.spec.z1 - b.spec.z0) - (a.spec.x1 - a.spec.x0) * (a.spec.z1 - a.spec.z0));
  const litCount = mood === 'bright' ? arch.rooms.length : mood === 'dramatic' ? 1 : 2;
  const lit = new Set(roomsByArea.slice(0, litCount).map((r) => r.spec.id));
  for (const r of arch.rooms) {
    const s = r.spec;
    items.push({
      assetId: 'slab',
      x: round2((s.x0 + s.x1) / 2),
      z: round2((s.z0 + s.z1) / 2),
      y: 0,
      yaw: 0,
      scale: 1,
      name: s.label,
      group: `room:${s.label}`,
      dims: [round2(s.x1 - s.x0), round2(s.z1 - s.z0)],
      tags: [`fl:${s.floor}`, `ph:${H}`, `rm:${s.type}`, `lm:${mood}`, ...(lit.has(s.id) ? ['lt:1'] : [])],
    });
  }
  for (const w of arch.walls) {
    const ext = w.exterior === 'none' ? '' : w.exterior === 'front' ? 'f' : w.exterior === 'back' ? 'b' : 'fb';
    items.push({
      assetId: 'pwall',
      x: w.cx,
      z: w.cz,
      y: 0,
      yaw: w.yaw,
      scale: 1,
      name: `Wall ${w.id}`,
      group: 'architecture',
      dims: [w.length, w.thickness],
      tags: [
        `ph:${H}`,
        ...(ext ? [`ext:${ext}`] : []),
        `ic:${w.roomColor ? hex(w.roomColor) : hex(spec.architecture.interiorColor)}`,
        `xc:${hex(spec.architecture.exteriorColor)}`,
        ...(w.glass ? ['gl:1'] : []),
        ...w.openings.map((o) => `o:${o.kind}:${o.at}:${o.width}:${o.height}:${o.sill}`.slice(0, 40)),
      ],
    });
  }
  for (const p of coord.placed) items.push(p.item);
  // An invisible handle at every window and doorway, 0.5 m inside the room, so an edit can say "near the windows".
  const roomAtPoint = (x: number, z: number) => arch.rooms.find((r) => x > r.spec.x0 && x < r.spec.x1 && z > r.spec.z0 && z < r.spec.z1);
  for (const w of arch.walls) {
    const fx = Math.sin(w.yaw);
    const fz = Math.cos(w.yaw);
    for (const o of w.openings) {
      if (o.kind === 'archway') continue;
      for (const s of w.exterior === 'front' ? [-1] : w.exterior === 'back' ? [1] : [1, -1]) {
        if (o.kind === 'door' && w.exterior !== 'none') continue; // the entrance door: not a place to put things near
        if (o.kind === 'door') continue;
        const x = o.x + fx * s * 0.5;
        const z = o.z + fz * s * 0.5;
        const room = roomAtPoint(x, z);
        if (!room) continue;
        items.push({ assetId: 'opening-marker', x: round2(x), z: round2(z), y: 0, yaw: 0, scale: 1, name: `Window - ${room.spec.label}`, group: `room:${room.spec.label}`, tags: ['marker'] });
      }
    }
  }
  items.push(...env);

  // centre the world on the origin (the scene camera and blueprint expect that)
  const [bx0, bz0, bx1, bz1] = arch.bounds;
  const sx = (bx0 + bx1) / 2;
  const sz = (bz0 + bz1) / 2;
  const shifted = items.map((p) => ({ ...p, x: round2(p.x - sx), z: round2(p.z - sz) }));
  const requested: Record<string, number> = {};
  const placedCount: Record<string, number> = {};
  for (const r of spec.furniture) requested[r.concept] = (requested[r.concept] ?? 0) + 1;
  for (const r of spec.runs) for (const m of r.modules) requested[m.concept] = (requested[m.concept] ?? 0) + 1;
  for (const p of coord.placed) placedCount[p.asset.id] = (placedCount[p.asset.id] ?? 0) + 1;

  const warnings = [...arch.warnings, ...quality.issues.filter((i) => i.level !== 'info').map((i) => `${i.level === 'error' ? 'Problem: ' : ''}${i.message}`)];
  for (const c of spec.characters ?? []) {
    const r = noCharacterProvider.resolve(c);
    if (!r.ok) warnings.push(`Not shown: ${c.name ?? c.role}. ${r.reason}`);
  }
  if (fellBack) warnings.unshift(`The primary architecture provider failed (${reason}); the fallback was used.`);
  const layout: SceneLayout = {
    items: shifted,
    extent: Math.ceil(spec.environment.lawnHalf),
    warnings,
    focus: [0, 0],
    walk: { x: round2(quality.walkStart.x - sx), z: round2(quality.walkStart.z - sz), lookX: round2(spec.walk.lookX - sx), lookZ: round2(spec.walk.lookZ - sz) },
    stats: { requested, placed: placedCount },
  };
  return { spec, layout, arch, coord, quality, providers: { architecture: arch.provider, fellBack, reason }, millis: Date.now() - t0 };
}
