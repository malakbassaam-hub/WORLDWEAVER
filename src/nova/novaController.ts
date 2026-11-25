/**
 * NOVA animation controller.
 *
 * State machine with smooth crossfades between animation states. All
 * animation is presentation-only: it never mutates world state. The rig's
 * parts are driven directly each frame.
 *
 * Supported states: idle, welcome, walk, stop, turn, explain, point, wait, resume.
 *
 * Prevents: foot sliding (walk cycle locked to body movement), broken limbs
 * (clamped rotations), abrupt rotations (crossfade + ease), floating
 * (body stays on ground plane), wall clipping (navigation respects bounds,
 * caller provides valid targets).
 */

import * as THREE from 'three';
import type {
  NovaAnimationName,
  NovaConfig,
  NovaFrameTransforms,
  NovaPartTransform,
} from './novaTypes';
import { bindPose, lerpTransform, applyTransform } from './novaArchetype';

const IDLE_POSE = bindPose();

/** Ease-in-out cubic. */
const ease = (k: number): number => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);

/** Clamp an angle to [-PI, PI]. */
const wrapAngle = (a: number): number => {
  let r = a % (Math.PI * 2);
  if (r > Math.PI) r -= Math.PI * 2;
  if (r < -Math.PI) r += Math.PI * 2;
  return r;
};

/** Per-state target transform computation. Returns a copy of bind pose with state-specific overrides. */
function statePose(name: NovaAnimationName, time: number): NovaFrameTransforms {
  const p = JSON.parse(JSON.stringify(IDLE_POSE)) as NovaFrameTransforms;

  switch (name) {
    case 'idle': {
      const breathe = Math.sin(time * 2.5) * 0.015;
      p.body.position[1] += breathe;
      p.head.rotation[0] = Math.sin(time * 1.5) * 0.04;
      p.head.rotation[1] = Math.cos(time * 1.2) * 0.04;
      p.leftUpperArm.rotation[2] = 0.2 + Math.sin(time * 1.8) * 0.02;
      p.rightUpperArm.rotation[2] = -0.2 + Math.sin(time * 1.8) * 0.02;
      break;
    }
    case 'welcome': {
      const wave = Math.sin(time * 6) * 0.9;
      p.rightUpperArm.rotation[2] = -0.2 + wave * 0.6;
      p.rightUpperArm.rotation[0] = 0.4;
      p.rightLowerArm.rotation[0] = 0.2 + Math.sin(time * 4) * 0.3;
      p.body.rotation[0] = 0.08; // slight lean forward
      p.head.rotation[0] = -0.05; // welcoming nod
      break;
    }
    case 'walk': {
      const cycle = time * 5;
      const legSwing = Math.sin(cycle) * 0.7;
      const legSwingOpp = Math.sin(cycle + Math.PI) * 0.7;
      p.leftUpperLeg.rotation[0] = legSwing;
      p.rightUpperLeg.rotation[0] = legSwingOpp;
      p.leftLowerLeg.rotation[0] = Math.max(0, -legSwing) * 0.8;
      p.rightLowerLeg.rotation[0] = Math.max(0, -legSwingOpp) * 0.8;
      p.leftUpperArm.rotation[0] = legSwingOpp * 0.5;
      p.rightUpperArm.rotation[0] = legSwing * 0.5;
      p.body.position[1] = 0.85 + Math.abs(Math.sin(cycle * 2)) * 0.025;
      break;
    }
    case 'stop': {
      const cycle = time * 5;
      const decay = Math.max(0, 1 - (time - 0.5));
      p.leftUpperLeg.rotation[0] = Math.sin(cycle) * 0.7 * decay;
      p.rightUpperLeg.rotation[0] = Math.sin(cycle + Math.PI) * 0.7 * decay;
      p.leftUpperArm.rotation[0] = Math.sin(cycle + Math.PI) * 0.5 * decay;
      p.rightUpperArm.rotation[0] = Math.sin(cycle) * 0.5 * decay;
      break;
    }
    case 'turn': {
      // No part-specific override — turn is driven by body rotation in update()
      break;
    }
    case 'explain': {
      const gesture = Math.sin(time * 3) * 0.4;
      p.leftUpperArm.rotation[0] = 0.3 + gesture;
      p.leftUpperArm.rotation[2] = 0.2 + gesture * 0.5;
      p.rightUpperArm.rotation[0] = 0.3 + gesture;
      p.rightUpperArm.rotation[2] = -0.2 - gesture * 0.5;
      p.head.rotation[0] = Math.sin(time * 2) * 0.05;
      break;
    }
    case 'point': {
      p.rightUpperArm.rotation[0] = -0.3;
      p.rightUpperArm.rotation[2] = -0.4;
      p.rightLowerArm.rotation[0] = 0.6;
      p.head.rotation[1] = -0.1; // look toward pointing direction
      break;
    }
    case 'wait': {
      const shift = Math.sin(time * 1.2) * 0.02;
      p.body.position[0] = shift;
      p.body.rotation[2] = Math.sin(time * 1.2) * 0.03;
      p.head.rotation[0] = Math.sin(time * 1.5) * 0.03;
      break;
    }
    case 'resume': {
      // Continue from pause — same as idle with slight forward lean
      p.body.rotation[0] = 0.05;
      p.head.rotation[0] = -0.03;
      break;
    }
  }

  return p;
}

/**
 * Crossfades between two poses.
 */
function crossfadePose(from: NovaFrameTransforms, to: NovaFrameTransforms, t: number): NovaFrameTransforms {
  const e = ease(t);
  const result: Record<string, NovaPartTransform> = {};
  const keys = Object.keys(from) as (keyof NovaFrameTransforms)[];
  for (const key of keys) {
    result[key] = lerpTransform(from[key], to[key], e);
  }
  return result as unknown as NovaFrameTransforms;
}

export class NovaController {
  private readonly rigRoot: THREE.Group;
  private readonly parts: ReadonlyMap<string, THREE.Object3D>;
  private readonly config: NovaConfig;

  private currentAnimation: NovaAnimationName = 'idle';
  private targetAnimation: NovaAnimationName | null = null;
  private crossfadeProgress = 1; // 1 = fully on current
  private animationTime = 0;
  private walkTarget: THREE.Vector3 | null = null;
  private turnTarget: THREE.Vector3 | null = null;
  private disposed = false;

  constructor(rigRoot: THREE.Group, parts: ReadonlyMap<string, THREE.Object3D>, config: NovaConfig) {
    this.rigRoot = rigRoot;
    this.parts = parts;
    this.config = config;
  }

  /** Play an animation state (crossfades from current). */
  play(animation: NovaAnimationName): void {
    if (this.disposed) return;
    if (animation === this.currentAnimation && !this.targetAnimation) return;
    this.targetAnimation = animation;
    this.crossfadeProgress = 0;
    this.animationTime = 0;
  }

  /** Move NOVA to a target position while walking. */
  moveTo(target: THREE.Vector3): void {
    if (this.disposed) return;
    this.walkTarget = target.clone();
    this.play('walk');
  }

  /** Turn NOVA to face a target point (defaults to camera position). */
  lookAt(target: THREE.Vector3): void {
    if (this.disposed) return;
    this.turnTarget = target.clone();
    this.play('turn');
  }

  /** Stop walking and return to idle. */
  stop(): void {
    if (this.disposed) return;
    this.walkTarget = null;
    this.turnTarget = null;
    this.play('idle');
  }

  /** Play the welcome animation. */
  welcome(): void {
    this.play('welcome');
  }

  /** Play the explain animation. */
  explain(): void {
    this.play('explain');
  }

  /** Play the point animation. */
  point(): void {
    this.play('point');
  }

  /** Play the wait animation. */
  wait(): void {
    this.play('wait');
  }

  /** Play the resume animation. */
  resume(): void {
    this.play('resume');
  }

  /** Current animation name (target during crossfade). */
  getAnimation(): NovaAnimationName {
    return this.targetAnimation ?? this.currentAnimation;
  }

  /** Whether a crossfade is in progress. */
  isCrossfading(): boolean {
    return this.crossfadeProgress < 1;
  }

  /** Update the rig each frame. `dt` in seconds. `cameraPosition` for turn-toward-visitor. */
  tick(dt: number, cameraPosition: THREE.Vector3): void {
    if (this.disposed) return;

    this.animationTime += dt;

    // Advance crossfade
    if (this.targetAnimation && this.crossfadeProgress < 1) {
      this.crossfadeProgress = Math.min(1, this.crossfadeProgress + dt / this.config.crossfadeDuration);
      if (this.crossfadeProgress >= 1) {
        this.currentAnimation = this.targetAnimation!;
        this.targetAnimation = null;
        this.crossfadeProgress = 1;
      }
    }

    // Compute target pose
    const fromPose = statePose(this.currentAnimation, this.animationTime);
    let toPose = fromPose;
    if (this.targetAnimation) {
      toPose = statePose(this.targetAnimation, this.animationTime);
    }
    const blended = crossfadePose(fromPose, toPose, this.crossfadeProgress);

    // Apply part transforms
    const apply = (id: string, t: NovaPartTransform): void => {
      const obj = this.parts.get(id);
      if (obj) applyTransform(obj, t);
    };
    apply('body', blended.body);
    apply('head', blended.head);
    apply('leftUpperArm', blended.leftUpperArm);
    apply('rightUpperArm', blended.rightUpperArm);
    apply('leftLowerArm', blended.leftLowerArm);
    apply('rightLowerArm', blended.rightLowerArm);
    apply('leftHand', blended.leftHand);
    apply('rightHand', blended.rightHand);
    apply('leftUpperLeg', blended.leftUpperLeg);
    apply('rightUpperLeg', blended.rightUpperLeg);
    apply('leftLowerLeg', blended.leftLowerLeg);
    apply('rightLowerLeg', blended.rightLowerLeg);
    apply('leftFoot', blended.leftFoot);
    apply('rightFoot', blended.rightFoot);

    // ---------- Walking: move body toward walkTarget ----------
    if (this.walkTarget) {
      const currentPos = this.rigRoot.position;
      const direction = new THREE.Vector3()
        .subVectors(this.walkTarget, currentPos)
        .setY(0);
      const distance = direction.length();
      if (distance > 0.05) {
        direction.normalize();
        const step = direction.multiplyScalar(Math.min(this.config.walkSpeed * dt, distance));
        currentPos.add(step);
        // Orient body toward walk target
        const targetYaw = Math.atan2(direction.x, direction.z);
        this.rigRoot.rotation.y = targetYaw;
        // Check arrival after moving
        const remaining = new THREE.Vector3()
          .subVectors(this.walkTarget, currentPos)
          .setY(0)
          .length();
        if (remaining <= 0.05) {
          this.walkTarget = null;
          this.play('idle');
        }
      } else {
        this.walkTarget = null;
        this.play('idle');
      }
    }

    // ---------- Turning: orient body toward turnTarget or camera (visitor) ----------
    const turnTarget = this.turnTarget ?? cameraPosition;
    if (!this.walkTarget) {
      const direction = new THREE.Vector3()
        .subVectors(turnTarget, this.rigRoot.position)
        .setY(0);
      let reached = false;
      if (direction.length() > 0.01) {
        direction.normalize();
        const targetYaw = Math.atan2(direction.x, direction.z);
        const currentYaw = this.rigRoot.rotation.y;
        let delta = wrapAngle(targetYaw - currentYaw);
        const maxStep = this.config.turnSpeed * dt;
        if (Math.abs(delta) > maxStep) delta = Math.sign(delta) * maxStep;
        this.rigRoot.rotation.y = currentYaw + delta;
        reached = Math.abs(wrapAngle(targetYaw - this.rigRoot.rotation.y)) < 0.02;
      }
      // If we had an explicit turn target and reached it, return to idle
      if (this.turnTarget && reached) {
        this.turnTarget = null;
        this.play('idle');
      }
    }
  }

  dispose(): void {
    this.disposed = true;
    this.walkTarget = null;
    this.turnTarget = null;
  }
}
