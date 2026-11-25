/**
 * HUMANOVA exhibit 1: Adaptive Living, an accessible single-storey home.
 *
 * Written as a precise WorldSpec (no model call), then built by the shared engine: the same architecture,
 * resolver, coordinator and validator that serve a user's natural-language request. The design decisions
 * are in the spec, not in a renderer: 1.0 m doorways and a 2.4 m open-plan opening, a 1.8 m hall,
 * a level entrance with a flush patio, a roll-in shower with grab bars, a wall-hung basin with knee space,
 * a lowered kitchen worktop, and a free 1.5 m circle that the validator checks in each main room.
 * These are design intentions, not a claim of compliance with any accessibility code.
 *
 * Plan (metres, x east, z south, wall centre lines):
 *
 *   0                  6.4                    12
 *   +-------------------+----------------------+ 0
 *   |      Living       |       Kitchen        |
 *   +--------- ----------+---- ----------------+ 5.0
 *   |                 Hall                      |
 *   +--------+---------+---------+-------------+ 6.8
 *   | Bed 1  |  Bath   |      Guest room       |
 *   +--------+---------+-----------------------+ 10.4
 *        0      4.6       8.0              12
 */
import type { WorldSpec } from '../spec';

export const ADAPTIVE_LIVING_ID = 'humanova-adaptive-living';

export const adaptiveLiving: WorldSpec = {
  id: ADAPTIVE_LIVING_ID,
  title: 'Adaptive Living',
  summary: 'An accessible home: wide doorways, a level entrance, an open living and kitchen space, a roll-in shower and a lowered kitchen worktop.',
  seed: 20261128,
  architecture: {
    wallHeight: 2.7,
    wallThickness: 0.15,
    interiorColor: '#f3efe6',
    exteriorColor: '#e6dccb',
    rooms: [
      { id: 'living', type: 'living', label: 'Living room', x0: 0, z0: 0, x1: 6.4, z1: 5.0, floor: 'oak' },
      { id: 'kitchen', type: 'kitchen', label: 'Kitchen and dining', x0: 6.4, z0: 0, x1: 12, z1: 5.0, floor: 'tile' },
      { id: 'hall', type: 'corridor', label: 'Hall', x0: 0, z0: 5.0, x1: 12, z1: 6.8, floor: 'oak' },
      { id: 'bed1', type: 'bedroom', label: 'Bedroom', x0: 0, z0: 6.8, x1: 4.6, z1: 10.4, floor: 'oak' },
      { id: 'bath', type: 'bathroom', label: 'Accessible bathroom', x0: 4.6, z0: 6.8, x1: 8.0, z1: 10.4, floor: 'tile' },
      { id: 'guest', type: 'bedroom', label: 'Guest room', x0: 8.0, z0: 6.8, x1: 12, z1: 10.4, floor: 'oak' },
    ],
    openings: [
      // entrance and circulation
      { kind: 'door', x: 0, z: 5.9, width: 1.0 },
      { kind: 'archway', x: 3.2, z: 5.0, width: 2.0 },
      { kind: 'archway', x: 6.4, z: 2.5, width: 2.4 },
      { kind: 'door', x: 9.2, z: 5.0, width: 1.0 },
      { kind: 'door', x: 2.3, z: 6.8, width: 1.0 },
      { kind: 'door', x: 6.3, z: 6.8, width: 1.0 },
      { kind: 'door', x: 10.0, z: 6.8, width: 1.0 },
      // windows
      { kind: 'window', x: 3.0, z: 0, width: 2.2, height: 1.4, sill: 0.95 },
      { kind: 'window', x: 0, z: 2.5, width: 1.6, height: 1.4, sill: 0.95 },
      { kind: 'window', x: 9.47, z: 0, width: 1.3, height: 1.2, sill: 1.0 },
      { kind: 'window', x: 12, z: 3.9, width: 1.4, height: 1.4, sill: 0.95 },
      { kind: 'window', x: 2.0, z: 10.4, width: 1.8, height: 1.4, sill: 0.95 },
      { kind: 'window', x: 6.3, z: 10.4, width: 0.8, height: 0.6, sill: 1.5 },
      { kind: 'window', x: 10.0, z: 10.4, width: 1.6, height: 1.4, sill: 0.95 },
      { kind: 'window', x: 12, z: 8.6, width: 1.2, height: 1.4, sill: 0.95 },
    ],
  },
  runs: [
    // kitchen: tall fridge, base units, sink under the window, hob, base unit; wall units where there is no window
    {
      id: 'kn',
      room: 'kitchen',
      wall: 'n',
      from: 0.2,
      modules: [
        { concept: 'fridge' },
        { concept: 'kitchen-base' },
        { concept: 'kitchen-drawers' },
        { concept: 'kitchen-base' },
        { concept: 'kitchen-sink', clearFront: 1.2 },
        { concept: 'kitchen-stove' },
        { concept: 'kitchen-base' },
      ],
    },
    {
      id: 'ku',
      room: 'kitchen',
      wall: 'n',
      from: 0.89,
      modules: [{ concept: 'kitchen-upper', elevation: 1.45 }, { concept: 'kitchen-upper', elevation: 1.45 }],
    },
  ],
  furniture: [
    // ---- living room: television wall west, sofa floating towards the open kitchen
    { id: 'tv', concept: 'tv-cabinet', room: 'living', anchor: { kind: 'wall', wall: 'w', at: 3.3 }, clearFront: 0.4 },
    { id: 'sofa', concept: 'sofa-long', room: 'living', anchor: { kind: 'center', dx: 1.0, dz: 0 }, turn: -Math.PI / 2, essential: true },
    { id: 'coffee', concept: 'coffee-table', room: 'living', anchor: { kind: 'center', dx: -0.3, dz: 0 }, turn: Math.PI / 2 },
    { id: 'chair', concept: 'lounge-chair', room: 'living', anchor: { kind: 'wall', wall: 'n', at: 3.4 }, clearFront: 0.6 },
    { id: 'rug', concept: 'rug-rect', room: 'living', anchor: { kind: 'center', dx: 0.35, dz: 0 }, turn: Math.PI / 2 },
    { id: 'lamp', concept: 'floor-lamp', room: 'living', anchor: { kind: 'corner', corner: 'ne' } },
    { id: 'books', concept: 'bookshelf', room: 'living', anchor: { kind: 'wall', wall: 'n', at: 5.4 } },
    { id: 'plant1', concept: 'potted-plant', room: 'living', anchor: { kind: 'corner', corner: 'nw' } },
    { id: 'light1', concept: 'ceiling-lamp', room: 'living', anchor: { kind: 'center', dx: 0, dz: 0 } },
    // ---- kitchen and dining
    { id: 'low', concept: 'lowered-worktop', room: 'kitchen', anchor: { kind: 'wall', wall: 'e', at: 2.5 }, clearFront: 1.0 },
    { id: 'table', concept: 'table-round', room: 'kitchen', anchor: { kind: 'center', dx: -0.95, dz: 0.3 } },
    { id: 'ch-n', concept: 'chair-simple', room: 'kitchen', anchor: { kind: 'beside', target: 'table', side: 'back', gap: 0.03 } },
    { id: 'ch-s', concept: 'chair-simple', room: 'kitchen', anchor: { kind: 'beside', target: 'table', side: 'front', gap: 0.03 }, turn: Math.PI },
    { id: 'ch-w', concept: 'chair-simple', room: 'kitchen', anchor: { kind: 'beside', target: 'table', side: 'left', gap: 0.03 }, turn: Math.PI / 2 },
    { id: 'ch-e', concept: 'chair-simple', room: 'kitchen', anchor: { kind: 'beside', target: 'table', side: 'right', gap: 0.03 }, turn: -Math.PI / 2 },
    { id: 'plant2', concept: 'potted-plant', room: 'kitchen', anchor: { kind: 'corner', corner: 'se' } },
    { id: 'light2', concept: 'ceiling-lamp', room: 'kitchen', anchor: { kind: 'center', dx: -0.8, dz: 0.3 } },
    // ---- hall
    { id: 'coat', concept: 'coat-rack', room: 'hall', anchor: { kind: 'wall', wall: 'n', at: 1.6 } },
    { id: 'plant3', concept: 'potted-plant', room: 'hall', anchor: { kind: 'corner', corner: 'ne' } },
    { id: 'light3', concept: 'ceiling-lamp', room: 'hall', anchor: { kind: 'center', dx: -3, dz: 0 } },
    { id: 'light3b', concept: 'ceiling-lamp', room: 'hall', anchor: { kind: 'center', dx: 3, dz: 0 } },
    // ---- bedroom: bed with a clear transfer side, wheelchair parked beside it
    { id: 'bed', concept: 'bed-double', room: 'bed1', anchor: { kind: 'wall', wall: 's', at: 2.0 }, face: 'room', essential: true },
    { id: 'side', concept: 'side-table', room: 'bed1', anchor: { kind: 'wall', wall: 's', at: 3.45 } },
    { id: 'bedlamp', concept: 'table-lamp', room: 'bed1', anchor: { kind: 'wall', wall: 's', at: 3.45 }, elevation: 0.55 },
    { id: 'chairb', concept: 'wheelchair', room: 'bed1', anchor: { kind: 'wall', wall: 'w', at: 2.3 } },
    { id: 'ward', concept: 'wardrobe', room: 'bed1', anchor: { kind: 'wall', wall: 'e', at: 1.2 }, clearFront: 0.9 },
    { id: 'rugb', concept: 'rug-rect', room: 'bed1', anchor: { kind: 'center', dx: 0.2, dz: 0.6 } },
    { id: 'light4', concept: 'ceiling-lamp', room: 'bed1', anchor: { kind: 'center', dx: 0, dz: 0 } },
    // ---- bathroom: level-access shower, toilet with transfer space and grab bars, wall-hung basin with knee space
    { id: 'shower', concept: 'roll-in-shower', room: 'bath', anchor: { kind: 'wall', wall: 'e', at: 'end' }, essential: true },
    { id: 'wc', concept: 'toilet', room: 'bath', anchor: { kind: 'wall', wall: 'w', at: 1.7 }, clearFront: 0.9, essential: true },
    { id: 'bar1', concept: 'grab-bar', room: 'bath', anchor: { kind: 'wall', wall: 'w', at: 0.75 }, elevation: 0.85 },
    { id: 'bar2', concept: 'grab-bar', room: 'bath', anchor: { kind: 'wall', wall: 'w', at: 2.65 }, elevation: 0.85 },
    { id: 'basin', concept: 'wall-basin', room: 'bath', anchor: { kind: 'wall', wall: 'n', at: 2.7 }, clearFront: 0.9, essential: true },
    { id: 'light5', concept: 'ceiling-lamp', room: 'bath', anchor: { kind: 'center', dx: 0, dz: 0 } },
    // ---- guest room
    { id: 'gbed', concept: 'bed-single', room: 'guest', anchor: { kind: 'wall', wall: 'e', at: 2.0 }, face: 'room' },
    { id: 'desk', concept: 'office-desk', room: 'guest', anchor: { kind: 'wall', wall: 's', at: 1.8 } },
    { id: 'gshelf', concept: 'bookshelf', room: 'guest', anchor: { kind: 'wall', wall: 'w', at: 2.4 } },
    { id: 'plant4', concept: 'potted-plant', room: 'guest', anchor: { kind: 'corner', corner: 'ne' } },
    { id: 'light6', concept: 'ceiling-lamp', room: 'guest', anchor: { kind: 'center', dx: 0, dz: 0 } },
  ],
  environment: { lawnHalf: 30, treeCount: 12, shrubCount: 14, entrance: { x: 0, z: 5.9, facing: 'w' }, timeOfDay: 'day' },
  walk: { x: 1.0, z: 5.9, lookX: 3.2, lookZ: 3.0 },
};
