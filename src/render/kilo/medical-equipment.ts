// Vendored UNMODIFIED from branch ux-sprint-1124 (commits da3aec3, bdb4220, b90f5a7), authored in this repository (MIT, Malak Bassam Abdulghani).
import * as THREE from "three";

export interface MedicalAssetMeta {
  id: string;
  category: string;
  dimensions: { w: number; d: number; h: number };
  clearance: number;
  roomTypes: string[];
}

export const MEDICAL_ASSET_META: MedicalAssetMeta[] = [
  { id: "exam_bed_adjustable", category: "medical.bed", dimensions: { w: 2.0, d: 0.9, h: 0.9 }, clearance: 1.2, roomTypes: ["examination"] },
  { id: "pediatric_bed", category: "medical.bed.pediatric", dimensions: { w: 1.5, d: 0.8, h: 0.7 }, clearance: 1.0, roomTypes: ["pediatric"] },
  { id: "medical_monitor", category: "medical.monitor", dimensions: { w: 0.5, d: 0.15, h: 0.35 }, clearance: 0.6, roomTypes: ["examination", "pediatric"] },
  { id: "iv_stand", category: "medical.iv", dimensions: { w: 0.6, d: 0.6, h: 1.8 }, clearance: 0.5, roomTypes: ["examination", "pediatric"] },
  { id: "medical_cabinet", category: "medical.storage", dimensions: { w: 1.2, d: 0.5, h: 1.8 }, clearance: 0.8, roomTypes: ["examination", "pediatric"] },
  { id: "exam_light", category: "medical.light", dimensions: { w: 0.4, d: 0.4, h: 1.2 }, clearance: 0.6, roomTypes: ["examination"] },
  { id: "play_equipment", category: "pediatric.play", dimensions: { w: 1.2, d: 1.2, h: 1.0 }, clearance: 1.5, roomTypes: ["pediatric", "play"] },
  { id: "family_seating", category: "furniture.seating.family", dimensions: { w: 1.6, d: 0.6, h: 0.8 }, clearance: 0.8, roomTypes: ["waiting", "reception"] },
  { id: "reception_desk", category: "furniture.desk.reception", dimensions: { w: 2.4, d: 0.7, h: 1.0 }, clearance: 1.2, roomTypes: ["reception"] },
  { id: "waiting_bench", category: "furniture.seating.bench", dimensions: { w: 1.8, d: 0.5, h: 0.45 }, clearance: 0.9, roomTypes: ["waiting"] },
  { id: "sensory_panel", category: "sensory.panel", dimensions: { w: 1.0, d: 0.08, h: 1.2 }, clearance: 0.6, roomTypes: ["sensory"] },
  { id: "accessible_counter", category: "accessibility.counter", dimensions: { w: 1.2, d: 0.6, h: 0.75 }, clearance: 1.5, roomTypes: ["reception", "kitchen"] },
  { id: "medical_storage", category: "medical.storage.cabinet", dimensions: { w: 0.9, d: 0.45, h: 1.6 }, clearance: 0.8, roomTypes: ["examination", "storage"] },
];

function mat(color: number, rough = 0.5, metal = 0.1): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
}

export function createExamBed(): THREE.Group {
  const g = new THREE.Group();
  const frame = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.15, 0.9), mat(0xc0c0c0, 0.4, 0.6));
  frame.position.set(0, 0.45, 0);
  g.add(frame);
  const mattress = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.12, 0.85), mat(0xe8e8e8, 0.9, 0.0));
  mattress.position.set(0, 0.58, 0);
  g.add(mattress);
  const legGeo = new THREE.CylinderGeometry(0.03, 0.03, 0.45, 8);
  for (const x of [-0.9, 0.9]) for (const z of [-0.4, 0.4]) {
    const leg = new THREE.Mesh(legGeo, mat(0x808080, 0.5, 0.7));
    leg.position.set(x, 0.225, z);
    g.add(leg);
  }
  return g;
}

export function createPediatricBed(): THREE.Group {
  const g = new THREE.Group();
  const frame = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.12, 0.8), mat(0x90caf9, 0.4, 0.5));
  frame.position.set(0, 0.4, 0);
  g.add(frame);
  const mattress = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.1, 0.75), mat(0xfff9c4, 0.9, 0.0));
  mattress.position.set(0, 0.5, 0);
  g.add(mattress);
  const railGeo = new THREE.BoxGeometry(1.5, 0.25, 0.04);
  for (const z of [-0.42, 0.42]) {
    const rail = new THREE.Mesh(railGeo, mat(0x90caf9, 0.4, 0.5));
    rail.position.set(0, 0.65, z);
    g.add(rail);
  }
  return g;
}

export function createMedicalMonitor(): THREE.Group {
  const g = new THREE.Group();
  const screen = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.35, 0.05), mat(0x1a1a1a, 0.3, 0.2));
  screen.position.set(0, 0.2, 0);
  g.add(screen);
  const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.0, 8), mat(0x808080, 0.5, 0.7));
  stand.position.set(0, -0.3, 0);
  g.add(stand);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.05, 16), mat(0x808080, 0.5, 0.7));
  base.position.set(0, -0.8, 0);
  g.add(base);
  return g;
}

export function createIVStand(): THREE.Group {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.8, 8), mat(0xc0c0c0, 0.4, 0.6));
  pole.position.set(0, 0.9, 0);
  g.add(pole);
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.05, 0.6), mat(0x808080, 0.5, 0.7));
  base.position.set(0, 0.025, 0);
  g.add(base);
  const hook = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.015, 8, 16), mat(0xc0c0c0, 0.4, 0.6));
  hook.position.set(0, 1.8, 0);
  hook.rotation.x = Math.PI / 2;
  g.add(hook);
  return g;
}

export function createMedicalCabinet(): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.8, 0.5), mat(0xffffff, 0.6, 0.1));
  body.position.set(0, 0.9, 0);
  g.add(body);
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.7, 0.02), mat(0xd0d0d0, 0.4, 0.2));
  door.position.set(0, 0.9, 0.26);
  g.add(door);
  return g;
}

export function createExamLight(): THREE.Group {
  const g = new THREE.Group();
  const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.1, 16), mat(0xffffff, 0.3, 0.1));
  lamp.position.set(0, 1.1, 0);
  g.add(lamp);
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.0, 8), mat(0x808080, 0.5, 0.7));
  arm.position.set(0, 0.6, 0);
  g.add(arm);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.05, 16), mat(0x808080, 0.5, 0.7));
  base.position.set(0, 0.025, 0);
  g.add(base);
  return g;
}

export function createPlayEquipment(): THREE.Group {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.1, 1.2), mat(0xffb74d, 0.6, 0.1));
  base.position.set(0, 0.05, 0);
  g.add(base);
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.0, 8), mat(0x4fc3f7, 0.5, 0.3));
  post.position.set(0, 0.55, 0);
  g.add(post);
  return g;
}

export function createFamilySeating(): THREE.Group {
  const g = new THREE.Group();
  const seat = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.1, 0.6), mat(0x81c784, 0.7, 0.1));
  seat.position.set(0, 0.4, 0);
  g.add(seat);
  const back = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.6, 0.08), mat(0x81c784, 0.7, 0.1));
  back.position.set(0, 0.7, -0.26);
  g.add(back);
  return g;
}

export function createReceptionDesk(): THREE.Group {
  const g = new THREE.Group();
  const top = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.08, 0.7), mat(0xffffff, 0.5, 0.2));
  top.position.set(0, 1.0, 0);
  g.add(top);
  const body = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.9, 0.7), mat(0xe0e0e0, 0.6, 0.1));
  body.position.set(0, 0.5, 0);
  g.add(body);
  return g;
}

export function createWaitingBench(): THREE.Group {
  const g = new THREE.Group();
  const seat = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.08, 0.5), mat(0x90a4ae, 0.6, 0.2));
  seat.position.set(0, 0.45, 0);
  g.add(seat);
  const leg = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.4, 0.05), mat(0x78909c, 0.5, 0.3));
  leg.position.set(0, 0.2, 0);
  g.add(leg);
  return g;
}

export function createSensoryPanel(): THREE.Group {
  const g = new THREE.Group();
  const panel = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.2, 0.08), mat(0xce93d8, 0.6, 0.1));
  panel.position.set(0, 0.6, 0);
  g.add(panel);
  return g;
}

export function createAccessibleCounter(): THREE.Group {
  const g = new THREE.Group();
  const top = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.06, 0.6), mat(0xffffff, 0.5, 0.2));
  top.position.set(0, 0.75, 0);
  g.add(top);
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.7, 0.6), mat(0xe0e0e0, 0.6, 0.1));
  body.position.set(0, 0.35, 0);
  g.add(body);
  return g;
}

export function createMedicalStorage(): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.6, 0.45), mat(0xffffff, 0.6, 0.1));
  body.position.set(0, 0.8, 0);
  g.add(body);
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.5, 0.02), mat(0xd0d0d0, 0.4, 0.2));
  door.position.set(0, 0.8, 0.23);
  g.add(door);
  return g;
}
