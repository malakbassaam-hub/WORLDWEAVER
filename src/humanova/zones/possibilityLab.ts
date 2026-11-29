/**
 * Possibility Lab (2026-11-29 scope, approved by the owner): lightweight animated displays only —
 * NO prompt entry, NO embedded generation, NO embedded preview/editing/saving (that requirement
 * was explicitly cancelled). Shows Alpine Village, Crystal Kingdom and the exact existing
 * introductory generation text already used by the command bar, plus the rotating city platform.
 *
 * Ported and recombined from Kilo's `ux-sprint-1124` (commit `a80adcf`):
 * - `assets/humanova/environments/mobile-phone-shop-interior.glb` + rotating city platform, from
 *   `src/render/possibility-lab-environment.ts` (its unused static "create screen" plane and
 *   `setScreenInput`/`resetScreen` hooks, which belonged to the cancelled generation feature, are
 *   dropped here).
 * - The three approved display pieces (curved exhibition desk, glass/metal display structure,
 *   panoramic display panel) and their controllers, from `src/render/possibility-lab-premium.ts`
 *   (its fourth piece, `createCreateYourOwnWorldScreen`, is a real-looking text-input prop for
 *   the same cancelled feature and is intentionally NOT used).
 */
import * as THREE from 'three';
import { loadCachedGlb } from './architecturalKit';

const INTRO_GENERATION_TEXT = 'Describe a world: "a realistic modern neighborhood with houses, streets, trees and a park"';

function mat(color: number, rough = 0.35, metal = 0.5): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
}

function createCurvedWhiteExhibitionDesk(): THREE.Group {
  const g = new THREE.Group();
  const top = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 0.06, 24, 1, true, 0, Math.PI), mat(0xfafafa, 0.25, 0.05));
  top.rotation.x = Math.PI / 2;
  top.position.set(0, 0.75, 0);
  top.name = 'deskTop';
  g.add(top);
  const base = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.05, 0.9), mat(0xe0e0e0, 0.3, 0.1));
  base.position.set(0, 0.025, 0);
  g.add(base);
  const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.7, 8), mat(0x90a4ae, 0.3, 0.5));
  leg.position.set(0, 0.375, 0);
  g.add(leg);
  return g;
}

function createGlassMetalDisplayStructure(label: string): THREE.Group {
  const g = new THREE.Group();
  const glass = new THREE.Mesh(
    new THREE.BoxGeometry(1.8, 1.5, 0.45),
    new THREE.MeshPhysicalMaterial({ color: 0xffffff, transmission: 0.88, roughness: 0.08, metalness: 0.0, transparent: true, opacity: 0.22 }),
  );
  glass.position.set(0, 0.75, 0);
  g.add(glass);
  const frameL = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.6, 0.5), mat(0x90a4ae, 0.3, 0.7));
  frameL.position.set(-0.9, 0.8, 0);
  g.add(frameL);
  const frameR = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.6, 0.5), mat(0x90a4ae, 0.3, 0.7));
  frameR.position.set(0.9, 0.8, 0);
  g.add(frameR);
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.1, 0.55), mat(0x424242, 0.4, 0.5));
  base.position.set(0, 0.05, 0);
  g.add(base);
  g.name = `glassDisplay:${label}`;
  return g;
}

function createPanoramicDisplayPanel(label: string): THREE.Group {
  const g = new THREE.Group();
  const panel = new THREE.Mesh(new THREE.BoxGeometry(3.0, 1.2, 0.12), mat(0x1a237e, 0.2, 0.4));
  panel.position.set(0, 0.6, 0);
  panel.name = 'panel';
  g.add(panel);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(2.85, 1.05), new THREE.MeshStandardMaterial({ color: 0x00e5ff, emissive: 0x00e5ff, emissiveIntensity: 0.25, roughness: 0.15, metalness: 0.1 }));
  screen.position.set(0, 0.6, 0.07);
  screen.name = 'screen';
  g.add(screen);
  const accent = new THREE.Mesh(new THREE.BoxGeometry(3.05, 0.04, 0.14), new THREE.MeshStandardMaterial({ color: 0x7c4dff, emissive: 0x7c4dff, emissiveIntensity: 0.4, roughness: 0.2, metalness: 0.2 }));
  accent.position.set(0, 1.22, 0);
  g.add(accent);
  g.name = `panoramicDisplay:${label}`;
  return g;
}

export interface PossibilityLabEnvironment {
  readonly group: THREE.Group;
  readonly interactions: {
    pauseCity(): void;
    resumeCity(): void;
    resetCity(): void;
    update(dt: number): void;
  };
  readonly anchors: { id: string; position: THREE.Vector3; description: string }[];
}

export async function buildPossibilityLabEnvironment(): Promise<PossibilityLabEnvironment> {
  const group = new THREE.Group();

  const interior = await loadCachedGlb('assets/humanova/environments/mobile-phone-shop-interior.glb');
  interior.position.set(0, 0, 0);
  group.add(interior);

  // Rotating miniature city platform (approved, functional)
  const platform = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 0.2, 40), mat(0x455a64, 0.35, 0.5));
  platform.position.set(0, 0.1, 0);
  group.add(platform);
  const city = new THREE.Group();
  city.name = 'city';
  for (let i = 0; i < 18; i++) {
    const angle = (i / 18) * Math.PI * 2;
    const radius = 0.35 + (i % 3) * 0.2;
    const height = 0.1 + (i % 5) * 0.08;
    const building = new THREE.Mesh(new THREE.BoxGeometry(0.08, height, 0.08), mat(0x90caf9, 0.3, 0.2));
    building.position.set(Math.cos(angle) * radius, 0.2 + height / 2, Math.sin(angle) * radius);
    city.add(building);
  }
  group.add(city);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.02, 8, 48), new THREE.MeshStandardMaterial({ color: 0x00e5ff, emissive: 0x00e5ff, emissiveIntensity: 0.35, roughness: 0.2, metalness: 0.4 }));
  rim.position.set(0, 0.21, 0);
  rim.rotation.x = Math.PI / 2;
  group.add(rim);

  // The three approved displays (Alpine Village, Crystal Kingdom, intro text) -- static, no
  // prompt entry, no embedded generation.
  const desk = createCurvedWhiteExhibitionDesk();
  desk.position.set(0, 0, 2.6);
  group.add(desk);

  const alpineDisplay = createGlassMetalDisplayStructure('alpine-village');
  alpineDisplay.position.set(-2.4, 0, -1.5);
  alpineDisplay.rotation.y = Math.PI / 6;
  group.add(alpineDisplay);

  const crystalDisplay = createGlassMetalDisplayStructure('crystal-kingdom');
  crystalDisplay.position.set(2.4, 0, -1.5);
  crystalDisplay.rotation.y = -Math.PI / 6;
  group.add(crystalDisplay);

  const introPanel = createPanoramicDisplayPanel('intro-generation-text');
  introPanel.position.set(0, 0, -3.2);
  group.add(introPanel);
  introPanel.userData.text = INTRO_GENERATION_TEXT;

  let paused = false;
  const interactions = {
    pauseCity() {
      paused = true;
    },
    resumeCity() {
      paused = false;
    },
    resetCity() {
      city.rotation.y = 0;
      paused = false;
    },
    update(dt: number) {
      if (!paused) city.rotation.y += 0.4 * dt;
    },
  };

  const anchors = [
    { id: 'entrance', position: new THREE.Vector3(0, 0, 3), description: 'Possibility Lab entrance' },
    { id: 'city', position: new THREE.Vector3(0, 0, 0), description: 'Rotating miniature city' },
    { id: 'alpine-display', position: new THREE.Vector3(-2.4, 0, -1.5), description: 'Alpine Village display' },
    { id: 'crystal-display', position: new THREE.Vector3(2.4, 0, -1.5), description: 'Crystal Kingdom display' },
    { id: 'intro-panel', position: new THREE.Vector3(0, 0, -3.2), description: 'Possibility Lab introductory text' },
  ];

  return { group, interactions, anchors };
}
