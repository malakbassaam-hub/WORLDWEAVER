/**
 * Procedural Discovery Gateway props (Egyptian and space-exploration exhibit pieces, display
 * cases, interactive panels). Ported unchanged from Kilo's `ux-sprint-1124`
 * (`src/render/discovery-gateway.ts`, commit `a80adcf`) — self-contained three.js geometry.
 *
 * "Egyptian content is conceptual, not verified historical reconstruction." (Kilo's own note,
 * `docs/handoff/humanova-integration-manifest.json`).
 */
import * as THREE from 'three';

export interface DiscoveryAssetMeta {
  id: string;
  category: string;
  dimensions: { w: number; d: number; h: number };
  clearance: number;
  roomTypes: string[];
  interaction?: string;
}

export const DISCOVERY_ASSET_META: DiscoveryAssetMeta[] = [
  { id: 'egyptian_statue', category: 'museum.sculpture.egyptian', dimensions: { w: 0.7, d: 0.5, h: 1.7 }, clearance: 1.2, roomTypes: ['gallery'] },
  { id: 'decorated_column', category: 'museum.architecture.column', dimensions: { w: 0.5, d: 0.5, h: 2.4 }, clearance: 0.8, roomTypes: ['gallery'] },
  { id: 'ceremonial_artifact', category: 'museum.artifact.ceremonial', dimensions: { w: 0.35, d: 0.35, h: 0.55 }, clearance: 0.5, roomTypes: ['gallery'] },
  { id: 'premium_display_case', category: 'museum.display.premium', dimensions: { w: 1.3, d: 0.7, h: 1.1 }, clearance: 1.3, roomTypes: ['gallery'] },
  { id: 'educational_panel', category: 'museum.education', dimensions: { w: 0.9, d: 0.08, h: 1.4 }, clearance: 0.6, roomTypes: ['gallery'] },
  { id: 'astronaut_model', category: 'museum.exhibit.space', dimensions: { w: 0.6, d: 0.4, h: 1.8 }, clearance: 1.0, roomTypes: ['gallery'] },
  { id: 'planetary_display', category: 'museum.exhibit.planet', dimensions: { w: 0.8, d: 0.8, h: 1.2 }, clearance: 1.0, roomTypes: ['gallery'], interaction: 'rotation' },
  { id: 'satellite_model', category: 'museum.exhibit.satellite', dimensions: { w: 1.2, d: 0.8, h: 0.9 }, clearance: 1.2, roomTypes: ['gallery'] },
  { id: 'educational_display', category: 'museum.education.interactive', dimensions: { w: 1.0, d: 0.4, h: 1.3 }, clearance: 0.8, roomTypes: ['gallery'], interaction: 'selection' },
];

function mat(color: number, rough = 0.5, metal = 0.1): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
}

export function createEgyptianStatue(): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 1.0, 12), mat(0xd7ccc8, 0.7, 0.05));
  body.position.set(0, 0.5, 0);
  g.add(body);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.32, 0.25), mat(0xd7ccc8, 0.7, 0.05));
  head.position.set(0, 1.16, 0);
  g.add(head);
  const headdress = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.18, 0.3), mat(0x8d6e63, 0.6, 0.1));
  headdress.position.set(0, 1.36, 0);
  g.add(headdress);
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.12, 0.4), mat(0x8d6e63, 0.6, 0.1));
  base.position.set(0, 0.06, 0);
  g.add(base);
  g.userData.rotatable = true;
  return g;
}

export function createDecoratedColumn(): THREE.Group {
  const g = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 2.0, 16), mat(0xe0d7c6, 0.7, 0.05));
  shaft.position.set(0, 1.0, 0);
  g.add(shaft);
  for (let i = 0; i < 6; i++) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.015, 6, 24), mat(0x8d6e63, 0.6, 0.1));
    band.position.set(0, 0.25 + i * 0.3, 0);
    band.rotation.x = Math.PI / 2;
    g.add(band);
  }
  const capital = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.2, 0.55), mat(0x8d6e63, 0.6, 0.1));
  capital.position.set(0, 2.1, 0);
  g.add(capital);
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.15, 0.55), mat(0x8d6e63, 0.6, 0.1));
  base.position.set(0, 0.075, 0);
  g.add(base);
  return g;
}

export function createCeremonialArtifact(): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 0.45, 8), mat(0xd7ccc8, 0.7, 0.1));
  body.position.set(0, 0.225, 0);
  g.add(body);
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.12, 0.08, 8), mat(0x8d6e63, 0.6, 0.1));
  lid.position.set(0, 0.5, 0);
  g.add(lid);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.01, 6, 12), mat(0xc0a060, 0.4, 0.6));
  handle.position.set(0, 0.55, 0);
  handle.rotation.x = Math.PI / 2;
  g.add(handle);
  g.userData.rotatable = true;
  return g;
}

export function createPremiumDisplayCase(): THREE.Group {
  const g = new THREE.Group();
  const glass = new THREE.Mesh(
    new THREE.BoxGeometry(1.3, 1.0, 0.7),
    new THREE.MeshPhysicalMaterial({ color: 0xffffff, transmission: 0.92, roughness: 0.08, metalness: 0.0, transparent: true, opacity: 0.28 }),
  );
  glass.position.set(0, 0.55, 0);
  g.add(glass);
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.12, 0.75), mat(0x263238, 0.4, 0.5));
  base.position.set(0, 0.06, 0);
  g.add(base);
  const top = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.06, 0.75), mat(0x263238, 0.4, 0.5));
  top.position.set(0, 1.07, 0);
  g.add(top);
  const light = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.55), new THREE.MeshBasicMaterial({ color: 0xfff8e1, transparent: true, opacity: 0.18 }));
  light.position.set(0, 1.02, 0);
  light.rotation.x = -Math.PI / 2;
  g.add(light);
  return g;
}

export function createEducationalPanel(): THREE.Group {
  const g = new THREE.Group();
  const panel = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.4, 0.06), mat(0xffffff, 0.35, 0.1));
  panel.position.set(0, 0.7, 0);
  panel.name = 'panel';
  g.add(panel);
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.96, 1.46, 0.08), mat(0x37474f, 0.4, 0.4));
  frame.position.set(0, 0.7, -0.02);
  g.add(frame);
  const title = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.15), mat(0x1976d2, 0.5, 0.1));
  title.position.set(0, 1.25, 0.04);
  g.add(title);
  const text = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.8), mat(0xf5f5f5, 0.9, 0.0));
  text.position.set(0, 0.7, 0.04);
  g.add(text);
  g.userData.active = true;
  return g;
}

export function createAstronautModel(): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 0.9, 12), mat(0xffffff, 0.35, 0.05));
  body.position.set(0, 0.9, 0);
  g.add(body);
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 16), new THREE.MeshPhysicalMaterial({ color: 0xffffff, transmission: 0.7, roughness: 0.1, metalness: 0.0, transparent: true, opacity: 0.5 }));
  helmet.position.set(0, 1.45, 0);
  g.add(helmet);
  const visor = new THREE.Mesh(new THREE.SphereGeometry(0.18, 16, 16, 0, Math.PI * 2, 0, Math.PI / 2), mat(0x90caf9, 0.15, 0.2));
  visor.position.set(0, 1.45, 0.08);
  g.add(visor);
  const legL = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 0.7, 10), mat(0xffffff, 0.35, 0.05));
  legL.position.set(-0.12, 0.35, 0);
  g.add(legL);
  const legR = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 0.7, 10), mat(0xffffff, 0.35, 0.05));
  legR.position.set(0.12, 0.35, 0);
  g.add(legR);
  const armL = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.6, 8), mat(0xffffff, 0.35, 0.05));
  armL.position.set(-0.3, 0.95, 0);
  armL.rotation.z = 0.3;
  g.add(armL);
  const armR = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.6, 8), mat(0xffffff, 0.35, 0.05));
  armR.position.set(0.3, 0.95, 0);
  armR.rotation.z = -0.3;
  g.add(armR);
  const backpack = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.45, 0.18), mat(0xb0bec5, 0.5, 0.2));
  backpack.position.set(0, 0.95, -0.22);
  g.add(backpack);
  return g;
}

export function createPlanetaryDisplay(): THREE.Group {
  const g = new THREE.Group();
  const planet = new THREE.Mesh(new THREE.SphereGeometry(0.35, 24, 24), mat(0x1976d2, 0.4, 0.1));
  planet.position.set(0, 0.8, 0);
  planet.name = 'planet';
  g.add(planet);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.02, 6, 32), mat(0xffca28, 0.4, 0.2));
  ring.position.set(0, 0.8, 0);
  ring.rotation.x = Math.PI / 3;
  g.add(ring);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.3, 0.15, 16), mat(0x424242, 0.5, 0.4));
  base.position.set(0, 0.075, 0);
  g.add(base);
  g.userData.rotationSpeed = 0.5;
  return g;
}

export function createSatelliteModel(): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.5), mat(0xb0bec5, 0.3, 0.4));
  body.position.set(0, 0.7, 0);
  g.add(body);
  const panelL = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.02, 0.25), mat(0x1976d2, 0.2, 0.3));
  panelL.position.set(-0.45, 0.7, 0);
  g.add(panelL);
  const panelR = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.02, 0.25), mat(0x1976d2, 0.2, 0.3));
  panelR.position.set(0.45, 0.7, 0);
  g.add(panelR);
  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.4, 6), mat(0xc0c0c0, 0.3, 0.6));
  antenna.position.set(0, 1.0, 0);
  g.add(antenna);
  const dish = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat(0xc0c0c0, 0.3, 0.6));
  dish.position.set(0, 1.2, 0);
  g.add(dish);
  return g;
}

export function createEducationalDisplay(): THREE.Group {
  const g = new THREE.Group();
  const screen = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.7, 0.06), mat(0x263238, 0.2, 0.3));
  screen.position.set(0, 1.0, 0);
  screen.name = 'screen';
  g.add(screen);
  const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.9, 8), mat(0x424242, 0.5, 0.4));
  stand.position.set(0, 0.45, 0);
  g.add(stand);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.08, 12), mat(0x424242, 0.5, 0.4));
  base.position.set(0, 0.04, 0);
  g.add(base);
  const content = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.55), mat(0x81d4fa, 0.2, 0.1));
  content.position.set(0, 1.0, 0.04);
  g.add(content);
  g.userData.selected = false;
  return g;
}

export class ArtifactInspectionController {
  constructor(private group: THREE.Group) {}
  rotate(delta: number): void {
    this.group.rotation.y += delta;
  }
  reset(): void {
    this.group.rotation.y = 0;
  }
}

export class EducationalPanelController {
  constructor(private group: THREE.Group) {}
  setActive(active: boolean): void {
    const panel = this.group.getObjectByName('panel');
    if (panel && panel instanceof THREE.Mesh && panel.material instanceof THREE.MeshStandardMaterial) {
      panel.material.emissive.set(active ? 0x1976d2 : 0x000000);
      panel.material.emissiveIntensity = active ? 0.3 : 0;
    }
    this.group.userData.active = active;
  }
  reset(): void {
    this.setActive(true);
  }
}

export class PlanetaryDisplayController {
  constructor(private group: THREE.Group) {}
  rotate(delta: number): void {
    const planet = this.group.getObjectByName('planet');
    if (planet) planet.rotation.y += delta;
  }
  reset(): void {
    const planet = this.group.getObjectByName('planet');
    if (planet) planet.rotation.y = 0;
  }
}

export class ExhibitLightingController {
  constructor(private group: THREE.Group) {}
  setIntensity(intensity: number): void {
    this.group.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh && mesh.material instanceof THREE.MeshStandardMaterial) {
        mesh.material.emissiveIntensity = Math.max(0, Math.min(2, intensity));
      }
    });
  }
  reset(): void {
    this.setIntensity(1);
  }
}
