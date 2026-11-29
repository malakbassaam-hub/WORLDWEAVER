/**
 * Courage Pavilion (pediatric reception, exam room, play area). Ported from Kilo's
 * `ux-sprint-1124` (`src/render/courage-hospital-environment.ts`, commit `a80adcf`), chosen over
 * the exam-only variant (`courage-exam-environment.ts`) because it includes the reception/
 * waiting area as well. GLB: `assets/humanova/environments/hospital-room-grab3d.glb`.
 */
import * as THREE from 'three';
import { loadCachedGlb } from './architecturalKit';
import * as C from './couragePavilionAssets';

export interface CourageHospitalEnvironment {
  group: THREE.Group;
  interactions: {
    setSensoryIntensity(intensity: number): void;
    setSensoryColor(color: number): void;
    advancePlay(): void;
    reset(): void;
  };
  anchors: { id: string; position: THREE.Vector3; description: string }[];
}

export async function buildCourageHospitalEnvironment(): Promise<CourageHospitalEnvironment> {
  const group = new THREE.Group();

  const hospital = await loadCachedGlb('assets/humanova/environments/hospital-room-grab3d.glb');
  hospital.position.set(0, 0, 0);
  hospital.scale.setScalar(1);
  group.add(hospital);

  const playBoard = C.createInteractivePlayBoard();
  playBoard.position.set(1.2, 0.9, 1.0);
  group.add(playBoard);

  const toys = C.createEducationalToySet();
  toys.position.set(1.2, 0.9, 1.8);
  group.add(toys);

  const softSeat = C.createSoftSensorySeating();
  softSeat.position.set(-1.2, 0, 1.5);
  group.add(softSeat);

  const calmingPanel = C.createCalmingLightPanel();
  calmingPanel.position.set(-1.8, 1.2, -1.2);
  group.add(calmingPanel);

  const tactileWall = C.createTactileWallPanel();
  tactileWall.position.set(1.8, 0, -1.2);
  group.add(tactileWall);

  const playController = new C.InteractivePlayController(playBoard);
  const sensoryController = new C.SensoryLightingController(calmingPanel);

  const interactions = {
    setSensoryIntensity(intensity: number) {
      sensoryController.setIntensity(intensity);
    },
    setSensoryColor(color: number) {
      sensoryController.setColor(color);
    },
    advancePlay() {
      playController.advance();
    },
    reset() {
      sensoryController.reset();
      playController.reset();
    },
  };

  const anchors = [
    { id: 'reception', position: new THREE.Vector3(-1.5, 0, 1.5), description: 'Family waiting and reception' },
    { id: 'exam', position: new THREE.Vector3(0, 0, 0), description: 'Pediatric examination room' },
    { id: 'play', position: new THREE.Vector3(1.2, 0, 1.5), description: 'Educational play area' },
    { id: 'sensory', position: new THREE.Vector3(-1.5, 0, -1.2), description: 'Sensory sanctuary corner' },
  ];

  return { group, interactions, anchors };
}
