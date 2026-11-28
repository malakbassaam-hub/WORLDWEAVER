/**
 * NOVA, reception-only (2026-11-29).
 *
 * HUMANOVA's NOVA is scoped to a short greeting and simple idle behaviour at the entrance —
 * explicitly NOT a scripted exhibition tour (that requirement was cancelled). This module is a
 * deliberately small, Kiro-owned port of the idle/welcome parts of Kilo's procedural NOVA rig
 * (`ux-sprint-1124`, `src/nova/novaArchetype.ts` + `novaController.ts`, commit `a80adcf`): the
 * same procedural character construction and the same bind pose, but trimmed to only the two
 * animation states reception needs, with none of the tour/voice/engine-integration machinery
 * (`src/nova/tourController.ts`, `integration.ts`, Kokoro audio) that belonged to the cancelled
 * feature. Porting (not importing `src/nova/**` directly) also avoids pulling in Kilo's uncommitted
 * sprint files or creating a dependency on a module tree outside this worktree's ownership.
 *
 * Character status (unchanged from Kilo's own labelling, `docs/nova/ASSET_MANIFEST.md`): this is
 * a temporary procedural rig built from three.js primitives for technical validation. It does not
 * match the owner's approved final visual reference and must not be presented as the final
 * character.
 */
import * as THREE from 'three';

interface PartTransform {
  readonly position: readonly [number, number, number];
  readonly rotation: readonly [number, number, number];
}

const SKIN = '#e8c39e';
const IVORY = '#fdfbf7';
const GRAY = '#7a7a82';
const BROWN = '#6b4a2e';
const DARK_BROWN = '#3d2b1f';
const BADGE_BLUE = '#2563eb';

/** Builds the procedural NOVA rig. Presentation-only three.js geometry, no engine coupling. */
function buildRig(scale: number): { readonly root: THREE.Group; readonly parts: ReadonlyMap<string, THREE.Object3D> } {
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

  const register = (id: string, obj: THREE.Object3D, parent: THREE.Object3D): THREE.Object3D => {
    parts.set(id, obj);
    obj.userData = { ...obj.userData, partId: id };
    parent.add(obj);
    return obj;
  };

  const body = new THREE.Group();
  body.position.y = 0.85 * scale;
  register('body', body, root);

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.28 * scale, 0.34 * scale, 0.75 * scale, 12), ivoryMat);
  torso.position.y = 1.25 * scale;
  torso.castShadow = true;
  register('torso', torso, body);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.16 * scale, 16, 16), skinMat);
  head.position.y = 1.78 * scale;
  head.castShadow = true;
  register('head', head, body);

  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.175 * scale, 16, 16), darkBrownMat);
  hair.position.set(0, 1.78 * scale, 0.02 * scale);
  hair.scale.set(1, 0.95, 1.05);
  register('hair', hair, body);

  const bun = new THREE.Mesh(new THREE.SphereGeometry(0.11 * scale, 12, 12), darkBrownMat);
  bun.position.set(0, 1.82 * scale, -0.14 * scale);
  bun.scale.set(0.85, 0.75, 1.25);
  register('bun', bun, body);

  const badge = new THREE.Mesh(new THREE.BoxGeometry(0.05 * scale, 0.03 * scale, 0.01 * scale), badgeMat);
  badge.position.set(0.06 * scale, 1.32 * scale, 0.29 * scale);
  badge.rotation.y = -0.2;
  register('badge', badge, body);

  const lUpperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.09 * scale, 0.07 * scale, 0.42 * scale, 10), skinMat);
  lUpperArm.position.set(-0.33 * scale, 1.28 * scale, 0);
  lUpperArm.rotation.z = 0.2;
  lUpperArm.castShadow = true;
  register('leftUpperArm', lUpperArm, body);

  const rUpperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.09 * scale, 0.07 * scale, 0.42 * scale, 10), skinMat);
  rUpperArm.position.set(0.33 * scale, 1.28 * scale, 0);
  rUpperArm.rotation.z = -0.2;
  rUpperArm.castShadow = true;
  register('rightUpperArm', rUpperArm, body);

  const rLowerArm = new THREE.Mesh(new THREE.CylinderGeometry(0.07 * scale, 0.055 * scale, 0.4 * scale, 10), skinMat);
  rLowerArm.position.set(0.05 * scale, -0.23 * scale, 0);
  rLowerArm.rotation.z = 0.1;
  rLowerArm.castShadow = true;
  register('rightLowerArm', rLowerArm, rUpperArm);

  const watch = new THREE.Mesh(new THREE.TorusGeometry(0.035 * scale, 0.008 * scale, 6, 16), badgeMat);
  watch.position.set(0, -0.12 * scale, 0.05 * scale);
  watch.rotation.x = Math.PI / 2;
  register('watch', watch, rLowerArm);

  const lUpperLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.13 * scale, 0.11 * scale, 0.6 * scale, 10), grayMat);
  lUpperLeg.position.set(-0.11 * scale, 0.88 * scale, 0);
  lUpperLeg.castShadow = true;
  register('leftUpperLeg', lUpperLeg, body);

  const lLowerLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.11 * scale, 0.09 * scale, 0.55 * scale, 10), grayMat);
  lLowerLeg.position.set(0, -0.33 * scale, 0);
  lLowerLeg.castShadow = true;
  register('leftLowerLeg', lLowerLeg, lUpperLeg);

  const lFoot = new THREE.Mesh(new THREE.BoxGeometry(0.14 * scale, 0.09 * scale, 0.22 * scale), brownMat);
  lFoot.position.set(0, -0.31 * scale, 0.08 * scale);
  lFoot.castShadow = true;
  register('leftFoot', lFoot, lLowerLeg);

  const rUpperLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.13 * scale, 0.11 * scale, 0.6 * scale, 10), grayMat);
  rUpperLeg.position.set(0.11 * scale, 0.88 * scale, 0);
  rUpperLeg.castShadow = true;
  register('rightUpperLeg', rUpperLeg, body);

  const rLowerLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.11 * scale, 0.09 * scale, 0.55 * scale, 10), grayMat);
  rLowerLeg.position.set(0, -0.33 * scale, 0);
  rLowerLeg.castShadow = true;
  register('rightLowerLeg', rLowerLeg, rUpperLeg);

  const rFoot = new THREE.Mesh(new THREE.BoxGeometry(0.14 * scale, 0.09 * scale, 0.22 * scale), brownMat);
  rFoot.position.set(0, -0.31 * scale, 0.08 * scale);
  rFoot.castShadow = true;
  register('rightFoot', rFoot, rLowerLeg);

  return { root, parts };
}

const BIND: Record<string, PartTransform> = {
  head: { position: [0, 1.78, 0], rotation: [0, 0, 0] },
  leftUpperArm: { position: [-0.33, 1.28, 0], rotation: [0, 0, 0.2] },
  rightUpperArm: { position: [0.33, 1.28, 0], rotation: [0, 0, -0.2] },
  rightLowerArm: { position: [0.05, -0.23, 0], rotation: [0, 0, 0.1] },
  body: { position: [0, 0.85, 0], rotation: [0, 0, 0] },
};

/**
 * Reception-only NOVA presentation object: idle breathing/sway loop, with a one-shot welcome
 * wave on arrival. No walking, no destinations, no tour state — matches the owner's cancelled-
 * scope correction exactly.
 */
export class NovaReception {
  readonly group: THREE.Group;
  private readonly parts: ReadonlyMap<string, THREE.Object3D>;
  private time = 0;
  private welcomeUntil = 2.4; // seconds of welcome wave on arrival, then idle

  constructor(scale = 1) {
    const rig = buildRig(scale);
    this.group = rig.root;
    this.parts = rig.parts;
  }

  /** Advances the idle/welcome animation. Call once per render frame. */
  update(dt: number): void {
    this.time += dt;
    const head = this.parts.get('head');
    const body = this.parts.get('body');
    const lUpperArm = this.parts.get('leftUpperArm');
    const rUpperArm = this.parts.get('rightUpperArm');
    const rLowerArm = this.parts.get('rightLowerArm');
    if (!head || !body || !lUpperArm || !rUpperArm || !rLowerArm) return;

    if (this.time < this.welcomeUntil) {
      // Welcome wave: right arm raises and waves, slight forward lean, welcoming head nod.
      const wave = Math.sin(this.time * 6) * 0.9;
      rUpperArm.rotation.set(0.4, 0, -0.2 + wave * 0.6);
      rLowerArm.rotation.set(0.2 + Math.sin(this.time * 4) * 0.3, 0, BIND.rightLowerArm!.rotation[2]);
      body.rotation.set(0.08, 0, 0);
      head.rotation.set(-0.05, 0, 0);
      body.position.set(BIND.body!.position[0], BIND.body!.position[1], BIND.body!.position[2]);
    } else {
      // Idle: gentle breathing bob, slight head and arm sway. Loops indefinitely.
      const breathe = Math.sin(this.time * 2.5) * 0.015;
      body.position.set(BIND.body!.position[0], BIND.body!.position[1] + breathe, BIND.body!.position[2]);
      body.rotation.set(0, 0, 0);
      head.rotation.set(Math.sin(this.time * 1.5) * 0.04, Math.cos(this.time * 1.2) * 0.04, 0);
      lUpperArm.rotation.set(0, 0, 0.2 + Math.sin(this.time * 1.8) * 0.02);
      rUpperArm.rotation.set(0, 0, -0.2 + Math.sin(this.time * 1.8) * 0.02);
      rLowerArm.rotation.set(0, 0, BIND.rightLowerArm!.rotation[2]);
    }
  }

  dispose(): void {
    this.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
  }
}
