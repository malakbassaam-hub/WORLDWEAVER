/**
 * World context for the model: a compact, deterministic summary in which
 * entities are referred to by short refs (e1, e2, ...) instead of internal IDs.
 * The translator resolves refs with the same function, so a ref in a proposal
 * always means the entity it meant when the context was built.
 */
import { LUMINOUS_PALETTE } from '../core/palette';
import type { EntityId, World } from '../core/types';
import { isArchitecture, roomAt, roomsOf } from '../engine/worldQuery';
import { lookOf } from '../scenekit/catalog';
export interface ContextEntity {
  readonly ref: string;
  readonly name: string;
  readonly kind: string;
  readonly archetype: string | null;
  /** Palette name if the entity uses an exact palette look, otherwise "custom". */
  readonly palette: string;
  readonly visible: boolean;
  readonly pinned: boolean;
  readonly parentRef: string | null;
  /** What it looks like in plain words (empty when unknown), so an edit can say "the black sofa". */
  readonly look: string;
  /** Label of the room it stands in (empty outside a built interior). */
  readonly room: string;
}
export interface WorldContext {
  readonly worldName: string;
  readonly biome: string;
  /** Number of entries in `entities` (not of the whole world: the model does not see architecture and ground cover). */
  readonly entityCount: number;
  readonly entities: readonly ContextEntity[];
  /** ref -> EntityId. Not sent to the model. */
  readonly refs: ReadonlyMap<string, EntityId>;
}
/** Refs follow `world.order`, so they are stable for a given world state. */
export function buildWorldContext(world: World): WorldContext {
  const refs = new Map<string, EntityId>();
  const refOf = new Map<EntityId, string>();
  world.order.forEach((id, index) => {
    const ref = `e${index + 1}`;
    refs.set(ref, id);
    refOf.set(id, ref);
  });
  const entities: ContextEntity[] = [];
  const rooms = roomsOf(world);
  for (const id of world.order) {
    const e = world.entities[id];
    if (!e) continue;
    // Roads, pavements and lawns are bulk ground cover, walls and floors are architecture and grass tufts are
    // decoration: all omitted from the model's view (refs stay stable because they follow world.order).
    if (e.kind === 'surface' || isArchitecture(e) || e.components.visual?.archetype === 'asset.grass-tuft') continue;
    const visual = e.components.visual;
    const look = visual
      ? LUMINOUS_PALETTE.find((p) => p.color === visual.color.toLowerCase() && p.emissive === visual.emissive.toLowerCase())
      : undefined;
    const pos = e.components.transform.position;
    entities.push({
      ref: refOf.get(id) ?? '',
      name: e.name,
      kind: e.kind,
      archetype: visual?.archetype ?? null,
      palette: look?.name ?? 'custom',
      visible: visual?.visible ?? true,
      pinned: e.pinned,
      parentRef: e.parentId ? (refOf.get(e.parentId) ?? null) : null,
      look: lookOf(visual?.archetype),
      room: roomAt(rooms, pos[0], pos[2])?.label ?? '',
    });
  }
  return { worldName: world.name, biome: world.biome, entityCount: entities.length, entities, refs };
}
