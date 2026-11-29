/**
 * Entrance and Reception zone. Ported from Kilo's `ux-sprint-1124`
 * (`src/render/entrance-reception-environment.ts`, commit `a80adcf`), only the import paths
 * changed to this worktree's ported copies of its dependencies. GLB:
 * `assets/humanova/environments/hotel-lobby-reception.glb` (present on disk, copied from Kilo's
 * worktree where it existed uncommitted; see docs/integration/HUMANOVA_ZONE_INTEGRATION.md for
 * the licensing caveat — not independently verified as CC0/free).
 */
import * as THREE from 'three';
import { loadCachedGlb } from './architecturalKit';
import * as R from './receptionExteriorAssets';

export interface EntranceReceptionEnvironment {
  group: THREE.Group;
  interactions: {
    toggleEntrance(): void;
    reset(): void;
  };
  anchors: { id: string; position: THREE.Vector3; description: string }[];
}

export async function buildEntranceReceptionEnvironment(): Promise<EntranceReceptionEnvironment> {
  const group = new THREE.Group();

  const lobby = await loadCachedGlb('assets/humanova/environments/hotel-lobby-reception.glb');
  lobby.position.set(0, 0, 0);
  group.add(lobby);

  const signage = R.createHumanovaSignage();
  signage.position.set(0, 2.0, -5.0);
  group.add(signage);

  const directional = R.createDirectionalSignage();
  directional.position.set(-2.0, 0, 1.0);
  group.add(directional);

  const doors = R.createEntranceGlassDoors();
  doors.position.set(-7.0, 0, 0);
  doors.rotation.y = Math.PI / 2;
  group.add(doors);

  const doorController = new R.EntranceDoorController(doors);

  const interactions = {
    toggleEntrance() {
      doorController.toggle();
    },
    reset() {
      doorController.reset();
    },
  };

  const anchors = [
    { id: 'entrance', position: new THREE.Vector3(-6.5, 0, 0), description: 'Premium accessible entrance' },
    { id: 'reception', position: new THREE.Vector3(0, 0, 0), description: 'HUMANOVA reception and welcome' },
    { id: 'wayfinding', position: new THREE.Vector3(-2.0, 0, 1.0), description: 'Directional signage' },
  ];

  return { group, interactions, anchors };
}
