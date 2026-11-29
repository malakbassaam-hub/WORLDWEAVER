/**
 * Discovery Gateway (museum gallery: Egyptian and space-exploration wings). Ported from Kilo's
 * `ux-sprint-1124` (`src/render/discovery-gallery-environment.ts`, commit `a80adcf`), chosen over
 * the fully-procedural `discovery-gateway-environment.ts` because it uses the real gallery GLBs.
 * GLBs: `assets/humanova/environments/gallery-wall-7-frames.glb`,
 * `assets/humanova/environments/gallery-plinth-400.glb` (x2).
 *
 * "Egyptian content is conceptual, not verified historical reconstruction." (Kilo's own note.)
 */
import * as THREE from 'three';
import { loadCachedGlb } from './architecturalKit';
import * as D from './discoveryGatewayAssets';

export interface DiscoveryGalleryEnvironment {
  group: THREE.Group;
  interactions: {
    inspectArtifact(delta: number): void;
    togglePanel(active: boolean): void;
    rotatePlanet(delta: number): void;
    setLighting(intensity: number): void;
    reset(): void;
  };
  anchors: { id: string; position: THREE.Vector3; description: string }[];
}

export async function buildDiscoveryGalleryEnvironment(): Promise<DiscoveryGalleryEnvironment> {
  const group = new THREE.Group();

  const wall = await loadCachedGlb('assets/humanova/environments/gallery-wall-7-frames.glb');
  wall.position.set(0, 0, -2.5);
  group.add(wall);

  const plinth1 = await loadCachedGlb('assets/humanova/environments/gallery-plinth-400.glb');
  plinth1.position.set(-1.2, 0, 0.5);
  group.add(plinth1);

  const plinth2 = await loadCachedGlb('assets/humanova/environments/gallery-plinth-400.glb');
  plinth2.position.set(1.2, 0, 0.5);
  group.add(plinth2);

  const artifact = D.createCeremonialArtifact();
  artifact.position.set(-1.2, 0.9, 0.5);
  group.add(artifact);

  const case1 = D.createPremiumDisplayCase();
  case1.position.set(1.2, 0, 0.5);
  group.add(case1);

  const planet = D.createPlanetaryDisplay();
  planet.position.set(1.2, 0.9, 0.5);
  group.add(planet);

  const panel = D.createEducationalPanel();
  panel.position.set(0, 0, 1.5);
  group.add(panel);

  const statue = D.createEgyptianStatue();
  statue.position.set(-2.5, 0, 0.5);
  group.add(statue);

  const astronaut = D.createAstronautModel();
  astronaut.position.set(2.5, 0, 0.5);
  group.add(astronaut);

  const artifactController = new D.ArtifactInspectionController(artifact);
  const panelController = new D.EducationalPanelController(panel);
  const planetController = new D.PlanetaryDisplayController(planet);
  const lightingController = new D.ExhibitLightingController(case1);

  const interactions = {
    inspectArtifact(delta: number) {
      artifactController.rotate(delta);
    },
    togglePanel(active: boolean) {
      panelController.setActive(active);
    },
    rotatePlanet(delta: number) {
      planetController.rotate(delta);
    },
    setLighting(intensity: number) {
      lightingController.setIntensity(intensity);
    },
    reset() {
      artifactController.reset();
      panelController.reset();
      planetController.reset();
      lightingController.reset();
    },
  };

  const anchors = [
    { id: 'gallery', position: new THREE.Vector3(0, 0, 1.0), description: 'Gallery wall exhibition' },
    { id: 'artifact', position: new THREE.Vector3(-1.2, 0, 0.5), description: 'Artifact inspection' },
    { id: 'space', position: new THREE.Vector3(2.5, 0, 0.5), description: 'Space exploration exhibit' },
  ];

  return { group, interactions, anchors };
}
