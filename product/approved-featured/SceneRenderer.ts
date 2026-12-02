import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { Entity, EntityId, VisualComponent, World } from '../../src/core/types';
import { createArchetype, type ArchetypeInstance } from '../../src/render/archetypes';
import { createEnvironment, disposeObject, FOG_COLOR, FOG_DENSITY, type Environment } from '../../src/render/environment';
import { createWorldgenLayer, type WorldgenLayer } from '../../src/render/worldgen-layer';
import { forgetDaylightIbl, loadDaylightIbl } from '../../src/render/scenekit-ibl';
import { WalkController } from '../../src/render/walk';
import type { WorldgenSceneEnvironment } from '../../src/worldgen/sceneEnvironment';
import { disposeSharedTextures } from '../../src/render/textures';
import { gpuInfoOf, type GpuInfo } from '../../src/render/gpu';
import { exportSceneToGltf, type GltfExportFailure, type GltfExportSuccess } from '../../src/render/gltfExport';

export type QualityMode = 'cinematic' | 'performance';

import type { WorldTransition } from '../../src/core/presentation';
import type { FuturePreview } from '../../src/render/future-preview';

interface MorphTween {
  readonly id: EntityId;
  readonly binding: Binding;
  readonly fromPos: THREE.Vector3;
  readonly toPos: THREE.Vector3;
  readonly fromScale: THREE.Vector3;
  readonly toScale: THREE.Vector3;
  readonly start: number;
  readonly duration: number;
}

interface FutureTween {
  readonly id: EntityId;
  readonly binding: Binding;
  readonly fromPos: THREE.Vector3;
  readonly toPos: THREE.Vector3;
  readonly fromScale: THREE.Vector3;
  readonly toScale: THREE.Vector3;
  readonly start: number;
  readonly duration: number;
}

export interface RendererCallbacks {
  onSelect(id: EntityId | null): void;
  onHover?(id: EntityId | null, clientX: number, clientY: number): void;
  onContextLost?(): void;
  onContextRestored?(): void;
}

export interface RenderStats {
  readonly fps: number;
  readonly drawCalls: number;
  readonly triangles: number;
  readonly entities: number;
}

/** Plain-number camera state (not a live `THREE` object reference). See `getCameraState()`. */
export interface CameraState {
  readonly position: readonly [number, number, number];
  readonly target: readonly [number, number, number];
  readonly fov: number;
}

/** Plain-number scene bounds in world metres. See `getSceneBounds()`. */
export interface SceneBounds {
  readonly min: readonly [number, number, number];
  readonly max: readonly [number, number, number];
  readonly center: readonly [number, number, number];
  readonly size: readonly [number, number, number];
}

export class WebGLUnavailableError extends Error {
  override readonly name = 'WebGLUnavailableError';
  readonly webgl1: boolean;
  readonly webgl2: boolean;
  readonly reason: string;

  constructor(message: string, webgl1: boolean, webgl2: boolean, reason: string) {
    super(message);
    this.webgl1 = webgl1;
    this.webgl2 = webgl2;
    this.reason = reason;
  }
}

/**
 * Probes the canvas for WebGL support. Returns detailed availability info
 * so the caller can decide whether to fall back to WebGL1 or show a helpful
 * error. Never throws.
 */
export interface WebGLProbe {
  readonly webgl1: boolean;
  readonly webgl2: boolean;
  readonly reason: string;
}

export function probeWebGL(canvas?: HTMLCanvasElement): WebGLProbe {
  const c = canvas ?? document.createElement('canvas');
  let gl2: WebGL2RenderingContext | null = null;
  let gl1: WebGLRenderingContext | null = null;
  let reason = 'unknown';
  // A probe context on our own throwaway canvas must be released at once.
  // Otherwise every session start (Build, Restore, Import) leaks one live
  // context until garbage collection; browsers cap live contexts (Chrome: 16)
  // and evict the OLDEST, which is the studio's real viewport. Repeated
  // losses can then make the browser block WebGL for the page entirely.
  // A caller-supplied canvas is left alone: it may be in use.
  const release = (gl: WebGLRenderingContext | WebGL2RenderingContext) => {
    if (canvas) return;
    try {
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    } catch {
      /* released at garbage collection instead */
    }
  };

  try {
    gl2 = c.getContext('webgl2') as WebGL2RenderingContext | null;
    if (gl2) {
      release(gl2);
      return { webgl1: true, webgl2: true, reason: 'webgl2 available' };
    }
  } catch (e) {
    reason = `webgl2 context creation threw: ${(e as Error).message}`;
  }

  try {
    gl1 = c.getContext('webgl') as WebGLRenderingContext | null;
    if (gl1) {
      release(gl1);
      return { webgl1: true, webgl2: false, reason: 'webgl2 unavailable; webgl1 available' };
    }
  } catch (e) {
    reason = `webgl1 context creation threw: ${(e as Error).message}`;
  }

  if (!gl2 && !gl1) {
    reason = 'no WebGL context available (hardware acceleration may be disabled or GPU drivers outdated)';
  }

  return { webgl1: false, webgl2: false, reason };
}

export function isWebGLAvailable(): boolean {
  return probeWebGL().webgl2;
}

interface Binding {
  entity: Entity;
  readonly root: THREE.Group;
  readonly instance: ArchetypeInstance;
  light: THREE.PointLight | null;
}

interface CameraTween {
  readonly fromPos: THREE.Vector3;
  readonly toPos: THREE.Vector3;
  readonly fromTarget: THREE.Vector3;
  readonly toTarget: THREE.Vector3;
  readonly start: number;
  readonly duration: number;
}

const HOME_TARGET = new THREE.Vector3(0, 10, 0);
const HOME_POSITION = new THREE.Vector3(52, 22, 58);
const INTRO_POSITION = new THREE.Vector3(120, 55, 135);
const CLICK_TOLERANCE_PX = 5;
const DEFAULT_EXPOSURE = 1.05;

const easeInOutCubic = (k: number) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);

/**
 * Renders a World with three.js. The renderer is a pure observer of world
 * state: it never mutates the World and reports user intent (selection) via
 * callbacks. Presentation-only animation never feeds back into state.
 */
export class SceneRenderer {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly controls: OrbitControls;
  private environment: Environment;
  private readonly entityRoot = new THREE.Group();
  private readonly bindings = new Map<string, Binding>();
  private readonly raycaster = new THREE.Raycaster();
  private readonly ndc = new THREE.Vector2();
  private marker: THREE.Group;
  private readonly markerMaterials: THREE.MeshBasicMaterial[] = [];
  private readonly resizeObserver: ResizeObserver;
  private readonly timer = new THREE.Timer();
  private composer: EffectComposer | null = null;
  private quality: QualityMode = 'cinematic';
  private selectedId: EntityId | null = null;
  private hoveredId: EntityId | null = null;
  private pointerDown: { x: number; y: number } | null = null;
  private pendingHover: { x: number; y: number } | null = null;
  private tween: CameraTween | null = null;
  private fps = 60;
  private disposed = false;
  private contextLost = false;
  private webglVersion: number;
  /** Last committed world snapshot, used to rebuild the scene after context restore. */
  private lastWorld: World | null = null;
  /** WorldGen terrain/water/paths (null for hand-built worlds such as the Crystal Kingdom). */
  private worldgenEnv: WorldgenSceneEnvironment | null = null;
  /**
   * Flat-floor interior walk start (2026-11-29, Guided Walk renderer fix): engine-built interiors
   * (homes, clinics, museums, labs from `src/engine/**`) have no WorldgenSceneEnvironment — they
   * are hand-authored rooms, not generated terrain — so `worldgenEnv` is correctly null for them.
   * `groundHeight()` already returns a safe flat 0 and `collectColliders()` is already
   * environment-independent; only `canWalk()`/`enterWalk()` required a ground layer to start.
   * This additive, optional field lets the caller (main.ts, which already knows a scene came
   * from the shared engine) supply the one thing an interior is missing: where to start standing.
   * WorldGen terrain behaviour (`worldgenEnv` present) is completely unchanged.
   */
  private interiorWalkStart: { readonly position: THREE.Vector3; readonly target: THREE.Vector3 } | null = null;
  /** Mirrors `environment.setInteriorMode()`'s current state, so a context-restore rebuild (which creates a fresh `Environment`) can reapply it. */
  private interiorMode = false;
  private worldgenLayer: WorldgenLayer | null = null;
  /** Photoreal scene worlds: image-based daylight, no bloom, Walk mode available. */
  private realistic = false;
  private iblRequest = 0;
  private bloomPass: UnrealBloomPass | null = null;
  private readonly walkCtl: WalkController;
  /** Where Reset view and the intro flight go. Defaults to the Crystal Kingdom framing. */
  private readonly homePosition = HOME_POSITION.clone();
  private readonly homeTarget = HOME_TARGET.clone();
  /** Canvas element owned by the renderer; exposed so the shell can re-attach it after a fallback. */
  public readonly domElement: HTMLCanvasElement;

  /** World Morph transition state (renderer side, Kilo Code). */
  private morphTweens = new Map<EntityId, MorphTween>();
  private morphStartTime = 0;
  private morphDuration = 0;
  private morphCancelled = false;

  /** Parallel Futures preview state (renderer side, Kilo Code). */
  private futureTweens = new Map<EntityId, FutureTween>();
  private futureStartTime = 0;
  private futureDuration = 0;
  private futureCancelled = false;
  private futureBaseline: World | null = null;

  constructor(
    private readonly container: HTMLElement,
    private readonly callbacks: RendererCallbacks,
    private readonly seed: number,
  ) {
    const probe = probeWebGL();
    let webglVersion = 2;
    if (!probe.webgl2) {
      if (probe.webgl1) {
        webglVersion = 1;
        console.warn('WebGL2 unavailable; falling back to WebGL1:', probe.reason);
      } else {
        throw new WebGLUnavailableError(
          `WebGL is not available in this browser: ${probe.reason}`,
          probe.webgl1,
          probe.webgl2,
          probe.reason,
        );
      }
    }

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance',
        stencil: false,
      });
    } catch (error) {
      if (webglVersion === 1) {
        // WebGL1 fallback: try once more with a minimal context.
        try {
          renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'default', stencil: false });
        } catch (e2) {
          throw new WebGLUnavailableError(
            `Could not create a WebGL context: ${(e2 as Error).message}`,
            probe.webgl1,
            probe.webgl2,
            probe.reason,
          );
        }
      } else {
        throw new WebGLUnavailableError(
          `Could not create a WebGL context: ${(error as Error).message}`,
          probe.webgl1,
          probe.webgl2,
          probe.reason,
        );
      }
    }
    this.renderer = renderer;
    this.webglVersion = webglVersion;
    this.domElement = renderer.domElement;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = DEFAULT_EXPOSURE;
    renderer.shadowMap.enabled = true;
    // PCFSoftShadowMap was removed in three r0.18x; PCF is the supported soft-edged option.
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.info.autoReset = false;
    renderer.domElement.className = 'ww-canvas';
    renderer.domElement.setAttribute('aria-label', 'WORLDWEAVER 3D viewport');
    container.appendChild(renderer.domElement);

    this.camera = new THREE.PerspectiveCamera(42, 1, 0.5, 1400);
    this.scene.fog = new THREE.FogExp2(FOG_COLOR.getHex(), FOG_DENSITY);
    this.scene.background = FOG_COLOR.clone();

    this.environment = createEnvironment(seed);
    this.scene.add(this.environment.group);
    this.entityRoot.name = 'entities';
    this.scene.add(this.entityRoot);
    this.marker = this.createMarker();
    this.scene.add(this.marker);

    this.controls = new OrbitControls(this.camera, renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 6;
    this.controls.maxDistance = 220;
    this.controls.minPolarAngle = 0.05;
    this.controls.maxPolarAngle = Math.PI * 0.52;
    this.controls.screenSpacePanning = true;
    // Explicit, reliable mapping for mouse, trackpad and touch (owner defect: trackpad
    // rotate/pan unreliable). Left = orbit (switchable to pan), middle = zoom, right = pan;
    // one-finger touch = orbit, two-finger = zoom + pan. Arrow keys pan the camera.
    this.controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
    this.controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
    this.controls.listenToKeyEvents(window);
    this.controls.target.copy(HOME_TARGET);
    this.controls.addEventListener('start', this.cancelTween);
    this.walkCtl = new WalkController(this.camera, renderer.domElement, { colliders: () => this.collectColliders(), groundY: (x, z) => this.groundHeight(x, z) });

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    this.camera.position.copy(reducedMotion ? HOME_POSITION : INTRO_POSITION);
    this.camera.lookAt(HOME_TARGET);
    if (!reducedMotion) this.flyTo(HOME_POSITION, HOME_TARGET, 3.4);

    const canvas = renderer.domElement;
    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('pointerup', this.onPointerUp);
    canvas.addEventListener('pointermove', this.onPointerMove);
    canvas.addEventListener('pointerleave', this.onPointerLeave);
    canvas.addEventListener('dblclick', this.onDoubleClick);
    canvas.addEventListener('webglcontextlost', this.onContextLost);
    canvas.addEventListener('webglcontextrestored', this.onContextRestored);

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.setQuality('cinematic');
    renderer.setAnimationLoop(this.frame);
  }

  // ---------------------------------------------------------------- public API

  /** Reconciles the scene with a world snapshot. Cheap for unchanged entities. */
  sync(world: World): void {
    this.lastWorld = world;
    const seen = new Set<string>();
    for (const id of world.order) {
      const entity = world.entities[id];
      if (!entity) continue;
      seen.add(id);
      let binding = this.bindings.get(id);
      if (!binding) {
        binding = this.createBinding(entity);
        this.bindings.set(id, binding);
        this.applyEntity(binding, entity, true);
      } else if (binding.entity !== entity) {
        this.applyEntity(binding, entity, false);
      }
      const parent = (entity.parentId && this.bindings.get(entity.parentId)?.root) || this.entityRoot;
      if (binding.root.parent !== parent) parent.add(binding.root);
    }
    for (const [id, binding] of this.bindings) {
      if (!seen.has(id)) {
        this.destroyBinding(binding);
        this.bindings.delete(id);
      }
    }
    if (this.selectedId && !this.bindings.has(this.selectedId)) this.selectedId = null;
    this.refreshMarker();
  }

  setSelection(id: EntityId | null): void {
    this.selectedId = id && this.bindings.has(id) ? id : null;
    this.refreshMarker();
  }

  /** Temporarily shows a visual without changing world state (e.g. while dragging a slider). */
  previewVisual(id: EntityId, visual: VisualComponent): void {
    this.bindings.get(id)?.instance.applyVisual(visual);
  }

  /** Restores the committed visual after a cancelled or rejected preview. */
  revertPreview(id: EntityId): void {
    const binding = this.bindings.get(id);
    const visual = binding?.entity.components.visual;
    if (binding && visual) binding.instance.applyVisual(visual);
  }

  focus(id: EntityId): void {
    const binding = this.bindings.get(id);
    if (!binding) return;
    const box = this.entityBounds(binding);
    if (box.isEmpty()) return;
    const sphere = box.getBoundingSphere(new THREE.Sphere());
    const distance = THREE.MathUtils.clamp(sphere.radius * 2.8, 10, 130);
    const direction = this.camera.position.clone().sub(this.controls.target).normalize();
    if (direction.y < 0.15) direction.setY(0.15).normalize();
    this.flyTo(sphere.center.clone().addScaledVector(direction, distance), sphere.center, 1.1);
  }

  /** Move the camera smoothly to a position looking at a target. Used by the HUMANOVA tour. */
  flyToPosition(position: THREE.Vector3, target: THREE.Vector3, seconds: number): void {
    this.flyTo(position, target, seconds);
  }

  /** Add a presentation-only object (e.g. NOVA) to the render scene. */
  addPresentationObject(obj: THREE.Object3D): void {
    this.scene.add(obj);
  }

  /** Remove a presentation-only object from the render scene. */
  removePresentationObject(obj: THREE.Object3D): void {
    this.scene.remove(obj);
  }

  /**
   * Presentation-only objects that should still block Walk mode (2026-11-29, HUMANOVA zone
   * integration): zone content (imported GLB rooms, procedural room shells) has no backing
   * `World` entity, so `collectColliders()` — which only reads `this.bindings` — never saw it,
   * letting a visitor walk straight through gallery walls, exam-room furniture, reception desks,
   * and so on. This is an explicit, separate collider list for exactly that content; outdoor
   * WorldGen terrain and entity-backed worlds are unaffected (they do not touch this list).
   */
  private readonly presentationColliders = new Set<THREE.Object3D>();

  /** Registers a presentation-only object (e.g. a HUMANOVA zone's room/furniture group) as solid for Walk mode collision. */
  addPresentationCollider(obj: THREE.Object3D): void {
    this.presentationColliders.add(obj);
  }

  /** Unregisters a presentation-only collider (e.g. when a zone is disposed). */
  removePresentationCollider(obj: THREE.Object3D): void {
    this.presentationColliders.delete(obj);
  }

  resetCamera(): void {
    this.flyTo(this.homePosition, this.homeTarget, 1.4);
  }

  /** Switches the primary drag action (left button / one-finger touch) between orbit and pan. */
  setNavigationMode(mode: 'orbit' | 'pan'): void {
    this.controls.mouseButtons.LEFT = mode === 'pan' ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE;
    this.controls.touches.ONE = mode === 'pan' ? THREE.TOUCH.PAN : THREE.TOUCH.ROTATE;
  }

  /** Keyboard/programmatic zoom (factor < 1 zooms in, > 1 zooms out), clamped to the controls' range. */
  zoomBy(factor: number): void {
    const offset = this.camera.position.clone().sub(this.controls.target).multiplyScalar(factor);
    const dist = offset.length();
    if (dist < this.controls.minDistance || dist > this.controls.maxDistance) return;
    this.camera.position.copy(this.controls.target).add(offset);
    this.controls.update();
  }

  /** Keyboard/programmatic orbit (radians). */
  orbitBy(dx: number, dy: number): void {
    const offset = this.camera.position.clone().sub(this.controls.target);
    const sph = new THREE.Spherical().setFromVector3(offset);
    sph.theta -= dx;
    sph.phi = THREE.MathUtils.clamp(sph.phi - dy, this.controls.minPolarAngle, this.controls.maxPolarAngle);
    offset.setFromSpherical(sph);
    this.camera.position.copy(this.controls.target).add(offset);
    this.controls.update();
  }

  /**
   * Flat-floor interior walk start (2026-11-29). Supplies the one thing an engine-built interior
   * (no WorldgenSceneEnvironment) is missing in order to walk: where to start standing and which
   * way to face, in world space. Pass null to clear it (e.g. when leaving an interior scene).
   * Does not create any geometry, fog or atmosphere change — those stay owned by
   * `setWorldgenEnvironment()` for outdoor WorldGen terrain.
   */
  setInteriorWalkStart(start: { readonly x: number; readonly z: number; readonly lookX: number; readonly lookZ: number } | null): void {
    this.interiorWalkStart = start ? { position: new THREE.Vector3(start.x, 0, start.z), target: new THREE.Vector3(start.lookX, 0, start.lookZ) } : null;
  }

  /**
   * Hides the Luminous Night backdrop (sea, sky, mist, mountains) for an engine-built interior
   * scene, which has no ocean and no outdoor sky of its own. `false` restores it (e.g. when
   * leaving an interior for Crystal Kingdom or a WorldGen terrain world).
   */
  setInteriorMode(hidden: boolean): void {
    this.interiorMode = hidden;
    this.environment.setInteriorMode(hidden);
  }

  /**
   * World-specific presentation profile (owner-approved correction). Does NOT add a second
   * light rig: architectural interiors reuse the environment's own interior fill
   * (`setInteriorMode(true)`), and fantasy/dusk worlds keep the original Luminous Night look.
   * Only the backdrop, exposure and bloom are tuned per profile to avoid overexposure.
   */
  setPresentationProfile(profile: 'original' | 'interior'): void {
    if (profile === 'interior') {
      this.setInteriorMode(true); // environment's built-in warm interior fill
      this.renderer.toneMappingExposure = DEFAULT_EXPOSURE;
      (this.scene.background as THREE.Color).set(0xdfe8f0);
      if (this.bloomPass) {
        this.bloomPass.strength = 0.3;
        this.bloomPass.threshold = 1.0;
      }
    } else {
      this.setInteriorMode(false); // original Luminous Night dusk backdrop
      this.renderer.toneMappingExposure = DEFAULT_EXPOSURE;
      (this.scene.background as THREE.Color).copy(FOG_COLOR);
      if (this.bloomPass) {
        this.bloomPass.strength = 0.55;
        this.bloomPass.threshold = 0.92;
      }
    }
  }

  /**
   * Shows (or, with null, removes) a WorldGen environment layer and moves the
   * home view to its opening shot. Presentation only: world entities are
   * unaffected and keep syncing through `sync()`.
   */
  setWorldgenEnvironment(env: WorldgenSceneEnvironment | null): void {
    this.worldgenLayer?.dispose();
    this.worldgenLayer = null;
    this.worldgenEnv = env;
    const fog = this.scene.fog as THREE.FogExp2;
    if (env) {
      this.worldgenLayer = createWorldgenLayer(env);
      this.worldgenLayer.setShadows(this.quality === 'cinematic');
      this.scene.add(this.worldgenLayer.group);
      this.homePosition.set(...env.home.position);
      this.homeTarget.set(...env.home.target);
      // Outdoor look: sun, sky, fog and exposure follow the world's time of day.
      const look = env.atmosphere;
      this.environment.setAtmosphere(look, { center: [0, env.yOffset, 0], radius: env.extent * 1.05 });
      fog.color.set(look.fogColor);
      fog.density = look.fogDensity;
      (this.scene.background as THREE.Color).set(look.fogColor);
      this.renderer.toneMappingExposure = look.exposure;
      this.controls.maxDistance = Math.max(220, env.extent * 2.4);
      this.setRealistic(env.realistic, env.atmosphere.preset);
    } else {
      this.setRealistic(false, 'day');
      this.homePosition.copy(HOME_POSITION);
      this.homeTarget.copy(HOME_TARGET);
      this.environment.setAtmosphere(null);
      fog.color.copy(FOG_COLOR);
      fog.density = FOG_DENSITY;
      (this.scene.background as THREE.Color).copy(FOG_COLOR);
      this.renderer.toneMappingExposure = DEFAULT_EXPOSURE;
      this.controls.maxDistance = 220;
    }
  }

  /** Switches the photoreal look (daylight IBL, no bloom) on or off. */
  private setRealistic(on: boolean, preset: string): void {
    this.realistic = on;
    if (this.bloomPass) this.bloomPass.enabled = !on;
    const request = ++this.iblRequest;
    if (!on) {
      this.scene.environment = null;
      return;
    }
    void loadDaylightIbl(this.renderer).then((texture) => {
      if (this.disposed || request !== this.iblRequest || !texture || !this.realistic) return;
      this.scene.environment = texture;
      this.baseEnvIntensity = preset === 'night' ? 0.12 : preset === 'day' ? 0.55 : 0.4;
      this.scene.environmentIntensity = this.baseEnvIntensity * this.indoorK;
    });
  }

  /** Sky and ground bounce light is unoccluded image-based light, so it is dimmed while the camera is inside a room. */
  private baseEnvIntensity = 0.55;
  private indoorK = 1;
  private indoorFill: THREE.AmbientLight | null = null;
  private cameraIndoors(): boolean {
    const p = this.camera.position;
    for (const b of this.bindings.values()) {
      const e = b.entity;
      if (e.kind !== 'room') continue;
      const tag = e.tags.find((t) => t.startsWith('wg-dims:'));
      const t = e.components.transform;
      if (!tag || !t) continue;
      const [w, d] = tag.slice(8).split(',').map(Number);
      if (!Number.isFinite(w) || !Number.isFinite(d)) continue;
      if (Math.abs(p.x - t.position[0]) < (w as number) / 2 && Math.abs(p.z - t.position[2]) < (d as number) / 2 && p.y > t.position[1] && p.y < t.position[1] + 2.7) return true;
    }
    return false;
  }
  private updateIndoorLight(dt: number): void {
    if (!this.realistic || !this.scene.environment) return;
    const target = this.cameraIndoors() ? 0.5 : 1;
    this.indoorK += (target - this.indoorK) * Math.min(1, dt * 3);
    this.scene.environmentIntensity = this.baseEnvIntensity * this.indoorK;
    // The sky light is blue-grey; indoors a warm ambient fill replaces the part that was dimmed.
    if (!this.indoorFill) {
      this.indoorFill = new THREE.AmbientLight('#ffe9d2', 0);
      this.scene.add(this.indoorFill);
    }
    this.indoorFill.intensity = Math.max(0, 1 - this.indoorK) * 1.1;
  }

  // ---------------------------------------------------------------- walking (eye level)

  /** Pauses (true) or resumes (false) rendering, e.g. while a full-screen viewer covers the studio. */
  setSuspended(on: boolean): void {
    if (this.disposed || this.contextLost) return;
    this.renderer.setAnimationLoop(on ? null : this.frame);
  }

  /**
   * True when the world on screen has a ground to walk on: either generated WorldGen terrain
   * (`worldgenEnv`) or a flat-floor engine interior that supplied a walk start
   * (`setInteriorWalkStart`). `groundHeight()` already returns a safe flat 0 for the interior
   * case and `collectColliders()` is environment-independent, so no other change was needed.
   */
  canWalk(): boolean {
    return this.worldgenEnv !== null || this.interiorWalkStart !== null;
  }

  isWalking(): boolean {
    return this.walkCtl.active;
  }

  /** Starts eye-level walking at the world's walk start. Returns false when there is no ground. */
  enterWalk(): boolean {
    const env = this.worldgenEnv;
    if (!env && !this.interiorWalkStart) return this.walkCtl.active;
    if (this.walkCtl.active) return this.walkCtl.active;
    this.cancelTween();
    this.controls.enabled = false;
    if (env) {
      const w = env.walk;
      const eye = new THREE.Vector3(...(w?.position ?? [env.home.target[0] + 14, 0, env.home.target[2] + 14]));
      const look = new THREE.Vector3(...(w?.target ?? env.home.target));
      this.walkCtl.start(eye, look);
    } else {
      // Flat-floor interior: groundHeight() already returns 0 here, so the y component of the
      // supplied start/target (always 0) is correct without any further adjustment.
      const start = this.interiorWalkStart!;
      this.walkCtl.start(start.position, start.target);
    }
    return true;
  }

  exitWalk(): void {
    if (!this.walkCtl.active) return;
    this.walkCtl.stop();
    this.controls.enabled = true;
  }

  /** Test and scripting hooks (presentation only). */
  walkStep(forward: number, right = 0): void {
    this.walkCtl.step(forward, right);
  }
  walkPlace(x: number, z: number, lookX: number, lookZ: number): void {
    this.walkCtl.place(new THREE.Vector3(x, 0, z), new THREE.Vector3(lookX, 0, lookZ));
  }
  walkTurn(radians: number): void {
    this.walkCtl.turn(radians);
  }

  private static readonly SOLID_KINDS = new Set(['building', 'room', 'furniture', 'appliance', 'vehicle', 'street', 'accessibility', 'tower', 'castle', 'temple', 'house', 'ruins', 'windmill', 'lighthouse', 'monument', 'bridge']);

  private collectColliders(): THREE.Object3D[] {
    const out: THREE.Object3D[] = [];
    for (const b of this.bindings.values()) if (b.root.visible && SceneRenderer.SOLID_KINDS.has(b.entity.kind)) out.push(b.root);
    for (const obj of this.presentationColliders) if (obj.visible) out.push(obj);
    return out;
  }

  /** Ground height (world y) from the environment heightfield; flat scenes are constant. */
  private groundHeight(x: number, z: number): number {
    const env = this.worldgenEnv;
    if (!env) return 0;
    const n = env.resolution;
    const E = env.extent;
    const fx = Math.min(n - 1.001, Math.max(0, ((x + E) / (2 * E)) * (n - 1)));
    const fz = Math.min(n - 1.001, Math.max(0, ((z + E) / (2 * E)) * (n - 1)));
    const x0 = Math.floor(fx);
    const z0 = Math.floor(fz);
    const tx = fx - x0;
    const tz = fz - z0;
    const h = (xi: number, zi: number) => env.heights[zi * n + xi] ?? 0;
    const top = h(x0, z0) * (1 - tx) + h(x0 + 1, z0) * tx;
    const bottom = h(x0, z0 + 1) * (1 - tx) + h(x0 + 1, z0 + 1) * tx;
    return top * (1 - tz) + bottom * tz + env.yOffset;
  }

  /**
   * Cinematic opening: starts high and wide behind the home view and glides
   * into it. Instant under prefers-reduced-motion. Any user camera input
   * cancels it (OrbitControls 'start' cancels tweens).
   */
  playIntro(seconds = 5): void {
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    if (reducedMotion) {
      this.cancelTween();
      this.camera.position.copy(this.homePosition);
      this.controls.target.copy(this.homeTarget);
      return;
    }
    const back = this.homePosition.clone().sub(this.homeTarget);
    const start = this.homeTarget.clone().addScaledVector(back, 1.9);
    start.y += back.length() * 0.45 + 18;
    this.camera.position.copy(start);
    this.controls.target.copy(this.homeTarget);
    this.flyTo(this.homePosition, this.homeTarget, seconds);
  }

  /** The outdoor look currently applied (for diagnostics and tests), or null. */
  getAtmosphereLabel(): string | null {
    return this.worldgenEnv?.atmosphere.label ?? null;
  }

  /** Id of the blueprint whose environment is shown, or null. */
  getWorldgenBlueprintId(): string | null {
    return this.worldgenLayer?.blueprintId ?? null;
  }

  setQuality(mode: QualityMode): void {
    this.quality = mode;
    const ratio = mode === 'cinematic' ? Math.min(window.devicePixelRatio || 1, 1.5) : 1;
    this.renderer.setPixelRatio(ratio);
    this.environment.setPixelRatio(ratio);
    this.environment.setShadows(mode === 'cinematic');
    this.worldgenLayer?.setShadows(mode === 'cinematic');
    if (mode === 'cinematic' && !this.composer) this.composer = this.buildComposer();
    if (mode === 'performance' && this.composer) {
      this.disposeComposer(this.composer);
      this.composer = null;
    }
    this.resize();
  }

  getQuality(): QualityMode {
    return this.quality;
  }

  getWebGLVersion(): number {
    return this.webglVersion;
  }

  /** Software or hardware WebGL, so performance results are labelled honestly. */
  getGpuInfo(): GpuInfo {
    return gpuInfoOf(this.renderer.getContext());
  }

  getStats(): RenderStats {
    return {
      fps: Math.round(this.fps),
      drawCalls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
      entities: this.bindings.size,
    };
  }

  /**
   * Current camera position, orbit target and field of view, as plain numbers (not a live
   * `THREE.Vector3`/`THREE.PerspectiveCamera` reference). Added for the HumanLens capture
   * provider (`src/director/humanlensCaptureAdapter.ts`), which needs to move the camera to
   * several viewpoints and restore the user's exact prior view afterward. Exposes only the four
   * numbers capture actually needs, not the camera or controls objects themselves, so a capture
   * caller cannot reach into renderer internals beyond this.
   */
  getCameraState(): CameraState {
    const p = this.camera.position;
    const t = this.controls.target;
    return { position: [p.x, p.y, p.z], target: [t.x, t.y, t.z], fov: this.camera.fov };
  }

  /**
   * Sets the camera position, orbit target and field of view instantly (no animated transition,
   * unlike `flyToPosition`), and updates the camera's projection matrix and controls. Used by the
   * HumanLens capture provider to move between viewpoints and to restore the prior state exactly.
   */
  setCameraState(state: CameraState): void {
    this.camera.position.set(state.position[0], state.position[1], state.position[2]);
    this.camera.fov = state.fov;
    this.camera.updateProjectionMatrix();
    this.controls.target.set(state.target[0], state.target[1], state.target[2]);
    this.controls.update();
  }

  /**
   * Axis-aligned bounds of everything currently in the scene (entities and, if present, the
   * WorldGen terrain layer), in world metres. Used by the HumanLens capture provider to frame an
   * overhead/overview shot without needing direct access to `entityRoot` or `worldgenLayer`.
   * Returns a small fixed box around the origin if the scene is empty, so a caller never has to
   * handle "no bounds" as a special case.
   */
  getSceneBounds(): SceneBounds {
    const box = new THREE.Box3();
    this.entityRoot.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh || !mesh.geometry) return;
      mesh.geometry.computeBoundingBox();
      if (mesh.geometry.boundingBox) box.union(mesh.geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld));
    });
    this.worldgenLayer?.group.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh || !mesh.geometry) return;
      mesh.geometry.computeBoundingBox();
      if (mesh.geometry.boundingBox) box.union(mesh.geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld));
    });
    if (box.isEmpty()) box.set(new THREE.Vector3(-20, 0, -20), new THREE.Vector3(20, 10, 20));
    const min = box.min;
    const max = box.max;
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    return {
      min: [min.x, min.y, min.z],
      max: [max.x, max.y, max.z],
      center: [center.x, center.y, center.z],
      size: [size.x, size.y, size.z],
    };
  }

  /**
   * Exports the current world (entities plus, when present, the WorldGen terrain
   * layer) to a binary glTF (`.glb`) buffer via the shared GLTFExporter module.
   * The selection marker, environment backdrop and other presentation-only
   * helpers are intentionally excluded. Never throws: failures are returned as a
   * typed result for the UI to report.
   */
  exportGlb(): Promise<GltfExportSuccess | GltfExportFailure> {
    const roots: THREE.Object3D[] = [this.entityRoot];
    if (this.worldgenLayer) roots.push(this.worldgenLayer.group);
    return exportSceneToGltf(roots);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.walkCtl.stop();
    this.cancelTransition();
    this.cancelFuture();
    this.renderer.setAnimationLoop(null);
    this.resizeObserver.disconnect();
    const canvas = this.renderer.domElement;
    canvas.removeEventListener('pointerdown', this.onPointerDown);
    canvas.removeEventListener('pointerup', this.onPointerUp);
    canvas.removeEventListener('pointermove', this.onPointerMove);
    canvas.removeEventListener('pointerleave', this.onPointerLeave);
    canvas.removeEventListener('dblclick', this.onDoubleClick);
    canvas.removeEventListener('webglcontextlost', this.onContextLost);
    canvas.removeEventListener('webglcontextrestored', this.onContextRestored);
    this.controls.removeEventListener('start', this.cancelTween);
    this.controls.dispose();
    for (const binding of this.bindings.values()) this.destroyBinding(binding);
    this.bindings.clear();
    this.environment.dispose();
    this.worldgenLayer?.dispose();
    this.worldgenLayer = null;
    this.marker.traverse(disposeObject);
    if (this.composer) this.disposeComposer(this.composer);
    disposeSharedTextures();
    this.renderer.dispose();
    // Releases the underlying WebGL context explicitly (WW-033; verified fix from Kilo's
    // ux-sprint-1124 @ b78d739, ported here since src/render/SceneRenderer.ts on this branch is
    // an earlier vendored copy that predates it). `dispose()` alone frees GPU resources but does
    // not guarantee the context itself is released promptly, which matters for repeated
    // create/destroy cycles (Restore, Import, HumanLens capture sessions) on the same page.
    this.renderer.forceContextLoss();
    canvas.remove();
  }

  // ---------------------------------------------------------------- bindings

  private createBinding(entity: Entity): Binding {
    const root = new THREE.Group();
    root.name = entity.name;
    root.userData.entityId = entity.id;
    const instance = createArchetype(entity);
    root.add(instance.body);
    return { entity, root, instance, light: null };
  }

  private applyEntity(binding: Binding, entity: Entity, initial: boolean): void {
    const { transform, visual, light } = entity.components;
    binding.root.position.set(...transform.position);
    binding.root.rotation.set(...transform.rotation);
    binding.instance.body.scale.set(...transform.scale);
    binding.root.name = entity.name;
    if (visual && (initial || visual !== binding.entity.components.visual)) {
      binding.instance.applyVisual(visual);
    }
    binding.root.visible = visual ? visual.visible : true;

    if (light && !binding.light) {
      binding.light = new THREE.PointLight(light.color, light.intensity, light.range, 2);
      (binding.instance.lightAnchor ?? binding.root).add(binding.light);
    } else if (!light && binding.light) {
      binding.light.removeFromParent();
      binding.light.dispose();
      binding.light = null;
    }
    if (light && binding.light) {
      // Presentation rule: a light is tinted by the entity's glow colour and
      // scales with glow intensity, so visual edits are visible in the lighting.
      binding.light.color.set(visual?.emissive ?? light.color);
      binding.light.intensity = light.intensity * (visual ? visual.emissiveIntensity / 4 : 1);
      binding.light.distance = light.range;
    }
    binding.entity = entity;
  }

  private destroyBinding(binding: Binding): void {
    binding.root.removeFromParent();
    binding.instance.body.traverse(disposeObject);
    binding.light?.dispose();
  }

  // ---------------------------------------------------------------- selection

  private createMarker(): THREE.Group {
    const group = new THREE.Group();
    group.name = 'selection-marker';
    group.visible = false;
    const make = (hex: string, k: number) => {
      const m = new THREE.MeshBasicMaterial({
        color: new THREE.Color(hex).multiplyScalar(k),
        transparent: true,
        depthTest: false,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      });
      this.markerMaterials.push(m);
      return m;
    };
    const cyan = make('#40e0ff', 2.4);
    const violet = make('#9b6bff', 2.0);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.97, 1.0, 128), cyan);
    const arc = new THREE.Mesh(new THREE.RingGeometry(1.07, 1.1, 128, 1, 0, Math.PI * 1.35), violet);
    ring.rotation.x = arc.rotation.x = -Math.PI / 2;
    group.add(ring, arc);
    for (let i = 0; i < 4; i++) {
      const tick = new THREE.Mesh(new THREE.PlaneGeometry(0.03, 0.12), cyan);
      const a = (i / 4) * Math.PI * 2;
      tick.position.set(Math.cos(a) * 1.0, 0, Math.sin(a) * 1.0);
      tick.rotation.set(-Math.PI / 2, 0, -a + Math.PI / 2);
      group.add(tick);
    }
    group.traverse((o) => (o.renderOrder = 999));
    return group;
  }

  private refreshMarker(): void {
    const binding = this.selectedId ? this.bindings.get(this.selectedId) : undefined;
    if (!binding || !isShown(binding.root)) {
      this.marker.visible = false;
      return;
    }
    const box = this.entityBounds(binding);
    if (box.isEmpty()) {
      this.marker.visible = false;
      return;
    }
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const origin = binding.root.getWorldPosition(new THREE.Vector3());
    const radius = Math.max(size.x, size.z) * 0.56 + 0.9;
    this.marker.position.set(center.x, origin.y + 0.12, center.z);
    this.marker.scale.setScalar(radius);
    this.marker.visible = true;
  }

  /** World-space bounds of an entity's own body, ignoring glows and beams. */
  private entityBounds(binding: Binding): THREE.Box3 {
    binding.root.updateWorldMatrix(true, true);
    const box = new THREE.Box3();
    const part = new THREE.Box3();
    const visit = (obj: THREE.Object3D) => {
      if (obj.userData.noPick || (obj as THREE.Sprite).isSprite || (obj as THREE.Light).isLight) return;
      const geometry = (obj as THREE.Mesh).geometry as THREE.BufferGeometry | undefined;
      if (geometry && !(obj as THREE.InstancedMesh).isInstancedMesh) {
        if (!geometry.boundingBox) geometry.computeBoundingBox();
        if (geometry.boundingBox) box.union(part.copy(geometry.boundingBox).applyMatrix4(obj.matrixWorld));
      }
      obj.children.forEach(visit);
    };
    visit(binding.instance.body);
    return box;
  }

  // ---------------------------------------------------------------- picking

  private pick(clientX: number, clientY: number): EntityId | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    this.ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(this.ndc, this.camera);
    // Generated terrain is not an entity, but it must hide what lies behind
    // hills: an entity counts only if it is nearer than the first ground hit.
    const occluder = this.worldgenLayer?.occluder;
    const ground = occluder ? this.raycaster.intersectObject(occluder, false)[0]?.distance ?? Infinity : Infinity;
    for (const hit of this.raycaster.intersectObject(this.entityRoot, true)) {
      if (hit.distance > ground) return null;
      const id = pickableEntityId(hit.object);
      if (id) return id;
    }
    return null;
  }

  private onPointerDown = (event: PointerEvent) => {
    this.pointerDown = event.button === 0 ? { x: event.clientX, y: event.clientY } : null;
  };

  private onPointerUp = (event: PointerEvent) => {
    const down = this.pointerDown;
    this.pointerDown = null;
    if (!down || event.button !== 0) return;
    if (Math.hypot(event.clientX - down.x, event.clientY - down.y) > CLICK_TOLERANCE_PX) return;
    this.callbacks.onSelect(this.pick(event.clientX, event.clientY));
  };

  private onPointerMove = (event: PointerEvent) => {
    this.pendingHover = event.buttons === 0 ? { x: event.clientX, y: event.clientY } : null;
  };

  private onPointerLeave = () => {
    this.pendingHover = null;
    this.setHover(null, 0, 0);
  };

  private onDoubleClick = (event: MouseEvent) => {
    const id = this.pick(event.clientX, event.clientY);
    if (id) {
      this.callbacks.onSelect?.(id);
      this.focus(id);
    } else {
      this.callbacks.onSelect?.(null);
      this.resetCamera();
    }
  };

  private setHover(id: EntityId | null, x: number, y: number) {
    if (id !== this.hoveredId) {
      this.hoveredId = id;
      this.renderer.domElement.style.cursor = id ? 'pointer' : '';
    }
    this.callbacks.onHover?.(id, x, y);
  }

  // ---------------------------------------------------------------- camera

  private flyTo(position: THREE.Vector3, target: THREE.Vector3, seconds: number) {
    this.tween = {
      fromPos: this.camera.position.clone(),
      toPos: position.clone(),
      fromTarget: this.controls.target.clone(),
      toTarget: target.clone(),
      start: performance.now() / 1000,
      duration: seconds,
    };
  }

  private cancelTween = () => {
    this.tween = null;
  };

  // ---------------------------------------------------------------- loop

  private frame = (timestamp: number) => {
    if (this.disposed || this.contextLost) return;
    this.timer.update(timestamp);
    const dt = Math.min(this.timer.getDelta(), 0.1);
    const time = this.timer.getElapsed();
    if (dt > 0) this.fps = this.fps * 0.93 + (1 / dt) * 0.07;

    if (this.tween) {
      const k = Math.min(1, (performance.now() / 1000 - this.tween.start) / this.tween.duration);
      const e = easeInOutCubic(k);
      this.camera.position.lerpVectors(this.tween.fromPos, this.tween.toPos, e);
      this.controls.target.lerpVectors(this.tween.fromTarget, this.tween.toTarget, e);
      if (k >= 1) this.tween = null;
    }
    if (this.walkCtl.active) this.walkCtl.update(dt);
    else this.controls.update(dt);
    this.updateIndoorLight(dt);
    this.environment.update(time, this.camera);
    this.worldgenLayer?.update(time, dt, this.camera);
    for (const binding of this.bindings.values()) binding.instance.tick?.(time);

    if (this.marker.visible) {
      this.marker.rotation.y = time * 0.5;
      const pulse = 0.7 + 0.3 * Math.sin(time * 3);
      for (const m of this.markerMaterials) m.opacity = pulse;
    }
    if (this.pendingHover) {
      const { x, y } = this.pendingHover;
      this.pendingHover = null;
      this.setHover(this.pick(x, y), x, y);
    }

    this.renderer.info.reset();
    if (this.composer) this.composer.render(dt);
    else this.renderer.render(this.scene, this.camera);
  };

  private resize() {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
    if (this.composer) {
      this.composer.setPixelRatio(this.renderer.getPixelRatio());
      this.composer.setSize(width, height);
    }
  }

  private buildComposer(): EffectComposer {
    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    const target = new THREE.WebGLRenderTarget(Math.max(1, size.x), Math.max(1, size.y), {
      type: THREE.HalfFloatType,
      samples: 4,
    });
    const composer = new EffectComposer(this.renderer, target);
    composer.addPass(new RenderPass(this.scene, this.camera));
    // Controlled bloom: lower strength, tighter radius, higher threshold to avoid sky washout.
    const bloom = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), 0.55, 0.4, 0.92);
    bloom.enabled = !this.realistic;
    this.bloomPass = bloom;
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
    return composer;
  }

  private disposeComposer(composer: EffectComposer) {
    for (const pass of composer.passes) pass.dispose();
    composer.dispose();
  }

  private onContextLost = (event: Event) => {
    event.preventDefault();
    this.contextLost = true;
    this.callbacks.onContextLost?.();
  };

  private onContextRestored = () => {
    this.rebuildResources();
    this.callbacks.onContextRestored?.();
  };

  /**
   * Rebuilds WebGL resources after a context restore, preserving world state,
   * selection and undo/redo history (which live outside the renderer).
   *
   * Three.js r0.187 re-initialises GL management state on restore
   * (`WebGLRenderer.onContextRestore` → `initGLContext()`) but does not
   * recreate context-bound GPU resources: the bloom composer's render-target
   * framebuffers, shared canvas textures and entity archetype materials all
   * hold invalid WebGL handles after a context loss. This method rebuilds
   * them from the last committed world snapshot.
   */
  public rebuildResources(): void {
    if (this.disposed) return;
    this.cancelTransition();
    this.cancelFuture();
    try {
      // The bloom composer's render target is context-bound; rebuild it on next setQuality.
      if (this.composer) {
        this.disposeComposer(this.composer);
        this.composer = null;
      }
      // Shared textures lose their GPU objects on context loss.
      disposeSharedTextures();
      // Drop stale bindings so archetypes rebuild with fresh GL objects.
      for (const binding of this.bindings.values()) this.destroyBinding(binding);
      this.bindings.clear();
      // Rebuild the environment from the original seed.
      this.scene.remove(this.environment.group);
      this.environment.dispose();
      this.environment = createEnvironment(this.seed);
      this.scene.add(this.environment.group);
      if (this.interiorMode) this.environment.setInteriorMode(true);
      // Rebuild the WorldGen layer (its buffers lost their GL objects too).
      // The daylight texture lived in the lost context: drop it and let the scene request it again.
    forgetDaylightIbl(this.renderer);
    this.scene.environment = null;
    if (this.worldgenEnv) this.setWorldgenEnvironment(this.worldgenEnv);
      // Rebuild the selection marker (meshes/materials lost their GL objects).
      this.marker.traverse(disposeObject);
      this.scene.remove(this.marker);
      this.markerMaterials.length = 0;
      this.marker = this.createMarker();
      this.scene.add(this.marker);
      // Re-sync the last committed world; recreates bindings and fresh archetype resources.
      if (this.lastWorld) this.sync(this.lastWorld);
      // Restore quality mode (rebuilds the composer if cinematic), pixel ratio and size.
      this.setQuality(this.quality);
      this.contextLost = false;
      this.refreshMarker();
    } catch (error) {
      this.contextLost = true;
      this.callbacks.onContextLost?.();
      throw error;
    }
  }

  /**
   * Plays a World Morph transition: animates changed, non-pinned entities from
   * `before` to `after` over `maxDurationMs`. World state is the truth —
   * `sync(after)` runs first and stays correct with or without a transition.
   *
   * Rules:
   *   - Pinned entities are never animated.
   *   - Instant under prefers-reduced-motion or Performance quality mode.
   *   - Presentation only: never mutates World or dispatches events.
   *   - If `cancel()` is called, the frame after must match `after`.
   *   - No new GPU resources survive the transition; dispose() cleans up.
   */
  public async playTransition(transition: WorldTransition): Promise<void> {
    // World state is the truth: sync first, always correct.
    this.sync(transition.after);

    // Instant under reduced motion or Performance mode.
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    if (reducedMotion || this.quality === 'performance') {
      this.refreshMarker();
      return;
    }

    const pinned = new Set(transition.pinned);
    const start = performance.now();
    const duration = Math.max(1, transition.maxDurationMs) / 1000;
    this.morphStartTime = start;
    this.morphDuration = duration;
    this.morphCancelled = false;
    this.morphTweens.clear();

    // Build tweens for changed, non-pinned entities that have bindings.
    for (const id of transition.changed) {
      if (pinned.has(id)) continue;
      const binding = this.bindings.get(id);
      if (!binding) continue;
      const beforeEntity = transition.before.entities[id];
      const afterEntity = transition.after.entities[id];
      if (!beforeEntity || !afterEntity) continue;
      const fromPos = new THREE.Vector3(...beforeEntity.components.transform.position);
      const toPos = new THREE.Vector3(...afterEntity.components.transform.position);
      const fromScale = new THREE.Vector3(...beforeEntity.components.transform.scale);
      const toScale = new THREE.Vector3(...afterEntity.components.transform.scale);
      if (fromPos.equals(toPos) && fromScale.equals(toScale)) continue;
      this.morphTweens.set(id, {
        id,
        binding,
        fromPos,
        toPos,
        fromScale,
        toScale,
        start: start / 1000,
        duration,
      });
    }

    if (this.morphTweens.size === 0) {
      this.refreshMarker();
      return;
    }

    // Drive the tweens through the animation frame loop.
    await new Promise<void>((resolve) => {
      const step = () => {
        if (this.morphCancelled) {
          this.morphTweens.clear();
          this.sync(transition.after);
          this.refreshMarker();
          resolve();
          return;
        }
        const now = performance.now() / 1000;
        const k = Math.min(1, (now - this.morphStartTime / 1000) / this.morphDuration);
        const ease = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;

        for (const tween of this.morphTweens.values()) {
          tween.binding.root.position.lerpVectors(tween.fromPos, tween.toPos, ease);
          tween.binding.root.scale.lerpVectors(tween.fromScale, tween.toScale, ease);
        }

        if (k >= 1) {
          this.morphTweens.clear();
          this.refreshMarker();
          resolve();
        } else {
          requestAnimationFrame(step);
        }
      };
      requestAnimationFrame(step);
    });
  }

  /** Stops the morph at once and shows `after` exactly. Called on undo, redo,
   *  new edit, new morph, context loss and dispose. */
  public cancelTransition(): void {
    this.morphCancelled = true;
    this.morphTweens.clear();
    this.refreshMarker();
  }

  /**
   * Preview a Parallel Future without mutating the canonical world.
   * Syncs the future state first (always correct), then animates changed,
   * non-pinned entities from baseline to future positions over maxDurationMs.
   * Pinned entities are never animated. Instant under reduced motion or
   * Performance mode. Presentation only: never mutates World or dispatches
   * events.
   */
  public async previewFuture(preview: FuturePreview): Promise<void> {
    // World state is the truth: sync the future first, always correct.
    this.sync(preview.future);

    // Instant under reduced motion or Performance mode.
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    if (reducedMotion || this.quality === 'performance') {
      this.refreshMarker();
      return;
    }

    const pinned = new Set(preview.pinned);
    const start = performance.now();
    const duration = Math.max(1, preview.maxDurationMs) / 1000;
    this.futureStartTime = start;
    this.futureDuration = duration;
    this.futureCancelled = false;
    this.futureBaseline = preview.baseline;
    this.futureTweens.clear();

    // Build tweens for changed, non-pinned entities that have bindings.
    for (const id of preview.changed) {
      if (pinned.has(id)) continue;
      const binding = this.bindings.get(id);
      if (!binding) continue;
      const beforeEntity = preview.baseline.entities[id];
      const afterEntity = preview.future.entities[id];
      if (!beforeEntity || !afterEntity) continue;
      const fromPos = new THREE.Vector3(...beforeEntity.components.transform.position);
      const toPos = new THREE.Vector3(...afterEntity.components.transform.position);
      const fromScale = new THREE.Vector3(...beforeEntity.components.transform.scale);
      const toScale = new THREE.Vector3(...afterEntity.components.transform.scale);
      if (fromPos.equals(toPos) && fromScale.equals(toScale)) continue;
      this.futureTweens.set(id, {
        id,
        binding,
        fromPos,
        toPos,
        fromScale,
        toScale,
        start: start / 1000,
        duration,
      });
    }

    if (this.futureTweens.size === 0) {
      this.refreshMarker();
      return;
    }

    // Drive the tweens through the animation frame loop.
    await new Promise<void>((resolve) => {
      const step = () => {
        if (this.futureCancelled) {
          this.futureTweens.clear();
          this.sync(this.futureBaseline!);
          this.refreshMarker();
          resolve();
          return;
        }
        const now = performance.now() / 1000;
        const k = Math.min(1, (now - this.futureStartTime / 1000) / this.futureDuration);
        const ease = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;

        for (const tween of this.futureTweens.values()) {
          tween.binding.root.position.lerpVectors(tween.fromPos, tween.toPos, ease);
          tween.binding.root.scale.lerpVectors(tween.fromScale, tween.toScale, ease);
        }

        if (k >= 1) {
          this.futureTweens.clear();
          this.refreshMarker();
          resolve();
        } else {
          requestAnimationFrame(step);
        }
      };
      requestAnimationFrame(step);
    });
  }

  /** Stops a future preview at once and restores the canonical baseline world
   *  exactly. Called on cancel, new edit, new preview, context loss and
   *  dispose. */
  public cancelFuture(): void {
    this.futureCancelled = true;
    this.futureTweens.clear();
    if (this.futureBaseline) {
      this.sync(this.futureBaseline);
      this.futureBaseline = null;
    }
    this.refreshMarker();
  }

  /** Returns whether a future preview is currently active. */
  public futurePreviewActive(): boolean {
    return this.futureTweens.size > 0 || this.futureBaseline !== null;
  }
}

function isShown(obj: THREE.Object3D): boolean {
  for (let o: THREE.Object3D | null = obj; o; o = o.parent) if (!o.visible) return false;
  return true;
}

/** Nearest entity id above a hit object, or null if the hit should be ignored. */
function pickableEntityId(obj: THREE.Object3D): EntityId | null {
  let id: EntityId | null = null;
  for (let o: THREE.Object3D | null = obj; o; o = o.parent) {
    if (!o.visible || o.userData.noPick) return null;
    if (!id && typeof o.userData.entityId === 'string') id = o.userData.entityId as EntityId;
  }
  return id;
}
