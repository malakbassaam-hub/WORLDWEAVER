/**
 * Procedural reception/entrance props (signage, glass doors, planters, lounge seating).
 * Ported unchanged from Kilo's `ux-sprint-1124` (`src/render/reception-exterior.ts`, commit
 * `a80adcf`) — self-contained three.js geometry, no GLB dependency.
 */
import * as THREE from 'three';

export interface ReceptionExteriorAssetMeta {
  id: string;
  category: string;
  dimensions: { w: number; d: number; h: number };
  clearance: number;
  roomTypes: string[];
  interaction?: string;
}

export const RECEPTION_EXTERIOR_ASSET_META: ReceptionExteriorAssetMeta[] = [
  { id: 'elegant_reception_desk', category: 'reception.desk', dimensions: { w: 2.6, d: 0.8, h: 1.0 }, clearance: 1.2, roomTypes: ['reception'] },
  { id: 'premium_lounge_seating', category: 'furniture.seating.lounge', dimensions: { w: 1.8, d: 0.85, h: 0.8 }, clearance: 0.9, roomTypes: ['lobby'] },
  { id: 'decorative_planter', category: 'exterior.planter', dimensions: { w: 0.8, d: 0.8, h: 0.9 }, clearance: 0.6, roomTypes: ['lobby', 'exterior'] },
  { id: 'entrance_glass_doors', category: 'door.entrance.glass', dimensions: { w: 2.4, d: 0.15, h: 2.3 }, clearance: 1.5, roomTypes: ['lobby'], interaction: 'auto-open' },
  { id: 'humanova_signage', category: 'signage.brand', dimensions: { w: 3.0, d: 0.12, h: 0.8 }, clearance: 0.6, roomTypes: ['lobby', 'exterior'] },
  { id: 'directional_signage', category: 'signage.wayfinding', dimensions: { w: 0.6, d: 0.08, h: 1.5 }, clearance: 0.5, roomTypes: ['lobby', 'gallery'] },
  { id: 'architectural_light', category: 'lighting.architectural', dimensions: { w: 0.3, d: 0.3, h: 0.6 }, clearance: 0.4, roomTypes: ['lobby', 'gallery', 'exterior'] },
  { id: 'minimalist_sculpture', category: 'exterior.sculpture', dimensions: { w: 1.0, d: 1.0, h: 1.8 }, clearance: 1.2, roomTypes: ['lobby', 'exterior'] },
  { id: 'exterior_plaza_furniture', category: 'exterior.furniture', dimensions: { w: 1.6, d: 0.7, h: 0.45 }, clearance: 0.8, roomTypes: ['exterior'] },
];

function mat(color: number, rough = 0.5, metal = 0.1): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
}

export function createElegantReceptionDesk(): THREE.Group {
  const g = new THREE.Group();
  const top = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.08, 0.8), mat(0xf5f5dc, 0.35, 0.1));
  top.position.set(0, 1.0, 0);
  g.add(top);
  const body = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.9, 0.75), mat(0xe8e0d0, 0.5, 0.05));
  body.position.set(0, 0.45, 0);
  g.add(body);
  const accent = new THREE.Mesh(new THREE.BoxGeometry(2.62, 0.03, 0.82), new THREE.MeshStandardMaterial({ color: 0xc9a227, emissive: 0xc9a227, emissiveIntensity: 0.25, roughness: 0.3, metalness: 0.6 }));
  accent.position.set(0, 1.04, 0);
  g.add(accent);
  const knee = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.6, 0.1), mat(0xd7ccc8, 0.5, 0.05));
  knee.position.set(0, 0.3, -0.33);
  g.add(knee);
  return g;
}

export function createPremiumLoungeSeating(): THREE.Group {
  const g = new THREE.Group();
  const seat = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.15, 0.85), mat(0xd7ccc8, 0.75, 0.05));
  seat.position.set(0, 0.4, 0);
  g.add(seat);
  const back = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.7, 0.12), mat(0xd7ccc8, 0.75, 0.05));
  back.position.set(0, 0.8, -0.36);
  back.rotation.x = -0.12;
  g.add(back);
  const armL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.25, 0.85), mat(0xc9a227, 0.4, 0.3));
  armL.position.set(-0.85, 0.55, 0);
  g.add(armL);
  const armR = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.25, 0.85), mat(0xc9a227, 0.4, 0.3));
  armR.position.set(0.85, 0.55, 0);
  g.add(armR);
  for (const x of [-0.7, 0.7]) for (const z of [-0.3, 0.3]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.38, 8), mat(0x8d6e63, 0.6, 0.1));
    leg.position.set(x, 0.19, z);
    g.add(leg);
  }
  return g;
}

export function createDecorativePlanter(): THREE.Group {
  const g = new THREE.Group();
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.3, 0.45, 16), mat(0xe0d7c6, 0.6, 0.05));
  pot.position.set(0, 0.225, 0);
  g.add(pot);
  const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.05, 16), mat(0x5d4037, 0.9, 0.0));
  soil.position.set(0, 0.42, 0);
  g.add(soil);
  const foliage = new THREE.Mesh(new THREE.SphereGeometry(0.45, 12, 12), mat(0x66bb6a, 0.8, 0.0));
  foliage.position.set(0, 0.8, 0);
  g.add(foliage);
  const accent = new THREE.Mesh(new THREE.SphereGeometry(0.25, 10, 10), mat(0x81c784, 0.8, 0.0));
  accent.position.set(0.2, 0.95, 0.1);
  g.add(accent);
  return g;
}

export function createEntranceGlassDoors(): THREE.Group {
  const g = new THREE.Group();
  const frameL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.3, 0.15), mat(0xc9a227, 0.3, 0.6));
  frameL.position.set(-1.2, 1.15, 0);
  g.add(frameL);
  const frameR = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.3, 0.15), mat(0xc9a227, 0.3, 0.6));
  frameR.position.set(1.2, 1.15, 0);
  g.add(frameR);
  const header = new THREE.Mesh(new THREE.BoxGeometry(2.52, 0.15, 0.15), mat(0xc9a227, 0.3, 0.6));
  header.position.set(0, 2.225, 0);
  g.add(header);
  const doorL = new THREE.Mesh(
    new THREE.BoxGeometry(1.18, 2.05, 0.04),
    new THREE.MeshPhysicalMaterial({ color: 0xffffff, transmission: 0.85, roughness: 0.05, metalness: 0.0, transparent: true, opacity: 0.35 }),
  );
  doorL.position.set(-0.6, 1.025, 0);
  doorL.name = 'doorLeft';
  g.add(doorL);
  const doorR = new THREE.Mesh(
    new THREE.BoxGeometry(1.18, 2.05, 0.04),
    new THREE.MeshPhysicalMaterial({ color: 0xffffff, transmission: 0.85, roughness: 0.05, metalness: 0.0, transparent: true, opacity: 0.35 }),
  );
  doorR.position.set(0.6, 1.025, 0);
  doorR.name = 'doorRight';
  g.add(doorR);
  const handleL = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.15, 8), mat(0xc0c0c0, 0.3, 0.6));
  handleL.rotation.z = Math.PI / 2;
  handleL.position.set(-0.1, 1.0, 0.03);
  g.add(handleL);
  const handleR = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.15, 8), mat(0xc0c0c0, 0.3, 0.6));
  handleR.rotation.z = Math.PI / 2;
  handleR.position.set(0.1, 1.0, 0.03);
  g.add(handleR);
  g.userData.open = false;
  return g;
}

export function createHumanovaSignage(): THREE.Group {
  const g = new THREE.Group();
  const panel = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.8, 0.12), mat(0x1a237e, 0.3, 0.4));
  panel.position.set(0, 0.4, 0);
  g.add(panel);
  const text = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.35), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.6, roughness: 0.2, metalness: 0.1 }));
  text.position.set(0, 0.5, 0.07);
  g.add(text);
  const tagline = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.18), new THREE.MeshStandardMaterial({ color: 0xc9a227, emissive: 0xc9a227, emissiveIntensity: 0.35, roughness: 0.3, metalness: 0.2 }));
  tagline.position.set(0, 0.22, 0.07);
  g.add(tagline);
  const postL = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.8, 8), mat(0xc9a227, 0.3, 0.6));
  postL.position.set(-1.4, 0.4, 0);
  g.add(postL);
  const postR = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.8, 8), mat(0xc9a227, 0.3, 0.6));
  postR.position.set(1.4, 0.4, 0);
  g.add(postR);
  return g;
}

export function createDirectionalSignage(): THREE.Group {
  const g = new THREE.Group();
  const panel = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.5, 0.08), mat(0xffffff, 0.4, 0.1));
  panel.position.set(0, 0.75, 0);
  g.add(panel);
  const header = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.18, 0.09), mat(0x1976d2, 0.4, 0.2));
  header.position.set(0, 1.42, 0);
  g.add(header);
  const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.15, 8), mat(0xc9a227, 0.3, 0.6));
  arrow.rotation.x = Math.PI / 2;
  arrow.position.set(0, 0.9, 0.05);
  g.add(arrow);
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.4, 8), mat(0x90a4ae, 0.4, 0.5));
  post.position.set(0, 0.7, 0);
  g.add(post);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.05, 12), mat(0x90a4ae, 0.4, 0.5));
  base.position.set(0, 0.025, 0);
  g.add(base);
  return g;
}

export function createArchitecturalLight(): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.15, 12), mat(0xf5f5dc, 0.3, 0.2));
  body.position.set(0, 0.5, 0);
  g.add(body);
  const glow = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.05, 12), new THREE.MeshStandardMaterial({ color: 0xfff3e0, emissive: 0xffe0b2, emissiveIntensity: 0.8, roughness: 0.2, metalness: 0.1 }));
  glow.position.set(0, 0.42, 0);
  g.add(glow);
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.4, 8), mat(0xc9a227, 0.3, 0.6));
  arm.position.set(0, 0.2, 0);
  g.add(arm);
  return g;
}

export function createMinimalistSculpture(): THREE.Group {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.4, 0.15, 16), mat(0xe0d7c6, 0.5, 0.1));
  base.position.set(0, 0.075, 0);
  g.add(base);
  const form = new THREE.Mesh(new THREE.TorusKnotGeometry(0.35, 0.08, 64, 12), mat(0xc9a227, 0.3, 0.6));
  form.position.set(0, 0.8, 0);
  g.add(form);
  return g;
}

export function createExteriorPlazaFurniture(): THREE.Group {
  const g = new THREE.Group();
  const top = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.08, 0.7), mat(0xe0d7c6, 0.5, 0.1));
  top.position.set(0, 0.45, 0);
  g.add(top);
  const leg = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.4, 0.08), mat(0x8d6e63, 0.6, 0.1));
  leg.position.set(0, 0.2, 0);
  g.add(leg);
  for (const x of [-0.7, 0.7]) {
    const planter = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.35, 0.25), mat(0x5d4037, 0.7, 0.1));
    planter.position.set(x, 0.175, 0.3);
    g.add(planter);
  }
  return g;
}

export class EntranceDoorController {
  constructor(private group: THREE.Group) {}
  toggle(): void {
    const left = this.group.getObjectByName('doorLeft');
    const right = this.group.getObjectByName('doorRight');
    const open = this.group.userData.open === true;
    if (left) left.position.x = open ? -0.6 : -1.0;
    if (right) right.position.x = open ? 0.6 : 1.0;
    this.group.userData.open = !open;
  }
  reset(): void {
    const left = this.group.getObjectByName('doorLeft');
    const right = this.group.getObjectByName('doorRight');
    if (left) left.position.x = -0.6;
    if (right) right.position.x = 0.6;
    this.group.userData.open = false;
  }
}

export class ReceptionWayfindingController {
  constructor(private group: THREE.Group) {}
  highlight(): void {
    this.group.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh && mesh.material instanceof THREE.MeshStandardMaterial) {
        mesh.material.emissiveIntensity = Math.min(1, mesh.material.emissiveIntensity + 0.3);
      }
    });
  }
  reset(): void {
    this.group.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh && mesh.material instanceof THREE.MeshStandardMaterial) {
        mesh.material.emissiveIntensity = 0;
      }
    });
  }
}
