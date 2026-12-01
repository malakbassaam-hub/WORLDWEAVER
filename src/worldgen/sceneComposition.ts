/**
 * Validated runtime scene-composition format (V3). A composition is pure data:
 * a list of references to reusable assets (GLB ids from the registry) with
 * position/rotation/scale. Gemini can emit this JSON; WORLDWEAVER instantiates
 * each item via the `glb.asset` archetype. No code is executed.
 */
import { asEntityId, type EntityDraft, type WorldEvent } from '../core/types';
import type { Vec3 } from './geometrySpec';

export interface CompositionItem {
  readonly asset: string;
  readonly position: Vec3;
  readonly rotation?: Vec3;
  readonly scale?: Vec3;
}

export interface SceneComposition {
  readonly name: string;
  readonly items: readonly CompositionItem[];
}

export interface CompositionIssue {
  readonly path: string;
  readonly message: string;
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const num = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
const vec3 = (v: unknown): v is Vec3 => Array.isArray(v) && v.length === 3 && v.every((n) => num(n, -1e4, 1e4));

/** Validates a composition against the known asset registry ids. */
export function validateComposition(input: unknown, knownAssets: readonly string[]): CompositionIssue[] {
  const issues: CompositionIssue[] = [];
  if (!isObj(input)) return [{ path: 'composition', message: 'must be an object' }];
  if (typeof input.name !== 'string' || input.name.length === 0 || input.name.length > 80) issues.push({ path: 'name', message: 'must be a short name' });
  if (!Array.isArray(input.items) || input.items.length === 0 || input.items.length > 64) return [...issues, { path: 'items', message: 'must be a list (1..64)' }];
  const known = new Set(knownAssets);
  input.items.forEach((it, i) => {
    const p = `items[${i}]`;
    if (!isObj(it)) { issues.push({ path: p, message: 'must be an object' }); return; }
    if (typeof it.asset !== 'string' || !known.has(it.asset)) issues.push({ path: `${p}.asset`, message: `unknown asset` });
    if (!vec3(it.position)) issues.push({ path: `${p}.position`, message: 'must be [x,y,z]' });
    if (it.rotation !== undefined && !vec3(it.rotation)) issues.push({ path: `${p}.rotation`, message: 'must be [x,y,z]' });
    if (it.scale !== undefined && (!vec3(it.scale) || it.scale.some((s) => s <= 0))) issues.push({ path: `${p}.scale`, message: 'must be positive [x,y,z]' });
  });
  return issues;
}

/** Turns a validated composition into `glb.asset` entity events. */
export function compositionEvents(comp: SceneComposition): WorldEvent[] {
  return comp.items.map((it, i) => {
    const entity: EntityDraft = {
      id: asEntityId(`comp-${i}`),
      name: `${comp.name} ${it.asset} ${i + 1}`,
      kind: 'glb',
      parentId: null,
      pinned: false,
      tags: ['composition', `glb:${it.asset}`],
      components: {
        transform: { position: it.position, rotation: it.rotation ?? [0, 0, 0], scale: it.scale ?? [1, 1, 1] },
        visual: { archetype: 'glb.asset', color: '#cccccc', emissive: '#000000', emissiveIntensity: 0, visible: true },
      },
    };
    return { type: 'entity/added', entity, source: 'system' };
  });
}