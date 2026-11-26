// Vendored UNMODIFIED from branch ux-sprint-1124 (commits da3aec3, bdb4220, b90f5a7), authored in this repository (MIT, Malak Bassam Abdulghani).
import * as THREE from "three";

export interface MuseumAssetMeta {
  id: string;
  category: string;
  dimensions: { w: number; d: number; h: number };
  clearance: number;
  roomTypes: string[];
}

export const MUSEUM_ASSET_META: MuseumAssetMeta[] = [
  { id: "exhibition_pedestal", category: "museum.pedestal", dimensions: { w: 0.6, d: 0.6, h: 1.0 }, clearance: 1.0, roomTypes: ["gallery"] },
  { id: "glass_display_case", category: "museum.display", dimensions: { w: 1.2, d: 0.6, h: 1.0 }, clearance: 1.2, roomTypes: ["gallery"] },
  { id: "museum_bench", category: "museum.seating", dimensions: { w: 1.8, d: 0.5, h: 0.45 }, clearance: 0.9, roomTypes: ["gallery"] },
  { id: "artwork_frame", category: "museum.artwork", dimensions: { w: 1.0, d: 0.05, h: 1.2 }, clearance: 0.6, roomTypes: ["gallery"] },
  { id: "abstract_sculpture", category: "museum.sculpture", dimensions: { w: 0.8, d: 0.8, h: 1.5 }, clearance: 1.2, roomTypes: ["gallery"] },
  { id: "info_stand", category: "museum.info", dimensions: { w: 0.4, d: 0.3, h: 1.3 }, clearance: 0.6, roomTypes: ["gallery", "reception"] },
  { id: "spotlight", category: "museum.light", dimensions: { w: 0.2, d: 0.2, h: 0.5 }, clearance: 0.4, roomTypes: ["gallery"] },
  { id: "reception_desk_museum", category: "museum.reception", dimensions: { w: 2.0, d: 0.7, h: 1.0 }, clearance: 1.2, roomTypes: ["reception"] },
  { id: "indoor_plant", category: "decor.plant", dimensions: { w: 0.5, d: 0.5, h: 1.2 }, clearance: 0.6, roomTypes: ["gallery", "lobby"] },
  { id: "egyptian_artifact", category: "museum.artifact.egyptian", dimensions: { w: 0.4, d: 0.4, h: 0.6 }, clearance: 0.6, roomTypes: ["gallery"] },
  { id: "space_exhibit", category: "museum.exhibit.space", dimensions: { w: 1.0, d: 1.0, h: 1.5 }, clearance: 1.2, roomTypes: ["gallery"] },
];

function mat(color: number, rough = 0.5, metal = 0.1): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
}

export function createExhibitionPedestal(): THREE.Group {
  const g = new THREE.Group();
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.05, 16), mat(0xffffff, 0.3, 0.2));
  top.position.set(0, 1.0, 0);
  g.add(top);
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.28, 0.95, 16), mat(0xe0e0e0, 0.4, 0.3));
  body.position.set(0, 0.5, 0);
  g.add(body);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.05, 16), mat(0x9e9e9e, 0.5, 0.4));
  base.position.set(0, 0.025, 0);
  g.add(base);
  return g;
}

export function createGlassDisplayCase(): THREE.Group {
  const g = new THREE.Group();
  const glass = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.0, 0.6), new THREE.MeshPhysicalMaterial({ color: 0xffffff, transmission: 0.9, roughness: 0.1, metalness: 0.0, transparent: true, opacity: 0.3 }));
  glass.position.set(0, 0.5, 0);
  g.add(glass);
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.1, 0.65), mat(0x424242, 0.5, 0.4));
  base.position.set(0, 0.05, 0);
  g.add(base);
  return g;
}

export function createMuseumBench(): THREE.Group {
  const g = new THREE.Group();
  const seat = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.08, 0.5), mat(0x5d4037, 0.6, 0.1));
  seat.position.set(0, 0.45, 0);
  g.add(seat);
  const leg = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.4, 0.08), mat(0x3e2723, 0.5, 0.2));
  leg.position.set(0, 0.2, 0);
  g.add(leg);
  return g;
}

export function createArtworkFrame(): THREE.Group {
  const g = new THREE.Group();
  const frame = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.2, 0.05), mat(0x3e2723, 0.5, 0.2));
  frame.position.set(0, 0.6, 0);
  g.add(frame);
  const canvas = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.1), mat(0xf5f5f5, 0.9, 0.0));
  canvas.position.set(0, 0.6, 0.03);
  g.add(canvas);
  return g;
}

export function createAbstractSculpture(): THREE.Group {
  const g = new THREE.Group();
  const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 16), mat(0x90a4ae, 0.4, 0.5));
  sphere.position.set(0, 1.2, 0);
  g.add(sphere);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.25, 0.3, 12), mat(0x424242, 0.5, 0.4));
  base.position.set(0, 0.15, 0);
  g.add(base);
  return g;
}

export function createInfoStand(): THREE.Group {
  const g = new THREE.Group();
  const panel = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.6, 0.05), mat(0xffffff, 0.4, 0.2));
  panel.position.set(0, 1.0, 0);
  g.add(panel);
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.9, 8), mat(0x808080, 0.5, 0.7));
  post.position.set(0, 0.45, 0);
  g.add(post);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.05, 12), mat(0x808080, 0.5, 0.7));
  base.position.set(0, 0.025, 0);
  g.add(base);
  return g;
}

export function createSpotlight(): THREE.Group {
  const g = new THREE.Group();
  const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.15, 12), mat(0x212121, 0.3, 0.4));
  lamp.position.set(0, 0.45, 0);
  g.add(lamp);
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.4, 8), mat(0x808080, 0.5, 0.7));
  arm.position.set(0, 0.2, 0);
  g.add(arm);
  return g;
}

export function createMuseumReceptionDesk(): THREE.Group {
  const g = new THREE.Group();
  const top = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.08, 0.7), mat(0xffffff, 0.4, 0.2));
  top.position.set(0, 1.0, 0);
  g.add(top);
  const body = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.9, 0.7), mat(0x424242, 0.5, 0.3));
  body.position.set(0, 0.5, 0);
  g.add(body);
  return g;
}

export function createIndoorPlant(): THREE.Group {
  const g = new THREE.Group();
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.15, 0.3, 12), mat(0x8d6e63, 0.7, 0.1));
  pot.position.set(0, 0.15, 0);
  g.add(pot);
  const foliage = new THREE.Mesh(new THREE.SphereGeometry(0.35, 12, 12), mat(0x4caf50, 0.8, 0.0));
  foliage.position.set(0, 0.6, 0);
  g.add(foliage);
  return g;
}

export function createEgyptianArtifact(): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.2, 0.5, 8), mat(0xd7ccc8, 0.7, 0.1));
  body.position.set(0, 0.25, 0);
  g.add(body);
  return g;
}

export function createSpaceExhibit(): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.4, 16, 16), mat(0x90caf9, 0.3, 0.2));
  body.position.set(0, 0.8, 0);
  g.add(body);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.35, 0.2, 12), mat(0x424242, 0.5, 0.4));
  base.position.set(0, 0.1, 0);
  g.add(base);
  return g;
}
