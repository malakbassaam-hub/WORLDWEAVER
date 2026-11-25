import * as THREE from 'three';

/**
 * Eye-level walking: WASD / arrow keys move on the ground at a human pace
 * (Shift to hurry), dragging the mouse looks around. The camera stays 1.65 m
 * above the ground and cannot pass through solid objects (walls, furniture,
 * buildings, cars): a horizontal ray along the intended step is tested against
 * the collider list and the move slides along the obstacle.
 *
 * Presentation only: it never touches world state.
 */
export interface WalkDeps {
  /** Solid objects, evaluated when walking starts. */
  readonly colliders: () => readonly THREE.Object3D[];
  /** Ground height (world y) under (x, z). */
  readonly groundY: (x: number, z: number) => number;
}

export const EYE_HEIGHT = 1.65;
const RADIUS = 0.38;
const SPEED = 1.9;
const RUN = 2.1;

const isTyping = (t: EventTarget | null): boolean => {
  const el = t as HTMLElement | null;
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable);
};

export class WalkController {
  private on = false;
  private yaw = 0;
  private pitch = 0;
  private readonly keys = new Set<string>();
  private dragging = false;
  private colliders: readonly THREE.Object3D[] = [];
  private readonly ray = new THREE.Raycaster();
  private saved: { position: THREE.Vector3; quaternion: THREE.Quaternion } | null = null;

  constructor(
    private readonly camera: THREE.PerspectiveCamera,
    private readonly canvas: HTMLCanvasElement,
    private readonly deps: WalkDeps,
  ) {}

  get active(): boolean {
    return this.on;
  }

  /** Begins walking at `eye` (x, z used; y comes from the ground), facing `lookAt`. */
  start(eye: THREE.Vector3, lookAt: THREE.Vector3): void {
    if (this.on) return;
    this.on = true;
    this.saved = { position: this.camera.position.clone(), quaternion: this.camera.quaternion.clone() };
    this.colliders = this.deps.colliders();
    this.camera.rotation.order = 'YXZ';
    const dx = lookAt.x - eye.x;
    const dz = lookAt.z - eye.z;
    this.yaw = Math.atan2(-dx, -dz);
    this.pitch = -0.04;
    this.camera.position.set(eye.x, this.deps.groundY(eye.x, eye.z) + EYE_HEIGHT, eye.z);
    this.applyLook();
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    this.canvas.addEventListener('pointerdown', this.onDown);
    window.addEventListener('pointermove', this.onMove);
    window.addEventListener('pointerup', this.onUp);
  }

  stop(): void {
    if (!this.on) return;
    this.on = false;
    this.keys.clear();
    this.dragging = false;
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    this.canvas.removeEventListener('pointerdown', this.onDown);
    window.removeEventListener('pointermove', this.onMove);
    window.removeEventListener('pointerup', this.onUp);
    this.camera.rotation.order = 'XYZ';
    if (this.saved) {
      this.camera.position.copy(this.saved.position);
      this.camera.quaternion.copy(this.saved.quaternion);
    }
    this.saved = null;
  }

  /** Scripting hook: stand at (x, z) facing lookAt while walking. */
  place(eye: THREE.Vector3, lookAt: THREE.Vector3): void {
    if (!this.on) return;
    this.yaw = Math.atan2(-(lookAt.x - eye.x), -(lookAt.z - eye.z));
    this.pitch = -0.04;
    this.camera.position.set(eye.x, this.deps.groundY(eye.x, eye.z) + EYE_HEIGHT, eye.z);
    this.applyLook();
  }

  /** Test and scripting hook: move relative to the facing direction by `forward`/`right` metres. */
  step(forward: number, right: number): void {
    this.move(forward, right);
  }

  /** Test hook: turn by `dyaw` radians. */
  turn(dyaw: number): void {
    this.yaw += dyaw;
    this.applyLook();
  }

  update(dt: number): void {
    if (!this.on) return;
    let f = 0;
    let r = 0;
    if (this.keys.has('w') || this.keys.has('arrowup')) f += 1;
    if (this.keys.has('s') || this.keys.has('arrowdown')) f -= 1;
    if (this.keys.has('d')) r += 1;
    if (this.keys.has('a')) r -= 1;
    if (this.keys.has('arrowleft')) this.yaw += 1.6 * dt;
    if (this.keys.has('arrowright')) this.yaw -= 1.6 * dt;
    if (f !== 0 || r !== 0) {
      const len = Math.hypot(f, r);
      const speed = (this.keys.has('shift') ? RUN : 1) * SPEED * dt;
      this.move((f / len) * speed, (r / len) * speed);
    }
    this.applyLook();
  }

  private applyLook(): void {
    this.pitch = Math.max(-1.2, Math.min(1.2, this.pitch));
    this.camera.rotation.set(this.pitch, this.yaw, 0);
  }

  private blocked(from: THREE.Vector3, dx: number, dz: number): boolean {
    const len = Math.hypot(dx, dz);
    if (len < 1e-6) return false;
    const dir = new THREE.Vector3(dx / len, 0, dz / len);
    // two heights: knee (tables, counters) and chest (walls, doors)
    for (const h of [0.35, 1.1]) {
      const origin = new THREE.Vector3(from.x, this.camera.position.y - EYE_HEIGHT + h, from.z);
      this.ray.set(origin, dir);
      this.ray.far = len + RADIUS;
      if (this.colliders.length && this.ray.intersectObjects(this.colliders as THREE.Object3D[], true).length > 0) return true;
    }
    return false;
  }

  private move(forward: number, right: number): void {
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    // yaw 0 faces -z
    const dx = -sin * forward + cos * right;
    const dz = -cos * forward - sin * right;
    const p = this.camera.position;
    let nx = p.x;
    let nz = p.z;
    if (!this.blocked(p, dx, dz)) {
      nx += dx;
      nz += dz;
    } else if (!this.blocked(p, dx, 0)) nx += dx;
    else if (!this.blocked(p, 0, dz)) nz += dz;
    p.set(nx, this.deps.groundY(nx, nz) + EYE_HEIGHT, nz);
  }

  // ------------------------------------------------------------------ input
  private onKeyDown = (e: KeyboardEvent) => {
    if (isTyping(e.target)) return;
    const k = e.key.toLowerCase();
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'].includes(k)) {
      this.keys.add(k);
      if (k.startsWith('arrow')) e.preventDefault();
    }
  };
  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.key.toLowerCase());
  };
  private onBlur = () => {
    this.keys.clear();
    this.dragging = false;
  };
  private onDown = (e: PointerEvent) => {
    if (e.button === 0 || e.button === 2) this.dragging = true;
  };
  private onMove = (e: PointerEvent) => {
    if (!this.dragging) return;
    this.yaw -= e.movementX * 0.0035;
    this.pitch -= e.movementY * 0.0035;
    this.applyLook();
  };
  private onUp = () => {
    this.dragging = false;
  };
}
