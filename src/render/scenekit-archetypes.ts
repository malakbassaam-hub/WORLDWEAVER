import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { hashString } from '../core/random';
import type { Entity, VisualComponent } from '../core/types';
import { bakeByMaterial } from '../photoreal/batch';
import { metricBox } from '../photoreal/pbr';
import { SCENE_ASSETS, type SceneAsset } from '../scenekit/catalog';
import type { ArchetypeFactory, ArchetypeInstance } from './archetypes';
import { ENGINE_ARCHETYPES } from './engine-archetypes';
import { BUILDINGS, buildBuilding } from './scenekit-buildings';
import { GLASS, plain, textured, tinted } from './scenekit-materials';
import { readDims } from './worldgen-archetypes';

/**
 * Archetypes for the realistic scene kit: `asset.*` (optimised CC0 glTF
 * models) and `arch.*` (procedural PBR recipes). The catalog in
 * src/scenekit/catalog.ts is the single list of names; every catalog entry has
 * a recipe here (checked by tests).
 */
const MODEL_BASE = '/assets/photoreal/models';

// --------------------------------------------------------------------------
// glTF models
// --------------------------------------------------------------------------
interface Loaded {
  readonly scene: THREE.Object3D;
  readonly size: THREE.Vector3;
  readonly min: THREE.Vector3;
  readonly center: THREE.Vector3;
}
let gltfLoader: GLTFLoader | null = null;
const models = new Map<string, Promise<Loaded | null>>();
const failed = new Set<string>();
/** Triangles and meshes of each loaded model, for performance reports. */
const modelCost = new Map<string, { triangles: number; meshes: number }>();
export function modelCosts(): Record<string, { triangles: number; meshes: number }> {
  return Object.fromEntries(modelCost);
}

function loader(): GLTFLoader {
  if (!gltfLoader) {
    gltfLoader = new GLTFLoader();
    gltfLoader.setMeshoptDecoder(MeshoptDecoder);
  }
  return gltfLoader;
}

let pending = 0;
function publish(): void {
  // Observable by browser tests and users debugging a slow scene: <html data-ww-models="pending:N failed:M">.
  if (typeof document !== 'undefined') document.documentElement.dataset.wwModels = `pending:${pending} failed:${failed.size}`;
}

function loadModel(id: string): Promise<Loaded | null> {
  const hit = models.get(id);
  if (hit) return hit;
  pending++;
  publish();
  // Prefer the laptop-friendly `.scene.glb` (scripts/prepare-scene-models.mjs); fall back to the full `.opt.glb`.
  // Kenney Furniture Pack models (CC0, scripts/convert-kenney.mjs) are single small files under /assets/kenney.
  const first = id.startsWith('kn_')
    ? loader().loadAsync(`/assets/kenney/${id}.glb`)
    : loader()
        .loadAsync(`${MODEL_BASE}/${id}/${id}.scene.glb`)
        .catch(() => loader().loadAsync(`${MODEL_BASE}/${id}/${id}.opt.glb`));
  const p = first
    .then((g) => {
      const scene = g.scene;
      // Shared by every instance: never let one entity's disposal free them.
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        m.geometry.dispose = () => undefined;
        const list = Array.isArray(m.material) ? m.material : [m.material];
        for (const mat of list) {
          for (const v of Object.values(mat)) if (v instanceof THREE.Texture) v.userData.shared = true;
          mat.dispose = () => undefined;
        }
      });
      let triangles = 0;
      let meshes = 0;
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        meshes++;
        triangles += (m.geometry.index ? m.geometry.index.count : m.geometry.getAttribute('position').count) / 3;
      });
      modelCost.set(id, { triangles: Math.round(triangles), meshes });
      const box = new THREE.Box3().setFromObject(scene);
      const size = box.getSize(new THREE.Vector3());
      return { scene, size, min: box.min.clone(), center: box.getCenter(new THREE.Vector3()) } satisfies Loaded;
    })
    .catch((e: unknown) => {
      if (!failed.has(id)) {
        failed.add(id);
        console.warn(`[scenekit] model "${id}" could not be loaded`, e);
      }
      return null;
    })
    .finally(() => {
      pending--;
      publish();
    });
  models.set(id, p);
  return p;
}

/** Model ids whose load failed (for diagnostics and tests). */
export function failedModels(): readonly string[] {
  return [...failed];
}

function glbArchetype(asset: SceneAsset): ArchetypeFactory {
  return (entity: Entity): ArchetypeInstance => {
    const body = new THREE.Group();
    body.name = asset.id;
    const modelId = asset.models[hashString(entity.id) % asset.models.length] as string;
    let content: THREE.Object3D | null = null;
    let last: VisualComponent | null = null;
    const bases = new Map<THREE.Material, { color: THREE.Color; emissive: THREE.Color }>();
    let owned = false;

    const applyTint = () => {
      if (!content || !last) return;
      const wantsTint = last.color.toLowerCase() !== '#ffffff' || last.emissiveIntensity > 0;
      if (!wantsTint && !owned) return;
      content.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        if (!owned) {
          const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          const clones = list.map((m) => {
            const c = m.clone();
            for (const v of Object.values(c)) if (v instanceof THREE.Texture) v.userData.shared = true;
            const s = c as THREE.MeshStandardMaterial;
            bases.set(c, { color: s.color?.clone() ?? new THREE.Color(1, 1, 1), emissive: s.emissive?.clone() ?? new THREE.Color(0, 0, 0) });
            return c;
          });
          mesh.material = Array.isArray(mesh.material) ? clones : (clones[0] as THREE.Material);
        }
        const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const m of list) {
          const s = m as THREE.MeshStandardMaterial;
          const b = bases.get(m);
          if (!b || !s.color) continue;
          s.color.copy(b.color).multiply(new THREE.Color(last!.color));
          if (s.emissive) {
            s.emissive.set(last!.emissive);
            s.emissiveIntensity = last!.emissiveIntensity;
          }
        }
      });
      owned = true;
    };

    void loadModel(modelId).then((loaded) => {
      if (!loaded) {
        // Keep the entity selectable and visible when its model is missing.
        const stub = new THREE.Mesh(new THREE.BoxGeometry(asset.footprint[0], asset.height, asset.footprint[1]), plain('#b0b0b0', 0.9));
        stub.position.y = asset.height / 2;
        stub.name = 'missing-model';
        content = stub;
        body.add(stub);
        return;
      }
      const clone = loaded.scene.clone(true);
      const k = loaded.size.y > 1e-4 ? asset.height / loaded.size.y : 1;
      const holder = new THREE.Group();
      clone.position.set(-loaded.center.x, -loaded.min.y, -loaded.center.z);
      holder.add(clone);
      holder.scale.setScalar(k);
      if (asset.lift) holder.position.y = asset.lift;
      clone.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) {
          m.castShadow = true;
          m.receiveShadow = true;
        }
      });
      content = holder;
      body.add(holder);
      applyTint();
    });

    return {
      body,
      applyVisual(v) {
        last = v;
        applyTint();
      },
    };
  };
}

// --------------------------------------------------------------------------
// Procedural recipes
// --------------------------------------------------------------------------
function finish(group: THREE.Group, paintable: THREE.MeshStandardMaterial[], extra: { tint?: boolean } = {}): ArchetypeInstance {
  return {
    body: group,
    applyVisual(v) {
      if (extra.tint === false) return;
      for (const m of paintable) {
        const base = (m.userData.baseColor as THREE.Color | undefined) ?? (m.userData.baseColor = m.color.clone());
        m.color.copy(base).multiply(new THREE.Color(v.color));
        m.emissive.set(v.emissive);
        m.emissiveIntensity = v.emissiveIntensity;
      }
    },
  };
}

const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, o: { shadow?: boolean } = {}): THREE.Mesh => {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = o.shadow ?? true;
  m.receiveShadow = true;
  return m;
};
const slab = (g: THREE.Group, w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number) => g.add(mesh(metricBox(w, h, d), mat, x, y + h / 2, z));

function building(id: string): ArchetypeFactory {
  return (entity) => {
    const spec = BUILDINGS[id];
    if (!spec) return finish(new THREE.Group(), []);
    const tint = entity.components.visual?.color ?? '#ffffff';
    const built = buildBuilding(spec, tint);
    return finish(built.group, built.paintable);
  };
}

function pavilion(): ArchetypeFactory {
  return (entity) => {
    const [w, d] = readDims(entity, [7, 7]);
    const g = new THREE.Group();
    const wood = textured('brown_planks_05', 1.2, { roughness: 1 });
    const roof = textured('clay_roof_tiles_02', 2, { roughness: 1 });
    const floor = textured('cobblestone_floor_01', 2, { roughness: 1 });
    slab(g, w, 0.2, d, floor, 0, 0, 0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) slab(g, 0.28, 3.2, 0.28, wood, sx * (w / 2 - 0.4), 0.2, sz * (d / 2 - 0.4));
    slab(g, w, 0.25, d, wood, 0, 3.4, 0);
    const h = 1.6;
    const geo = new THREE.ConeGeometry(Math.hypot(w, d) / 2 + 0.7, h, 4, 1);
    geo.rotateY(Math.PI / 4);
    const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 4, uv.getY(i) * 3);
    g.add(mesh(geo, roof, 0, 3.65 + h / 2, 0));
    // bench ring inside
    for (const sx of [-1, 1]) slab(g, 0.5, 0.45, d - 1.8, wood, sx * (w / 2 - 1.0), 0.2, 0);
    bakeByMaterial(g);
    return finish(g, [], { tint: false });
  };
}

type SurfaceKind = 'road' | 'sidewalk' | 'lawn' | 'plaza';
function surface(kind: SurfaceKind): ArchetypeFactory {
  return (entity) => {
    const [w, d] = readDims(entity, [8, 8]);
    const g = new THREE.Group();
    const spec = {
      road: { tex: 'asphalt_02', tile: 5, h: 0.02 },
      sidewalk: { tex: 'concrete_floor_01', tile: 2.2, h: 0.12 },
      lawn: { tex: 'aerial_grass_rock', tile: 4, h: 0.03 },
      plaza: { tex: 'cobblestone_floor_01', tile: 2, h: 0.06 },
    }[kind];
    const base = textured(spec.tex, spec.tile, { roughness: 1 });
    const mat = kind === 'lawn' ? tinted(base, '#ffffff') : base;
    const top = mesh(metricBox(w, spec.h, d), mat, 0, spec.h / 2, 0, { shadow: false });
    g.add(top);
    if (kind === 'road') {
      // dashed centre line along the long axis
      const along = Math.max(w, d);
      const lineMat = plain('#e8e4d0', 0.8);
      const horizontal = w >= d;
      for (let t = -along / 2 + 4; t < along / 2 - 3; t += 6) {
        const dash = mesh(new THREE.BoxGeometry(horizontal ? 2.6 : 0.14, 0.01, horizontal ? 0.14 : 2.6), lineMat, horizontal ? t : 0, spec.h + 0.006, horizontal ? 0 : t, { shadow: false });
        g.add(dash);
      }
      bakeByMaterial(g);
    }
    return finish(g, kind === 'lawn' ? [mat as THREE.MeshStandardMaterial] : []);
  };
}

// ---- interior shells -------------------------------------------------------
interface Opening {
  readonly side: 'n' | 's' | 'e' | 'w';
  readonly kind: 'door' | 'window';
  readonly at: number;
  readonly width: number;
}
function parseOpenings(tags: readonly string[]): Opening[] {
  const out: Opening[] = [];
  for (const t of tags) {
    const p = t.split(':');
    if (p[0] !== 'open' || p.length !== 5) continue;
    const side = p[1] as Opening['side'];
    const kind = p[2] as Opening['kind'];
    const at = Number(p[3]);
    const width = Number(p[4]);
    if (!['n', 's', 'e', 'w'].includes(side) || !['door', 'window'].includes(kind) || !Number.isFinite(at) || !Number.isFinite(width)) continue;
    out.push({ side, kind, at, width });
  }
  return out;
}
const tagValue = (tags: readonly string[], prefix: string): string | undefined => tags.find((t) => t.startsWith(prefix))?.slice(prefix.length);

const WALL_H = 2.7;
const WALL_T = 0.12;
function room(): ArchetypeFactory {
  return (entity) => {
    const [w, d] = readDims(entity, [4, 4]);
    const tags = entity.tags;
    const walls = (tagValue(tags, 'walls:') ?? 'nsew').split('');
    const floorKind = tagValue(tags, 'floor:') ?? 'wood';
    const openings = parseOpenings(tags);
    const g = new THREE.Group();
    const floorMat = floorKind === 'tile' ? textured('concrete_floor_01', 2.6, { roughness: 0.55, color: '#d8d2c8' }) : textured('wood_floor', 2.2, { roughness: 1 });
    g.add(mesh(metricBox(w, 0.1, d), floorMat, 0, 0.05 - 0.04, 0, { shadow: false }));
    const wallMat = new THREE.MeshStandardMaterial({ color: '#dcd8cf', roughness: 0.92, name: 'interior-wall' });
    const skirt = plain('#f3f3f0', 0.5);
    const doorMat = textured('brown_planks_05', 1.2, { roughness: 0.85 });
    const frame = plain('#f6f6f3', 0.5);
    const wallBox = (len: number, along: 'x' | 'z', cx: number, cz: number, y0: number, y1: number, mat: THREE.Material = wallMat) => {
      if (y1 - y0 < 0.01 || len < 0.01) return;
      const geo = along === 'x' ? metricBox(len, y1 - y0, WALL_T) : metricBox(WALL_T, y1 - y0, len);
      g.add(mesh(geo, mat, cx, (y0 + y1) / 2 + 0.06, cz));
    };
    for (const side of walls as ('n' | 's' | 'e' | 'w')[]) {
      const horizontal = side === 'n' || side === 's';
      const len = horizontal ? w : d;
      const fixed = side === 'n' ? -d / 2 + WALL_T / 2 : side === 's' ? d / 2 - WALL_T / 2 : side === 'w' ? -w / 2 + WALL_T / 2 : w / 2 - WALL_T / 2;
      const ops = openings.filter((o) => o.side === side).sort((a, b) => a.at - b.at);
      let cursor = 0;
      const put = (a0: number, a1: number, y0: number, y1: number, mat?: THREE.Material) => {
        const c = (a0 + a1) / 2 - len / 2;
        if (horizontal) wallBox(a1 - a0, 'x', c, fixed, y0, y1, mat);
        else wallBox(a1 - a0, 'z', fixed, c, y0, y1, mat);
      };
      for (const o of ops) {
        const a0 = Math.max(cursor, o.at - o.width / 2);
        const a1 = Math.min(len, o.at + o.width / 2);
        put(cursor, a0, 0, WALL_H);
        if (o.kind === 'door') {
          put(a0, a1, 2.1, WALL_H);
          // door frame jambs
          put(a0 - 0.04, a0, 0, 2.1, frame);
          put(a1, a1 + 0.04, 0, 2.1, frame);
          // an open door leaf, hinged at the start jamb and swung into the room
          const w2 = a1 - a0;
          const into = side === 'n' || side === 'w' ? 1 : -1;
          const hingeAlong = a0 - len / 2;
          const leafGeo = horizontal ? new THREE.BoxGeometry(0.04, 2.04, w2 - 0.04) : new THREE.BoxGeometry(w2 - 0.04, 2.04, 0.04);
          g.add(mesh(leafGeo, doorMat, horizontal ? hingeAlong : fixed + into * (w2 / 2), 1.02 + 0.06, horizontal ? fixed + into * (w2 / 2) : hingeAlong));
        } else {
          const sill = 0.62;
          const head = 2.3;
          put(a0, a1, 0, sill);
          put(a0, a1, head, WALL_H);
          const c = (a0 + a1) / 2 - len / 2;
          const glass = new THREE.Mesh(horizontal ? new THREE.BoxGeometry(a1 - a0, head - sill, 0.02) : new THREE.BoxGeometry(0.02, head - sill, a1 - a0), GLASS);
          glass.position.set(horizontal ? c : fixed, (sill + head) / 2 + 0.06, horizontal ? fixed : c);
          g.add(glass);
          const bar = horizontal ? new THREE.BoxGeometry(0.05, head - sill, 0.06) : new THREE.BoxGeometry(0.06, head - sill, 0.05);
          g.add(mesh(bar, frame, horizontal ? c : fixed, (sill + head) / 2 + 0.06, horizontal ? fixed : c));
          const rail = horizontal ? new THREE.BoxGeometry(a1 - a0, 0.05, 0.08) : new THREE.BoxGeometry(0.08, 0.05, a1 - a0);
          g.add(mesh(rail, frame, horizontal ? c : fixed, sill + 0.06, horizontal ? fixed : c));
          g.add(mesh(rail, frame, horizontal ? c : fixed, head + 0.06, horizontal ? fixed : c));
        }
        cursor = a1;
      }
      put(cursor, len, 0, WALL_H);
      // skirting board along the room side
      const inner = side === 'n' ? fixed + WALL_T / 2 + 0.01 : side === 's' ? fixed - WALL_T / 2 - 0.01 : side === 'w' ? fixed + WALL_T / 2 + 0.01 : fixed - WALL_T / 2 - 0.01;
      const sk = horizontal ? new THREE.BoxGeometry(len - 0.2, 0.1, 0.02) : new THREE.BoxGeometry(0.02, 0.1, len - 0.2);
      g.add(mesh(sk, skirt, horizontal ? 0 : inner, 0.11, horizontal ? inner : 0, { shadow: false }));
    }
    // ceiling: a downward-facing plane, so it is visible from inside and culled when the camera looks down from above
    const ceilMat = new THREE.MeshStandardMaterial({ color: '#f5f3ee', roughness: 0.95, name: 'ceiling' });
    const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(Math.max(0.5, w - 2 * WALL_T), Math.max(0.5, d - 2 * WALL_T)), ceilMat);
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.set(0, WALL_H + 0.06, 0);
    ceiling.castShadow = true;
    ceiling.receiveShadow = true;
    g.add(ceiling);
    bakeByMaterial(g);
    // the room's light hangs just below the ceiling (added after baking, which drops empty helper nodes)
    const lightAnchor = new THREE.Object3D();
    lightAnchor.position.set(0, WALL_H - 0.25, 0);
    g.add(lightAnchor);
    return {
      body: g,
      lightAnchor,
      applyVisual(v) {
        // tint only: the glow colour drives the room light, not the plaster
        const base = (wallMat.userData.baseColor as THREE.Color | undefined) ?? (wallMat.userData.baseColor = wallMat.color.clone());
        wallMat.color.copy(base).multiply(new THREE.Color(v.color));
      },
    };
  };
}

// ---- furniture built from boxes ------------------------------------------------
function counterRun(island: boolean): ArchetypeFactory {
  return () => {
    const g = new THREE.Group();
    const [fw, fd] = island ? [2.4, 1.0] : [2.4, 0.65];
    const cab = tinted(textured('painted_plaster_wall', 1.2, { roughness: 0.8 }), '#e9ece9');
    const top = textured('concrete_floor_01', 1.2, { roughness: 0.55 });
    const dark = plain('#2c2f33', 0.5, 0.5);
    slab(g, fw, 0.84, fd - 0.05, cab, 0, 0.06, 0);
    slab(g, fw, 0.06, 0.06, dark, 0, 0, fd / 2 - 0.1);
    slab(g, fw + 0.04, 0.04, fd + 0.04, top, 0, 0.9 - 0.04, 0);
    for (let k = 0; k < Math.round(fw / 0.6); k++) slab(g, 0.012, 0.8, 0.012, dark, -fw / 2 + (k + 0.5) * (fw / Math.round(fw / 0.6)), 0.08, fd / 2 - 0.02);
    if (!island) {
      for (const sx of [-0.6, 0.6]) slab(g, 1.15, 0.7, 0.34, cab, sx, 1.45, -fd / 2 + 0.2);
    } else {
      for (const sx of [-0.7, 0.7]) {
        slab(g, 0.34, 0.04, 0.34, dark, sx, 0.62, -fd / 2 - 0.35);
        slab(g, 0.05, 0.62, 0.05, dark, sx, 0, -fd / 2 - 0.35);
      }
    }
    bakeByMaterial(g);
    return finish(g, [cab]);
  };
}

function refrigerator(): ArchetypeFactory {
  return () => {
    const g = new THREE.Group();
    const steel = plain('#c9ced2', 0.35, 0.7);
    const dark = plain('#333', 0.5, 0.4);
    slab(g, 0.75, 1.8, 0.68, steel, 0, 0, 0);
    slab(g, 0.77, 0.012, 0.01, dark, 0, 1.12, 0.345);
    slab(g, 0.03, 0.55, 0.04, dark, -0.28, 1.2, 0.37);
    slab(g, 0.03, 0.8, 0.04, dark, -0.28, 0.2, 0.37);
    bakeByMaterial(g);
    return finish(g, [steel]);
  };
}

function receptionCounter(): ArchetypeFactory {
  return () => {
    const g = new THREE.Group();
    const front = textured('brown_planks_05', 1.0, { roughness: 0.85 });
    const top = plain('#f2efe8', 0.35);
    // high public side, a lower section so a seated or wheelchair user can be served
    slab(g, 2.0, 1.0, 0.7, front, -0.6, 0, 0);
    slab(g, 2.06, 0.05, 0.9, top, -0.6, 1.0, 0.02);
    slab(g, 1.2, 0.72, 0.7, front, 1.0, 0, 0);
    slab(g, 1.26, 0.05, 0.9, top, 1.0, 0.72, 0.02);
    bakeByMaterial(g);
    return finish(g, [front]);
  };
}

function examBed(): ArchetypeFactory {
  return () => {
    const g = new THREE.Group();
    const frame = plain('#d9dde0', 0.4, 0.5);
    const pad = plain('#7fb7c9', 0.7);
    for (const sx of [-0.3, 0.3]) for (const sz of [-0.85, 0.85]) slab(g, 0.06, 0.5, 0.06, frame, sx, 0, sz);
    slab(g, 0.7, 0.08, 1.9, frame, 0, 0.5, 0);
    slab(g, 0.68, 0.12, 1.85, pad, 0, 0.58, 0);
    const back = mesh(metricBox(0.68, 0.12, 0.5), pad, 0, 0.78, -0.62);
    back.rotation.x = -0.45;
    g.add(back);
    bakeByMaterial(g);
    return finish(g, [pad]);
  };
}

function softTiles(): ArchetypeFactory {
  return (entity) => {
    const g = new THREE.Group();
    const colors = ['#e4574b', '#f2c14e', '#4aa3df', '#6cc070'];
    const n = 4;
    const cell = 3 / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      slab(g, cell - 0.02, 0.04, cell - 0.02, plain(colors[(i + j) % colors.length] as string, 0.9), -1.5 + (i + 0.5) * cell, 0, -1.5 + (j + 0.5) * cell);
    }
    bakeByMaterial(g);
    void entity;
    return finish(g, [], { tint: false });
  };
}

function rug(): ArchetypeFactory {
  return (entity) => {
    const [w, d] = readDims(entity, [2.8, 2]);
    const g = new THREE.Group();
    const mat = plain('#98a5ad', 1);
    slab(g, w, 0.02, d, mat, 0, 0, 0);
    slab(g, w - 0.4, 0.022, d - 0.4, plain('#b9c3c9', 1), 0, 0, 0);
    return finish(g, [mat]);
  };
}

function bathroomFixtures(): ArchetypeFactory {
  return () => {
    const g = new THREE.Group();
    const ceramic = plain('#fafafa', 0.15);
    const steel = plain('#b8bec3', 0.3, 0.8);
    // toilet with grab rails, roll-under basin, folding seat
    slab(g, 0.4, 0.4, 0.55, ceramic, 0.5, 0, -0.1);
    slab(g, 0.4, 0.5, 0.2, ceramic, 0.5, 0.4, -0.3);
    for (const sx of [0.1, 0.9]) {
      const rail = mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.8, 8), steel, sx, 0.75, -0.2);
      rail.rotation.x = Math.PI / 2;
      g.add(rail);
    }
    slab(g, 0.6, 0.08, 0.45, ceramic, -0.8, 0.78, -0.15);
    slab(g, 0.5, 0.2, 0.05, steel, -0.8, 0.6, -0.32);
    g.add(mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.25, 8), steel, -0.8, 0.95, -0.3));
    bakeByMaterial(g);
    return finish(g, [ceramic]);
  };
}

// --------------------------------------------------------------------------
// Registry
// --------------------------------------------------------------------------
const PROCEDURAL: Readonly<Record<string, ArchetypeFactory>> = {
  'house-modern': building('house-modern'),
  'house-gable': building('house-gable'),
  'house-villa': building('house-villa'),
  townhouse: building('townhouse'),
  'apartment-block': building('apartment-block'),
  pavilion: pavilion(),
  road: surface('road'),
  sidewalk: surface('sidewalk'),
  lawn: surface('lawn'),
  plaza: surface('plaza'),
  room: room(),
  'kitchen-counter': counterRun(false),
  'kitchen-island': counterRun(true),
  refrigerator: refrigerator(),
  'reception-counter': receptionCounter(),
  'exam-bed': examBed(),
  'play-mat': softTiles(),
  rug: rug(),
  'bathroom-fixtures': bathroomFixtures(),
  // the shared engine's architecture and accessibility fixtures (src/engine)
  ...ENGINE_ARCHETYPES,
};

export const SCENEKIT_ARCHETYPES: Readonly<Record<string, ArchetypeFactory>> = Object.fromEntries(
  SCENE_ASSETS.flatMap((a) => {
    const f = a.kind === 'glb' ? glbArchetype(a) : PROCEDURAL[a.id];
    return f ? [[a.archetype, f] as const] : [];
  }),
);

/** Catalog entries that have no recipe (must be empty; checked by tests). */
export const MISSING_RECIPES: readonly string[] = SCENE_ASSETS.filter((a) => !(a.archetype in SCENEKIT_ARCHETYPES)).map((a) => a.archetype);
