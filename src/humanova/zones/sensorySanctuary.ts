/**
 * Sensory Sanctuary (independent, low-stimulation room). Ported from Kilo's `ux-sprint-1124`
 * (`src/render/sensory-sanctuary-environment.ts`, commit `a80adcf`). GLB:
 * `assets/humanova/environments/hotel_accessible_room.glb`.
 */
import * as THREE from 'three';
import { loadCachedGlb } from './architecturalKit';
import * as C from './couragePavilionAssets';

export interface SensorySanctuaryEnvironment {
  group: THREE.Group;
  interactions: {
    setSensoryIntensity(intensity: number): void;
    setSensoryColor(color: number): void;
    reset(): void;
  };
  anchors: { id: string; position: THREE.Vector3; description: string }[];
}

export async function buildSensorySanctuaryEnvironment(): Promise<SensorySanctuaryEnvironment> {
  const group = new THREE.Group();

  const room = await loadCachedGlb('assets/humanova/environments/hotel_accessible_room.glb');
  room.position.set(0, 0, 0);
  group.add(room);

  const softSeat = C.createSoftSensorySeating();
  softSeat.position.set(-1.0, 0, 1.0);
  group.add(softSeat);

  const calmingPanel = C.createCalmingLightPanel();
  calmingPanel.position.set(-1.8, 1.2, -1.0);
  group.add(calmingPanel);

  const tactileWall = C.createTactileWallPanel();
  tactileWall.position.set(1.8, 0, -1.0);
  group.add(tactileWall);

  const lowFurnishing = C.createLowStimulationFurnishing();
  lowFurnishing.position.set(1.0, 0, 1.0);
  group.add(lowFurnishing);

  const sensoryController = new C.SensoryLightingController(calmingPanel);

  const interactions = {
    setSensoryIntensity(intensity: number) {
      sensoryController.setIntensity(intensity);
    },
    setSensoryColor(color: number) {
      sensoryController.setColor(color);
    },
    reset() {
      sensoryController.reset();
    },
  };

  const anchors = [
    { id: 'sensory-entry', position: new THREE.Vector3(0, 0, 0), description: 'Sensory sanctuary entry' },
    { id: 'calm-seating', position: new THREE.Vector3(-1.0, 0, 1.0), description: 'Soft seating' },
    { id: 'calming-light', position: new THREE.Vector3(-1.8, 1.2, -1.0), description: 'Adjustable sensory lighting' },
  ];

  return { group, interactions, anchors };
}
