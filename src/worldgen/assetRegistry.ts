/**
 * Semantic asset registry (rescue, priority 3): a single searchable index over
 * the assets the engine can actually build, with category, description/tags,
 * dimensions, material and licence metadata. It REUSES the existing WorldGen
 * structure catalog and the SceneKit asset catalog (Poly Haven CC0 models) —
 * no new assets are imported and nothing is downloaded at runtime.
 *
 * The registry is data-only and deterministic; `search` is a plain text match.
 */
import { STRUCTURE_DEFS } from './catalog';
import { SCENE_ASSETS } from '../scenekit/catalog';

type StructureKind = keyof typeof STRUCTURE_DEFS;

export type RegistrySource = 'worldgen' | 'scenekit';

export interface RegistryEntry {
  readonly id: string;
  readonly label: string;
  readonly category: string;
  readonly tags: readonly string[];
  /** [width, depth] in metres. */
  readonly footprint: readonly [number, number];
  readonly height: number | null;
  readonly material: string | null;
  readonly license: string;
  readonly source: RegistrySource;
}

/** Structure kinds are procedural geometry authored by WORLDWEAVER (CC0-equivalent). */
const STRUCTURE_CATEGORY = 'structure';
const PROCEDURAL_LICENSE = 'CC0 (procedural, WORLDWEAVER)';

function structureEntries(): RegistryEntry[] {
  return (Object.keys(STRUCTURE_DEFS) as StructureKind[]).map((kind) => {
    const d = STRUCTURE_DEFS[kind];
    return {
      id: `wg.${kind}`,
      label: kind.charAt(0).toUpperCase() + kind.slice(1),
      category: STRUCTURE_CATEGORY,
      tags: [kind, d.landmark ? 'landmark' : 'building', d.need === 'coast' ? 'coastal' : d.need],
      footprint: [d.footprint * 2, d.footprint * 2],
      height: d.height,
      material: 'stone',
      license: PROCEDURAL_LICENSE,
      source: 'worldgen',
    };
  });
}

function sceneEntries(): RegistryEntry[] {
  return SCENE_ASSETS.map((a) => ({
    id: a.id,
    label: a.label,
    category: a.category,
    tags: [...a.tags, a.placement],
    footprint: a.footprint,
    height: a.height,
    material: null,
    license: 'CC0 (Poly Haven)',
    source: 'scenekit',
  }));
}

/** All registered assets (structures + scene kit). */
export const ASSET_REGISTRY: readonly RegistryEntry[] = [...structureEntries(), ...sceneEntries()];

const BY_ID = new Map(ASSET_REGISTRY.map((e) => [e.id, e]));

export function getAsset(id: string): RegistryEntry | undefined {
  return BY_ID.get(id);
}

/** Text search over id/label/category/tags. Empty query returns everything. */
export function searchAssets(query: string): RegistryEntry[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...ASSET_REGISTRY];
  const terms = q.split(/\s+/);
  return ASSET_REGISTRY.filter((e) => {
    const hay = `${e.id} ${e.label} ${e.category} ${e.tags.join(' ')}`.toLowerCase();
    return terms.every((t) => hay.includes(t));
  });
}

/** Categories present in the registry, sorted. */
export function categories(): string[] {
  return [...new Set(ASSET_REGISTRY.map((e) => e.category))].sort();
}

/**
 * Runtime retrieval (priority 6): the registry entries that match a set of
 * requirement concepts. This is what the generation path consults so retrieved
 * assets actually participate (their labels/materials are attached to the run),
 * not just sit in a searchable catalog.
 */
export function retrieveForRequirements(concepts: readonly string[]): RegistryEntry[] {
  const wanted = new Set(concepts.map((c) => c.toLowerCase()));
  const hits = ASSET_REGISTRY.filter((e) => e.tags.some((t) => wanted.has(t.toLowerCase())) || wanted.has(e.id.toLowerCase()));
  // Deduplicate by id and cap to keep the run light.
  const seen = new Set<string>();
  const out: RegistryEntry[] = [];
  for (const e of hits) {
    if (seen.has(e.id)) continue;
    seen.add(e.id);
    out.push(e);
    if (out.length >= 24) break;
  }
  return out;
}