/**
 * NOVA character rig — procedural temporary character.
 *
 * Built from Three.js primitives (spheres, cylinders, boxes) so no external
 * asset is required for technical validation. The final rigged GLTF character
 * is replaceable: this file is the only place that knows NOVA's part names
 * and proportions. All animation targets reference part ids defined here.
 *
 * Visual spec (from C:\Users\user\HUMANOVA-REFERENCES\01-NOVA\NOVA-APPROVED.png,
 * textual specification):
 * - Realistic friendly adult female, natural proportions
 * - Warm brown eyes, dark brown hair in elegant low bun, welcoming smile
 * - Fully buttoned ivory satin blouse, closed neckline
 * - Tailored high-waisted gray trousers
 * - Brown ankle boots, wristwatch, small NOVA name badge
 * - Professional, modest, elegant, approachable
 *
 * This is a clearly labeled temporary character for technical validation.
 * Do not claim visual fidelity without owner verification.
 */

import * as THREE from 'three';
import type { NovaFrameTransforms, NovaPartTransform } from './novaTypes';

const SKIN = '#e8c39e';
const IVORY = '#fdfbf7';
const GRAY = '#7a7a82';
const BROWN = '#6b4a2e';
const DARK_BROWN = '#3d2b1f';
const BADGE_BLUE = '#2563eb';

export function buildNovaRig(scale = 1): { readonly root: THREE.Group; readonly parts: ReadonlyMap<string, THREE.Object3D> } {
  const root = new THREE.Group();
  root.name = 'NOVA';
  root.userData = { isNova: true };
  root.scale.setScalar(scale);

  const parts = new Map<string, THREE.Object3D>();

  const skinMat = new THREE.MeshStandardMaterial({ color: SKIN, roughness: 0.6, metalness: 0.1 });
  const ivoryMat = new THREE.MeshStandardMaterial({ color: IVORY, roughness: 0.4, metalness: 0.05 });
  const grayMat = new THREE.MeshStandardMaterial({ color: GRAY, roughness: 0.7, metalness: 0.1 });
  const brownMat = new THREE.MeshStandardMaterial({ color: BROWN, roughness: 0.6, metalness: 0.1 });
  const darkBrownMat = new THREE.MeshStandardMaterial({ color: DARK_BROWN, roughness: 0.6, metalness: 0.1 });
  const badgeMat = new THREE.MeshStandardMaterial({ color: BADGE_BLUE, roughness: 0.3, metalness: 0.2 });

  // ---------- Helpers ----------
  const add = (parent: THREE.Group | THREE.Object3D, obj: THREE.Object3D): THREE.Object3D => {
    parent.add(obj);
    return obj;
  };

  const register = (id: string, obj: THREE.Object3D): THREE.Object3D => {
    parts.set(id, obj);
    obj.userData = { ...obj.userData, partId: id };
    return obj;
  };

  // ---------- Body ----------
  const body = new THREE.Group();
  body.position.y = 0.85 * scale;
  register('body', body);
  add(root, body);

  // Torso (ivory blouse)
  const torsoGeo = new THREE.CylinderGeometry(0.28 * scale, 0.34 * scale, 0.75 * scale, 12);
  const torso = new THREE.Mesh(torsoGeo, ivoryMat);
  torso.position.y = 1.25 * scale;
  torso.castShadow = true;
  torso.receiveShadow = true;
  register('torso', torso);
  add(body, torso);

  // Head
  const headGeo = new THREE.SphereGeometry(0.16 * scale, 16, 16);
  const head = new THREE.Mesh(headGeo, skinMat);
  head.position.y = 1.78 * scale;
  head.castShadow = true;
  register('head', head);
  add(body, head);

  // Hair (dark brown, low bun)
  const hairGeo = new THREE.SphereGeometry(0.175 * scale, 16, 16);
  const hair = new THREE.Mesh(hairGeo, darkBrownMat);
  hair.position.set(0, 1.78 * scale, 0.02 * scale);
  hair.scale.set(1, 0.95, 1.05);
  register('hair', hair);
  add(body, hair);

  // Bun
  const bunGeo = new THREE.SphereGeometry(0.11 * scale, 12, 12);
  const bun = new THREE.Mesh(bunGeo, darkBrownMat);
  bun.position.set(0, 1.82 * scale, -0.14 * scale);
  bun.scale.set(0.85, 0.75, 1.25);
  register('bun', bun);
  add(body, bun);

  // Name badge (small blue rectangle on chest)
  const badgeGeo = new THREE.BoxGeometry(0.05 * scale, 0.03 * scale, 0.01 * scale);
  const badge = new THREE.Mesh(badgeGeo, badgeMat);
  badge.position.set(0.06 * scale, 1.32 * scale, 0.29 * scale);
  badge.rotation.y = -0.2;
  register('badge', badge);
  add(body, badge);

  // ---------- Arms ----------
  // Left upper arm
  const lArmGeo = new THREE.CylinderGeometry(0.09 * scale, 0.07 * scale, 0.42 * scale, 10);
  const lUpperArm = new THREE.Mesh(lArmGeo, skinMat);
  lUpperArm.position.set(-0.33 * scale, 1.28 * scale, 0);
  lUpperArm.rotation.z = 0.2;
  lUpperArm.castShadow = true;
  register('leftUpperArm', lUpperArm);
  add(body, lUpperArm);

  // Left lower arm
  const lForearmGeo = new THREE.CylinderGeometry(0.07 * scale, 0.055 * scale, 0.4 * scale, 10);
  const lLowerArm = new THREE.Mesh(lForearmGeo, skinMat);
  lLowerArm.position.set(-0.05 * scale, -0.23 * scale, 0);
  lLowerArm.rotation.z = -0.1;
  lLowerArm.castShadow = true;
  register('leftLowerArm', lLowerArm);
  add(lUpperArm, lLowerArm);

  // Left hand
  const lHandGeo = new THREE.SphereGeometry(0.05 * scale, 8, 8);
  const lHand = new THREE.Mesh(lHandGeo, skinMat);
  lHand.position.set(0, -0.22 * scale, 0);
  register('leftHand', lHand);
  add(lLowerArm, lHand);

  // Wristwatch (left wrist)
  const watchGeo = new THREE.TorusGeometry(0.035 * scale, 0.008 * scale, 6, 16);
  const watch = new THREE.Mesh(watchGeo, badgeMat);
  watch.position.set(0, -0.12 * scale, 0.05 * scale);
  watch.rotation.x = Math.PI / 2;
  register('watch', watch);
  add(lLowerArm, watch);

  // Right upper arm
  const rArmGeo = new THREE.CylinderGeometry(0.09 * scale, 0.07 * scale, 0.42 * scale, 10);
  const rUpperArm = new THREE.Mesh(rArmGeo, skinMat);
  rUpperArm.position.set(0.33 * scale, 1.28 * scale, 0);
  rUpperArm.rotation.z = -0.2;
  rUpperArm.castShadow = true;
  register('rightUpperArm', rUpperArm);
  add(body, rUpperArm);

  // Right lower arm
  const rForearmGeo = new THREE.CylinderGeometry(0.07 * scale, 0.055 * scale, 0.4 * scale, 10);
  const rLowerArm = new THREE.Mesh(rForearmGeo, skinMat);
  rLowerArm.position.set(0.05 * scale, -0.23 * scale, 0);
  rLowerArm.rotation.z = 0.1;
  rLowerArm.castShadow = true;
  register('rightLowerArm', rLowerArm);
  add(rUpperArm, rLowerArm);

  // Right hand
  const rHandGeo = new THREE.SphereGeometry(0.05 * scale, 8, 8);
  const rHand = new THREE.Mesh(rHandGeo, skinMat);
  rHand.position.set(0, -0.22 * scale, 0);
  register('rightHand', rHand);
  add(rLowerArm, rHand);

  // ---------- Legs ----------
  // Left upper leg (gray trousers)
  const lLegGeo = new THREE.CylinderGeometry(0.13 * scale, 0.11 * scale, 0.6 * scale, 10);
  const lUpperLeg = new THREE.Mesh(lLegGeo, grayMat);
  lUpperLeg.position.set(-0.11 * scale, 0.88 * scale, 0);
  lUpperLeg.castShadow = true;
  register('leftUpperLeg', lUpperLeg);
  add(body, lUpperLeg);

  // Left lower leg
  const lShinGeo = new THREE.CylinderGeometry(0.11 * scale, 0.09 * scale, 0.55 * scale, 10);
  const lLowerLeg = new THREE.Mesh(lShinGeo, grayMat);
  lLowerLeg.position.set(0, -0.33 * scale, 0);
  lLowerLeg.castShadow = true;
  register('leftLowerLeg', lLowerLeg);
  add(lUpperLeg, lLowerLeg);

  // Left foot (brown boot)
  const lFootGeo = new THREE.BoxGeometry(0.14 * scale, 0.09 * scale, 0.22 * scale);
  const lFoot = new THREE.Mesh(lFootGeo, brownMat);
  lFoot.position.set(0, -0.31 * scale, 0.08 * scale);
  lFoot.castShadow = true;
  register('leftFoot', lFoot);
  add(lLowerLeg, lFoot);

  // Right upper leg
  const rLegGeo = new THREE.CylinderGeometry(0.13 * scale, 0.11 * scale, 0.6 * scale, 10);
  const rUpperLeg = new THREE.Mesh(rLegGeo, grayMat);
  rUpperLeg.position.set(0.11 * scale, 0.88 * scale, 0);
  rUpperLeg.castShadow = true;
  register('rightUpperLeg', rUpperLeg);
  add(body, rUpperLeg);

  // Right lower leg
  const rShinGeo = new THREE.CylinderGeometry(0.11 * scale, 0.09 * scale, 0.55 * scale, 10);
  const rLowerLeg = new THREE.Mesh(rShinGeo, grayMat);
  rLowerLeg.position.set(0, -0.33 * scale, 0);
  rLowerLeg.castShadow = true;
  register('rightLowerLeg', rLowerLeg);
  add(rUpperLeg, rLowerLeg);

  // Right foot (brown boot)
  const rFootGeo = new THREE.BoxGeometry(0.14 * scale, 0.09 * scale, 0.22 * scale);
  const rFoot = new THREE.Mesh(rFootGeo, brownMat);
  rFoot.position.set(0, -0.31 * scale, 0.08 * scale);
  rFoot.castShadow = true;
  register('rightFoot', rFoot);
  add(rLowerLeg, rFoot);

  return { root, parts };
}

/**
 * Identity pose transforms for every part (the bind pose). All positions and
 * rotations are relative to the part's parent.
 */
export function bindPose(): NovaFrameTransforms {
  return {
    body: { position: [0, 0.85, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
    head: { position: [0, 0.93, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
    leftUpperArm: { position: [-0.33, 0.43, 0], rotation: [0, 0, 0.2], scale: [1, 1, 1] },
    rightUpperArm: { position: [0.33, 0.43, 0], rotation: [0, 0, -0.2], scale: [1, 1, 1] },
    leftLowerArm: { position: [-0.05, -0.23, 0], rotation: [0, 0, -0.1], scale: [1, 1, 1] },
    rightLowerArm: { position: [0.05, -0.23, 0], rotation: [0, 0, 0.1], scale: [1, 1, 1] },
    leftHand: { position: [0, -0.22, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
    rightHand: { position: [0, -0.22, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
    leftUpperLeg: { position: [-0.11, 0.03, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
    rightUpperLeg: { position: [0.11, 0.03, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
    leftLowerLeg: { position: [0, -0.33, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
    rightLowerLeg: { position: [0, -0.33, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
    leftFoot: { position: [0, -0.31, 0.08], rotation: [0, 0, 0], scale: [1, 1, 1] },
    rightFoot: { position: [0, -0.31, 0.08], rotation: [0, 0, 0], scale: [1, 1, 1] },
  };
}

/**
 * Lerp two transforms component-wise. `t` in [0,1].
 */
export function lerpTransform(a: NovaPartTransform, b: NovaPartTransform, t: number): NovaPartTransform {
  return {
    position: [a.position[0] + (b.position[0] - a.position[0]) * t,
               a.position[1] + (b.position[1] - a.position[1]) * t,
               a.position[2] + (b.position[2] - a.position[2]) * t],
    rotation: [a.rotation[0] + (b.rotation[0] - a.rotation[0]) * t,
               a.rotation[1] + (b.rotation[1] - a.rotation[1]) * t,
               a.rotation[2] + (b.rotation[2] - a.rotation[2]) * t],
    scale: [a.scale[0] + (b.scale[0] - a.scale[0]) * t,
            a.scale[1] + (b.scale[1] - a.scale[1]) * t,
            a.scale[2] + (b.scale[2] - a.scale[2]) * t],
  };
}

/** Apply a transform to a three.js object. */
export function applyTransform(obj: THREE.Object3D, t: NovaPartTransform): void {
  obj.position.set(t.position[0], t.position[1], t.position[2]);
  obj.rotation.set(t.rotation[0], t.rotation[1], t.rotation[2]);
  obj.scale.set(t.scale[0], t.scale[1], t.scale[2]);
}
