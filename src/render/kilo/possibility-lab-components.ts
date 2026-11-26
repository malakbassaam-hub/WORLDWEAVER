// Vendored UNMODIFIED from branch ux-sprint-1124 (commit ece19b8), authored in this repository (MIT, Malak Bassam Abdulghani).
import * as THREE from "three";

export interface PossibilityLabAssetMeta {
  id: string;
  category: string;
  dimensions: { w: number; d: number; h: number };
  clearance: number;
  roomTypes: string[];
}

export const POSSIBILITY_LAB_ASSET_META: PossibilityLabAssetMeta[] = [
  { id: "curved_tech_desk", category: "possibility.desk", dimensions: { w: 2.0, d: 0.8, h: 0.75 }, clearance: 1.0, roomTypes: ["possibility-lab"] },
  { id: "futuristic_display_frame", category: "possibility.display", dimensions: { w: 1.6, d: 0.1, h: 1.0 }, clearance: 0.6, roomTypes: ["possibility-lab"] },
  { id: "circular_platform", category: "possibility.platform", dimensions: { w: 2.0, d: 2.0, h: 0.15 }, clearance: 1.5, roomTypes: ["possibility-lab"] },
  { id: "glass_panel", category: "possibility.glass", dimensions: { w: 2.0, d: 0.05, h: 1.5 }, clearance: 0.6, roomTypes: ["possibility-lab"] },
  { id: "screen_mount", category: "possibility.screen", dimensions: { w: 1.2, d: 0.05, h: 0.7 }, clearance: 0.6, roomTypes: ["possibility-lab"] },
];

function mat(color: number, rough = 0.3, metal = 0.6): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
}

export function createCurvedTechDesk(): THREE.Group {
  const g = new THREE.Group();
  const top = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.0, 0.08, 24, 1, true, 0, Math.PI), mat(0x1a237e, 0.3, 0.5));
  top.rotation.x = Math.PI / 2;
  top.position.set(0, 0.75, 0);
  g.add(top);
  const base = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.05, 0.8), mat(0x0d47a1, 0.4, 0.6));
  base.position.set(0, 0.025, 0);
  g.add(base);
  return g;
}

export function createFuturisticDisplayFrame(): THREE.Group {
  const g = new THREE.Group();
  const frame = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.0, 0.08), mat(0x263238, 0.3, 0.7));
  frame.position.set(0, 0.5, 0);
  g.add(frame);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.9), new THREE.MeshStandardMaterial({ color: 0x00e5ff, emissive: 0x00e5ff, emissiveIntensity: 0.3, roughness: 0.2, metalness: 0.1 }));
  screen.position.set(0, 0.5, 0.05);
  g.add(screen);
  return g;
}

export function createCircularPlatform(): THREE.Group {
  const g = new THREE.Group();
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.0, 0.15, 32), mat(0x455a64, 0.4, 0.5));
  disc.position.set(0, 0.075, 0);
  g.add(disc);
  return g;
}

export function createGlassPanel(): THREE.Group {
  const g = new THREE.Group();
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 1.5), new THREE.MeshPhysicalMaterial({ color: 0xffffff, transmission: 0.85, roughness: 0.1, metalness: 0.0, transparent: true, opacity: 0.25 }));
  panel.position.set(0, 0.75, 0);
  g.add(panel);
  return g;
}

export function createScreenMount(): THREE.Group {
  const g = new THREE.Group();
  const mount = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.7, 0.05), mat(0x263238, 0.3, 0.7));
  mount.position.set(0, 0.35, 0);
  g.add(mount);
  const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.5, 0.1), mat(0x808080, 0.5, 0.7));
  bracket.position.set(0, 0.6, -0.05);
  g.add(bracket);
  return g;
}
