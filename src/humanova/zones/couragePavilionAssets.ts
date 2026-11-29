/**
 * Procedural Courage Pavilion props (child-friendly cabinet, play set, sensory seating/lighting,
 * tactile wall). Ported unchanged from Kilo's ux-sprint-1124 (src/render/courage-pavilion.ts,
 * commit a80adcf) -- self-contained three.js geometry, no GLB dependency.
 */
import * as THREE from 'three';

export interface CourageAssetMeta {
  id: string;
  category: string;
  dimensions: { w: number; d: number; h: number };
  clearance: number;
  roomTypes: string[];
  interaction?: string;
}

export const COURAGE_ASSET_META: CourageAssetMeta[] = [
  { id: 'child_friendly_cabinet', category: 'medical.storage.child', dimensions: { w: 1.0, d: 0.45, h: 1.2 }, clearance: 0.7, roomTypes: ['examination', 'pediatric'] },
  { id: 'educational_toy_set', category: 'pediatric.play.educational', dimensions: { w: 0.6, d: 0.4, h: 0.3 }, clearance: 0.5, roomTypes: ['pediatric', 'play'] },
  { id: 'patient_bedside_table', category: 'furniture.table.bedside', dimensions: { w: 0.5, d: 0.4, h: 0.75 }, clearance: 0.5, roomTypes: ['pediatric', 'examination'] },
  { id: 'soft_sensory_seating', category: 'sensory.seating', dimensions: { w: 0.9, d: 0.8, h: 0.45 }, clearance: 0.6, roomTypes: ['sensory'] },
  { id: 'calming_light_panel', category: 'sensory.lighting', dimensions: { w: 1.2, d: 0.08, h: 0.8 }, clearance: 0.4, roomTypes: ['sensory'], interaction: 'lighting' },
  { id: 'tactile_wall_panel', category: 'sensory.tactile', dimensions: { w: 1.0, d: 0.06, h: 1.2 }, clearance: 0.3, roomTypes: ['sensory'] },
  { id: 'low_stimulation_furnishing', category: 'sensory.furniture', dimensions: { w: 1.2, d: 0.6, h: 0.4 }, clearance: 0.8, roomTypes: ['sensory'] },
  { id: 'interactive_play_board', category: 'pediatric.play.interactive', dimensions: { w: 0.8, d: 0.08, h: 0.6 }, clearance: 0.4, roomTypes: ['pediatric', 'play'], interaction: 'play' },
];

function mat(color: number, rough: number, metal: number): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color: color, roughness: rough, metalness: metal });
}

export function createChildFriendlyCabinet(): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.2, 0.45), mat(0xfff3e0, 0.5, 0.05));
  body.position.set(0, 0.6, 0);
  g.add(body);
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.1, 0.03), mat(0xffe0b2, 0.4, 0.05));
  door.position.set(0, 0.6, 0.24);
  g.add(door);
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.12, 8), mat(0x90a4ae, 0.3, 0.4));
  handle.rotation.z = Math.PI / 2;
  handle.position.set(0.35, 0.6, 0.26);
  g.add(handle);
  const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.02, 0.4), mat(0xfff8e1, 0.6, 0.05));
  shelf.position.set(0, 0.85, 0);
  g.add(shelf);
  return g;
}

export function createEducationalToySet(): THREE.Group {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.05, 0.4), mat(0xfff9c4, 0.6, 0.05));
  base.position.set(0, 0.025, 0);
  g.add(base);
  const blockGeo = new THREE.BoxGeometry(0.08, 0.08, 0.08);
  const colors = [0xef5350, 0x42a5f5, 0x66bb6a, 0xffca28];
  for (let i = 0; i < 8; i++) {
    const c = colors[i % colors.length];
    const block = new THREE.Mesh(blockGeo, mat(c === undefined ? 0xef5350 : c, 0.5, 0.05));
    block.position.set((i % 4) * 0.12 - 0.18, 0.09, Math.floor(i / 4) * 0.12 - 0.06);
    g.add(block);
  }
  const puzzle = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.02, 12), mat(0x9575cd, 0.5, 0.05));
  puzzle.position.set(0.2, 0.07, 0.12);
  g.add(puzzle);
  return g;
}

export function createPatientBedsideTable(): THREE.Group {
  const g = new THREE.Group();
  const top = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.03, 0.4), mat(0xffffff, 0.5, 0.05));
  top.position.set(0, 0.72, 0);
  g.add(top);
  const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.7, 8), mat(0x90a4ae, 0.4, 0.5));
  leg.position.set(0, 0.35, 0);
  g.add(leg);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.03, 16), mat(0x90a4ae, 0.4, 0.5));
  base.position.set(0, 0.015, 0);
  g.add(base);
  const drawer = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.35), mat(0xfff3e0, 0.5, 0.05));
  drawer.position.set(0, 0.63, 0);
  g.add(drawer);
  return g;
}

export function createSoftSensorySeating(): THREE.Group {
  const g = new THREE.Group();
  const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.45, 0.3, 24), mat(0xce93d8, 0.85, 0.0));
  seat.position.set(0, 0.15, 0);
  g.add(seat);
  const back = new THREE.Mesh(new THREE.SphereGeometry(0.35, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), mat(0xba68c8, 0.85, 0.0));
  back.position.set(0, 0.35, -0.1);
  g.add(back);
  return g;
}

export function createCalmingLightPanel(): THREE.Group {
  const g = new THREE.Group();
  const panel = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.8, 0.06), mat(0xe1f5fe, 0.2, 0.05));
  panel.position.set(0, 0.4, 0);
  panel.name = 'lightPanel';
  g.add(panel);
  const frame = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.88, 0.08), mat(0xb0bec5, 0.4, 0.2));
  frame.position.set(0, 0.4, -0.02);
  g.add(frame);
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.7), new THREE.MeshBasicMaterial({ color: 0x80deea, transparent: true, opacity: 0.35 }));
  glow.position.set(0, 0.4, 0.04);
  glow.name = 'glow';
  g.add(glow);
  g.userData.intensity = 0.35;
  g.userData.color = 0x80deea;
  return g;
}

export function createTactileWallPanel(): THREE.Group {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.2, 0.06), mat(0xfff3e0, 0.7, 0.02));
  base.position.set(0, 0.6, 0);
  g.add(base);
  const bumpGeo = new THREE.SphereGeometry(0.03, 8, 8);
  for (let i = 0; i < 30; i++) {
    const bump = new THREE.Mesh(bumpGeo, mat(0xffcc80, 0.6, 0.02));
    bump.position.set((Math.random() - 0.5) * 0.85, Math.random() * 1.0 + 0.1, 0.04);
    g.add(bump);
  }
  return g;
}

export function createLowStimulationFurnishing(): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.4, 0.6), mat(0xd7ccc8, 0.85, 0.0));
  body.position.set(0, 0.2, 0);
  g.add(body);
  const cushion = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.12, 0.55), mat(0xbcaaa4, 0.9, 0.0));
  cushion.position.set(0, 0.46, 0);
  g.add(cushion);
  return g;
}

export function createInteractivePlayBoard(): THREE.Group {
  const g = new THREE.Group();
  const board = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.6, 0.05), mat(0xfff9c4, 0.6, 0.02));
  board.position.set(0, 0.3, 0);
  g.add(board);
  const spinner = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.02, 16), mat(0x42a5f5, 0.4, 0.1));
  spinner.position.set(-0.2, 0.3, 0.04);
  spinner.name = 'spinner';
  g.add(spinner);
  const slider = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.04, 0.04), mat(0x66bb6a, 0.4, 0.1));
  slider.position.set(0.2, 0.3, 0.04);
  slider.name = 'slider';
  g.add(slider);
  g.userData.playState = 0;
  return g;
}

export class AdjustableExamBedController {
  private group: THREE.Group;
  constructor(group: THREE.Group) {
    this.group = group;
  }
  setHeight(height: number): void {
    const clamped = Math.max(0.4, Math.min(0.75, height));
    this.group.position.y = clamped - 0.5;
  }
  reset(): void {
    this.group.position.y = 0;
  }
}

export class AdjustableExamLightController {
  private group: THREE.Group;
  constructor(group: THREE.Group) {
    this.group = group;
  }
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

export class SensoryLightingController {
  private group: THREE.Group;
  constructor(group: THREE.Group) {
    this.group = group;
  }
  setIntensity(intensity: number): void {
    const panel = this.group.getObjectByName('lightPanel') as THREE.Mesh | null;
    const glow = this.group.getObjectByName('glow') as THREE.Mesh | null;
    const value = Math.max(0, Math.min(1, intensity));
    if (panel && panel.material instanceof THREE.MeshStandardMaterial) {
      panel.material.emissiveIntensity = value;
    }
    if (glow && glow.material instanceof THREE.MeshBasicMaterial) {
      glow.material.opacity = value * 0.5;
    }
    this.group.userData.intensity = value;
  }
  setColor(color: number): void {
    const glow = this.group.getObjectByName('glow') as THREE.Mesh | null;
    if (glow && glow.material instanceof THREE.MeshBasicMaterial) {
      glow.material.color.set(color);
    }
    this.group.userData.color = color;
  }
  reset(): void {
    this.setIntensity(0.35);
    this.setColor(0x80deea);
  }
}

export class InteractivePlayController {
  private group: THREE.Group;
  constructor(group: THREE.Group) {
    this.group = group;
  }
  advance(): void {
    const spinner = this.group.getObjectByName('spinner');
    if (spinner) spinner.rotation.z += Math.PI / 4;
    const slider = this.group.getObjectByName('slider');
    if (slider) slider.position.x = slider.position.x > 0.2 ? -0.2 : 0.2;
    this.group.userData.playState = (this.group.userData.playState ?? 0) + 1;
  }
  reset(): void {
    const spinner = this.group.getObjectByName('spinner');
    if (spinner) spinner.rotation.z = 0;
    const slider = this.group.getObjectByName('slider');
    if (slider) slider.position.x = 0.2;
    this.group.userData.playState = 0;
  }
}
