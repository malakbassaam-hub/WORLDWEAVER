/**
 * HUMANOVA zone registry (2026-11-29): the five exhibition wings built from Kilo's ported GLB
 * environments, wired through the shared `HumanovaZoneManager` adapter. Adaptive Living is NOT
 * here — it stays on its own existing, stronger integration (a real, editable, walkable engine
 * `WorldSpec`), wired directly in `main.ts` from before this session.
 *
 * Placement: each zone is built independently near its own local origin (as Kilo wrote it), so
 * they are laid out on a generously-spaced grid (40 m apart) to guarantee no overlap without
 * needing each GLB's exact bounding box (none of the available room GLBs are plausibly larger
 * than ~16 m on a side, so a 40 m pitch leaves a wide, walkable gap between every pair of zones).
 */
import type { ZoneDefinition } from './zoneAdapter';
import { buildEntranceReceptionEnvironment } from './zones/entranceReception';
import { buildCourageHospitalEnvironment } from './zones/couragePavilion';
import { buildSensorySanctuaryEnvironment } from './zones/sensorySanctuary';
import { buildDiscoveryGalleryEnvironment } from './zones/discoveryGateway';
import { buildPossibilityLabEnvironment } from './zones/possibilityLab';

const PITCH = 40;

export const HUMANOVA_ZONES: readonly ZoneDefinition[] = [
  {
    id: 'entrance-reception',
    label: 'Entrance and Reception',
    offset: { x: 0, z: 0 },
    entry: { x: -3, z: 0, lookX: 0, lookZ: 0 },
    build: async () => {
      const r = await buildEntranceReceptionEnvironment();
      return { group: r.group, anchors: r.anchors };
    },
  },
  {
    id: 'courage-pavilion',
    label: 'Courage Pavilion',
    offset: { x: PITCH, z: 0 },
    entry: { x: -1.5, z: 1.5, lookX: 0, lookZ: 0 },
    build: async () => {
      const r = await buildCourageHospitalEnvironment();
      return { group: r.group, anchors: r.anchors };
    },
  },
  {
    id: 'sensory-sanctuary',
    label: 'Sensory Sanctuary',
    offset: { x: PITCH * 2, z: 0 },
    entry: { x: 0, z: 2, lookX: 0, lookZ: 0 },
    build: async () => {
      const r = await buildSensorySanctuaryEnvironment();
      return { group: r.group, anchors: r.anchors };
    },
  },
  {
    id: 'discovery-gateway',
    label: 'Discovery Gateway',
    offset: { x: 0, z: PITCH },
    entry: { x: 0, z: 2.5, lookX: 0, lookZ: 1 },
    build: async () => {
      const r = await buildDiscoveryGalleryEnvironment();
      return { group: r.group, anchors: r.anchors };
    },
  },
  {
    id: 'possibility-lab',
    label: 'The Possibility Lab',
    offset: { x: PITCH, z: PITCH },
    entry: { x: 0, z: 3.5, lookX: 0, lookZ: 0 },
    build: async () => {
      const r = await buildPossibilityLabEnvironment();
      return { group: r.group, anchors: r.anchors, update: r.interactions.update };
    },
  },
];
