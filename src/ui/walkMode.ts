// Vendored UNMODIFIED from branch ux-sprint-1124 (Kilo's Walk Mode, commit a6de431), authored in this repository (MIT, Malak Bassam Abdulghani).
import * as THREE from 'three';
import { isTypingTarget } from './dom';

export interface WalkModeConfig {
  /** Movement speed in meters per second. */
  speed: number;
  /** Mouse look sensitivity. */
  sensitivity: number;
  /** Camera height in meters (eye level). */
  eyeHeight: number;
  /** Minimum pitch (looking down) in radians. */
  minPitch: number;
  /** Maximum pitch (looking up) in radians. */
  maxPitch: number;
  /** Whether to enable collision detection. */
  collisionEnabled: boolean;
  /** Collision radius in meters. */
  collisionRadius: number;
  /** Step height for climbing small obstacles. */
  stepHeight: number;
  /** Whether to enable jumping (not recommended for exhibition). */
  enableJump: boolean;
  /** Whether to enable sprinting with Shift (not recommended for exhibition). */
  enableSprint: boolean;
}

export const DEFAULT_WALK_MODE_CONFIG: WalkModeConfig = {
  speed: 3.0,
  sensitivity: 0.002,
  eyeHeight: 1.6,
  minPitch: -Math.PI / 2 + 0.01,
  maxPitch: Math.PI / 2 - 0.01,
  collisionEnabled: true,
  collisionRadius: 0.3,
  stepHeight: 0.5,
  enableJump: false,
  enableSprint: false,
};

export type WalkModeState = 'inactive' | 'entering' | 'active' | 'exiting';

export interface WalkModeEvents {
  onEnter?: () => void;
  onExit?: () => void;
  onError?: (error: Error) => void;
}

export class WalkMode {
  private readonly camera: THREE.Camera;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly config: WalkModeConfig;
  private readonly events: WalkModeEvents;

  private state: WalkModeState = 'inactive';
  private yaw = 0;
  private pitch = 0;
  private velocity = new THREE.Vector3();
  private moveForward = false;
  private moveBackward = false;
  private moveLeft = false;
  private moveRight = false;
  private canJump = false;
  private readonly scene: THREE.Scene | null = null;

  private readonly keyMap: Map<string, () => void> = new Map();
  private readonly pointerLockChangeHandler = this.onPointerLockChange.bind(this);
  private readonly pointerLockErrorHandler = this.onPointerLockError.bind(this);
  private readonly keyDownHandler = this.onKeyDown.bind(this);
  private readonly keyUpHandler = this.onKeyUp.bind(this);
  private readonly mouseMoveHandler = this.onMouseMove.bind(this);
  private readonly clickHandler = this.onClick.bind(this);

  constructor(
    camera: THREE.Camera,
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene | null = null,
    config: Partial<WalkModeConfig> = {},
    events: WalkModeEvents = {}
  ) {
    this.camera = camera;
    this.renderer = renderer;
    this.scene = scene;
    this.config = { ...DEFAULT_WALK_MODE_CONFIG, ...config };
    this.events = events;

    this.setupKeyMap();
  }

  private setupKeyMap(): void {
    this.keyMap.set('KeyW', () => { this.moveForward = true; });
    this.keyMap.set('ArrowUp', () => { this.moveForward = true; });
    this.keyMap.set('KeyS', () => { this.moveBackward = true; });
    this.keyMap.set('ArrowDown', () => { this.moveBackward = true; });
    this.keyMap.set('KeyA', () => { this.moveLeft = true; });
    this.keyMap.set('ArrowLeft', () => { this.moveLeft = true; });
    this.keyMap.set('KeyD', () => { this.moveRight = true; });
    this.keyMap.set('ArrowRight', () => { this.moveRight = true; });

    if (this.config.enableJump) {
      this.keyMap.set('Space', () => { this.jump(); });
    }

    if (this.config.enableSprint) {
      this.keyMap.set('ShiftLeft', () => { this.velocity.multiplyScalar(1.5); });
      this.keyMap.set('ShiftRight', () => { this.velocity.multiplyScalar(1.5); });
    }
  }

  /** Enter Walk Mode - request pointer lock and initialize state. */
  async enter(): Promise<void> {
    if (this.state !== 'inactive') return;

    this.state = 'entering';

    try {
      const canvas = this.renderer.domElement;
      await canvas.requestPointerLock();

      // Initialize yaw/pitch from current camera orientation
      const direction = new THREE.Vector3();
      this.camera.getWorldDirection(direction);
      this.yaw = Math.atan2(direction.x, direction.z);
      this.pitch = Math.asin(Math.max(-1, Math.min(1, direction.y)));

      this.velocity.set(0, 0, 0);

      this.attachListeners();
      this.state = 'active';
      this.events.onEnter?.();
    } catch (error) {
      this.state = 'inactive';
      this.events.onError?.(error as Error);
      throw error;
    }
  }

  /** Exit Walk Mode - release pointer lock and clean up. */
  exit(): void {
    if (this.state === 'inactive') return;

    this.state = 'exiting';
    this.detachListeners();
    document.exitPointerLock();
    this.state = 'inactive';
    this.events.onExit?.();
  }

  /** Update walk mode - call every frame with delta time in seconds. */
  update(deltaTime: number): void {
    if (this.state !== 'active') return;

    const speed = this.config.speed;
    const direction = new THREE.Vector3();

    if (this.moveForward) direction.z -= 1;
    if (this.moveBackward) direction.z += 1;
    if (this.moveLeft) direction.x -= 1;
    if (this.moveRight) direction.x += 1;

    direction.normalize();

    // Apply yaw rotation to movement direction
    const forward = new THREE.Vector3(
      -Math.sin(this.yaw),
      0,
      -Math.cos(this.yaw)
    );
    const right = new THREE.Vector3(
      Math.cos(this.yaw),
      0,
      -Math.sin(this.yaw)
    );

    const moveDelta = new THREE.Vector3();
    if (direction.z !== 0) moveDelta.addScaledVector(forward, -direction.z);
    if (direction.x !== 0) moveDelta.addScaledVector(right, direction.x);

    moveDelta.multiplyScalar(speed);

    // Apply gravity
    this.velocity.y -= 9.8 * deltaTime;

    // Collision detection - check horizontal movement
    if (this.config.collisionEnabled && this.scene && (moveDelta.x !== 0 || moveDelta.z !== 0)) {
      const horizontalDelta = new THREE.Vector3(moveDelta.x, 0, moveDelta.z).multiplyScalar(deltaTime);
      if (!this.checkCollision(horizontalDelta)) {
        this.camera.position.add(horizontalDelta);
      }
    } else {
      this.camera.position.addScaledVector(new THREE.Vector3(moveDelta.x, 0, moveDelta.z), deltaTime);
    }

    // Apply vertical movement (gravity/jump)
    this.camera.position.y += this.velocity.y * deltaTime;

    // Clamp camera height (eye level)
    if (this.camera.position.y < this.config.eyeHeight) {
      this.camera.position.y = this.config.eyeHeight;
      this.velocity.y = 0;
      this.canJump = true;
    }

    // Apply mouse look rotation
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.y = this.yaw;
    this.camera.rotation.x = this.pitch;
  }

  /** Check for collision in the given horizontal direction. */
  private checkCollision(delta: THREE.Vector3): boolean {
    if (!this.scene) return false;

    const origin = this.camera.position.clone();
    origin.y = this.config.eyeHeight; // Cast from eye level
    const dir = delta.clone().normalize();
    const distance = delta.length() + this.config.collisionRadius;

    const raycaster = new THREE.Raycaster(origin, dir, 0, distance);
    const intersects = raycaster.intersectObjects(this.scene.children, true);

    for (const hit of intersects) {
      const obj = hit.object;
      // Skip the ground plane and non-solid objects
      if (obj.userData?.walkable === false) continue;
      if (obj === this.camera) continue;
      // Allow passing through if it's a door or opening
      if (obj.userData?.isDoor === true) continue;
      return true; // Collision detected
    }
    return false; // No collision
  }

  /** Handle mouse movement for camera look. */
  private onMouseMove(event: MouseEvent): void {
    if (this.state !== 'active') return;

    this.yaw -= event.movementX * this.config.sensitivity;
    this.pitch -= event.movementY * this.config.sensitivity;

    // Clamp pitch
    this.pitch = Math.max(this.config.minPitch, Math.min(this.config.maxPitch, this.pitch));
  }

  /** Handle keyboard down events. */
  private onKeyDown(event: KeyboardEvent): void {
    if (this.state !== 'active') return;
    if (isTypingTarget(event.target)) return;

    const handler = this.keyMap.get(event.code);
    if (handler) {
      event.preventDefault();
      handler();
    }
  }

  /** Handle keyboard up events. */
  private onKeyUp(event: KeyboardEvent): void {
    if (this.state !== 'active') return;

    switch (event.code) {
      case 'KeyW':
      case 'ArrowUp':
        this.moveForward = false;
        break;
      case 'KeyS':
      case 'ArrowDown':
        this.moveBackward = false;
        break;
      case 'KeyA':
      case 'ArrowLeft':
        this.moveLeft = false;
        break;
      case 'KeyD':
      case 'ArrowRight':
        this.moveRight = false;
        break;
      case 'ShiftLeft':
      case 'ShiftRight':
        if (this.config.enableSprint) {
          this.velocity.multiplyScalar(1 / 1.5);
        }
        break;
    }
  }

  /** Handle pointer lock change. */
  private onPointerLockChange(): void {
    if (document.pointerLockElement !== this.renderer.domElement) {
      if (this.state === 'active') {
        this.exit();
      }
    }
  }

  /** Handle pointer lock error. */
  private onPointerLockError(): void {
    this.state = 'inactive';
    this.events.onError?.(new Error('Pointer lock failed'));
  }

  /** Handle canvas click to request pointer lock. */
  private onClick(): void {
    if (this.state === 'inactive') {
      this.enter().catch(() => {});
    }
  }

  /** Jump action. */
  private jump(): void {
    if (this.canJump && this.state === 'active') {
      this.velocity.y = 8;
      this.canJump = false;
    }
  }

  /** Attach event listeners. */
  private attachListeners(): void {
    document.addEventListener('pointerlockchange', this.pointerLockChangeHandler);
    document.addEventListener('pointerlockerror', this.pointerLockErrorHandler);
    document.addEventListener('keydown', this.keyDownHandler);
    document.addEventListener('keyup', this.keyUpHandler);
    document.addEventListener('mousemove', this.mouseMoveHandler);
    this.renderer.domElement.addEventListener('click', this.clickHandler);
  }

  /** Detach event listeners. */
  private detachListeners(): void {
    document.removeEventListener('pointerlockchange', this.pointerLockChangeHandler);
    document.removeEventListener('pointerlockerror', this.pointerLockErrorHandler);
    document.removeEventListener('keydown', this.keyDownHandler);
    document.removeEventListener('keyup', this.keyUpHandler);
    document.removeEventListener('mousemove', this.mouseMoveHandler);
    this.renderer.domElement.removeEventListener('click', this.clickHandler);
  }

  /** Get current state. */
  getState(): WalkModeState {
    return this.state;
  }

  /** Check if walk mode is active. */
  isActive(): boolean {
    return this.state === 'active';
  }

  /** Get current velocity for debugging. */
  getVelocity(): THREE.Vector3 {
    return this.velocity.clone();
  }

  /** Set position safely (e.g., after teleport). */
  setPosition(position: THREE.Vector3): void {
    this.camera.position.copy(position);
    this.camera.position.y = Math.max(this.camera.position.y, this.config.eyeHeight);
    this.velocity.set(0, 0, 0);
  }

  /** Dispose and clean up. */
  dispose(): void {
    if (this.state !== 'inactive') {
      this.exit();
    }
    this.detachListeners();
  }
}

/**
 * WalkModeUI - Provides UI elements for Walk Mode instructions and controls.
 */
export class WalkModeUI {
  private readonly container: HTMLElement;
  private readonly walkMode: WalkMode;
  private readonly helpElement: HTMLElement;
  private readonly stopButton: HTMLButtonElement;
  private readonly instructionsElement: HTMLElement;

  constructor(walkMode: WalkMode, host: HTMLElement) {
    this.walkMode = walkMode;
    this.container = host;

    this.helpElement = this.createHelpElement();
    this.stopButton = this.createStopButton();
    this.instructionsElement = this.createInstructionsElement();

    this.container.appendChild(this.helpElement);
    this.helpElement.appendChild(this.instructionsElement);
    this.helpElement.appendChild(this.stopButton);

    this.updateVisibility();
  }

  private createHelpElement(): HTMLElement {
    const el = document.createElement('div');
    el.className = 'ww-walkmode-help';
    el.style.cssText = `
      position: fixed;
      top: 16px;
      right: 16px;
      z-index: 1000;
      pointer-events: none;
      transition: opacity 0.3s ease;
    `;
    return el;
  }

  private createInstructionsElement(): HTMLElement {
    const el = document.createElement('div');
    el.className = 'ww-walkmode-instructions';
    el.style.cssText = `
      background: rgba(0, 0, 0, 0.8);
      color: white;
      padding: 12px 16px;
      border-radius: 8px;
      font-family: system-ui, sans-serif;
      font-size: 13px;
      line-height: 1.6;
      pointer-events: auto;
      backdrop-filter: blur(4px);
    `;
    el.innerHTML = `
      <strong>Walk Mode Active</strong><br>
      Click to enter Walk Mode<br>
      <kbd style="background:rgba(255,255,255,0.2);padding:2px 6px;border-radius:4px;">W</kbd> <kbd style="background:rgba(255,255,255,0.2);padding:2px 6px;border-radius:4px;">A</kbd> <kbd style="background:rgba(255,255,255,0.2);padding:2px 6px;border-radius:4px;">S</kbd> <kbd style="background:rgba(255,255,255,0.2);padding:2px 6px;border-radius:4px;">D</kbd> / Arrows: Move<br>
      <kbd style="background:rgba(255,255,255,0.2);padding:2px 6px;border-radius:4px;">Mouse</kbd>: Look around<br>
      <kbd style="background:rgba(255,255,255,0.2);padding:2px 6px;border-radius:4px;">Esc</kbd>: Exit Walk Mode
    `;
    return el;
  }

  private createStopButton(): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.className = 'ww-walkmode-stop';
    btn.textContent = 'Stop Walking';
    btn.style.cssText = `
      margin-top: 8px;
      padding: 8px 16px;
      background: #e53935;
      color: white;
      border: none;
      border-radius: 4px;
      cursor: pointer;
      font-weight: 500;
      font-size: 13px;
      pointer-events: auto;
    `;
    btn.addEventListener('click', () => this.walkMode.exit());
    return btn;
  }

  updateVisibility(): void {
    if (this.walkMode.isActive()) {
      this.helpElement.style.opacity = '1';
      this.helpElement.style.pointerEvents = 'auto';
    } else {
      this.helpElement.style.opacity = '0';
      this.helpElement.style.pointerEvents = 'none';
    }
  }

  /** Call this in the render loop to update UI visibility. */
  tick(): void {
    this.updateVisibility();
  }

  /** Remove UI elements. */
  dispose(): void {
    this.helpElement.remove();
  }
}

/**
 * Factory function to create a complete Walk Mode system.
 */
export function createWalkModeSystem(
  camera: THREE.Camera,
  renderer: THREE.WebGLRenderer,
  host: HTMLElement,
  scene: THREE.Scene | null = null,
  config?: Partial<WalkModeConfig>,
  events?: WalkModeEvents
): { walkMode: WalkMode; ui: WalkModeUI } {
  const walkMode = new WalkMode(camera, renderer, scene, config, events);
  const ui = new WalkModeUI(walkMode, host);
  return { walkMode, ui };
}