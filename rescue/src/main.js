import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createTerrain } from 'procedural-terrains';
import { createWater } from 'procedural-terrains/water';
import { createClouds } from 'procedural-terrains/clouds';
import { TerrainRenderPipeline } from 'procedural-terrains/render';
import { buildChalet, buildChurch, buildStoneBridge, buildFootbridge, buildParasol } from '/C:/Users/user/WORLDWEAVER/WORLDWEAVER-URGENT-UX/src/photoreal/buildings.ts';
import { pbr, metricBox, withAoUv, setMaxAnisotropy } from '/C:/Users/user/WORLDWEAVER/WORLDWEAVER-URGENT-UX/src/photoreal/pbr.ts';
import { buildGrass } from '/C:/Users/user/WORLDWEAVER/WORLDWEAVER-URGENT-UX/src/photoreal/grass.ts';
import { addLights, applyTimeOfDay, computeSkyProfile } from '/tmp/threejs-sims-house-builder/components/room-organizer/three/lighting.ts';
import { updateSky } from '/tmp/threejs-sims-house-builder/components/room-organizer/three/sky.ts';
import { applyOutdoorWeather } from '/tmp/threejs-sims-house-builder/components/room-organizer/three/outdoor.ts';

const query = new URLSearchParams(location.search);
const mode = query.get('mode') ?? 'finite';
const waterMode = query.get('water') ?? null;
const cloudMode = query.get('clouds') ?? null;
const seedParam = query.get('seed');
const hourParam = Number(query.get('hour') ?? 9);
const weather = query.get('weather') ?? 'clear';

const renderer = new THREE.WebGLRenderer({ canvas: document.querySelector('#c'), antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
const scene = new THREE.Scene();
scene.background = new THREE.Color('#16232b');
const camera = new THREE.PerspectiveCamera(48, innerWidth / innerHeight, 0.3, 4000);
camera.position.set(60, 0, 60);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 20, 0);
controls.update();
const status = document.querySelector('#status');
const button = document.querySelector('#regenerate');
let terrain = null;
let pipeline = null;
let alpine = { groups: [], heights: [] };
let lastSeed = 0;

function terrainHeightAt(x, z) {
  if (!terrain?.sampleHeight) return 0;
  try { return terrain.sampleHeight(x, z); } catch (e) { return 0; }
}

function place(root, x, z, baseY = 0) {
  root.position.set(x, terrainHeightAt(x, z) + baseY, z);
}

function buildVillage() {
  const groups = [];
  const props = { planter: null, flower: null };
  const chaletA = buildChalet({ width: 9, depth: 7, floors: 2, roof: 'roofRed', shutter: 'shutterGreen', balconies: true, seed: 11 }, props);
  place(chaletA, -14, -2, 1.0);
  groups.push(chaletA);
  const chaletB = buildChalet({ width: 7, depth: 6, floors: 2, roof: 'roofGrey', shutter: 'shutterRed', balconies: false, seed: 22 }, props);
  place(chaletB, 16, 4, 1.0);
  groups.push(chaletB);
  const church = buildChurch();
  place(church, -30, -14, 1.5);
  groups.push(church);
  const bridge = buildStoneBridge(26, 5, 40, 9, 34);
  place(bridge, -34, -34, 0);
  groups.push(bridge);
  const footbridge = buildFootbridge(18, 24);
  place(footbridge, -6, -24, 24);
  groups.push(footbridge);
  const parasol = buildParasol();
  parasol.position.set(chaletA.position.x, terrainHeightAt(chaletA.position.x, chaletA.position.z) + 1, chaletA.position.z + 3);
  groups.push(parasol);
  const out = { groups, heights: [] };
  for (const g of groups) {
    g.traverse((n) => {
      if (n.isMesh) {
        out.heights.push(n.position.y);
      }
    });
  }
  return out;
}

async function main() {
  try {
    if (mode === 'infinite') terrain = await (await import('procedural-terrains/infinite')).createInfiniteTerrain({ renderer });
    else if (mode === 'planet') {
      terrain = await (await import('procedural-terrains/planet')).createPlanetTerrain({ renderer, configuration: { layout: { bakeResolution: 128 } } });
      camera.far = 5000;
      camera.position.set(24000, 24000, 30000);
      controls.target.set(0, 0, 0);
      camera.updateProjectionMatrix();
      controls.update();
    } else if (mode === 'mini') {
      terrain = await (await import('procedural-terrains/mini')).createMiniTerrain({ renderer, mini: { recipe: 'cove', quality: 'balanced' } });
      const framing = terrain.mini.framing();
      controls.target.fromArray(framing.target);
      camera.position.copy(controls.target).add(new THREE.Vector3(framing.radius, framing.radius, framing.radius));
      controls.update();
    } else terrain = await createTerrain({ renderer, configuration: seedParam ? { source: { seed: Number(seedParam) } } : undefined });

    if (waterMode) await (await import('procedural-terrains/water')).createWater({ terrain, mode: waterMode });
    if (cloudMode) await (await import('procedural-terrains/clouds')).createClouds({ terrain, mode: cloudMode });
    if (waterMode || cloudMode || mode === 'mini') pipeline = new TerrainRenderPipeline({ renderer, terrains: [terrain] });

    const built = buildVillage();
    alpine = built;
    scene.add(terrain.object);
    for (const g of built.groups) scene.add(g);

    const grass = buildGrass((x, z) => terrainHeightAt(x, z), (x, z) => {
      for (const c of built.groups) {
        // approximate exclusion via chalet/church footprints only
        const p = c.position;
        const d = Math.hypot(x - p.x, z - p.z);
        if (d < 14) return 0;
      }
      if (Math.abs(z) < 20 && Math.abs(x) < 45) return 0;
      return 1;
    });
    scene.add(grass.mesh);

    addLights(THREE, scene);
    const profile = computeSkyProfile(hourParam, weather);
    updateSky(THREE, scene, profile, weather);
    applyOutdoorWeather(scene, weather);
    applyTimeOfDay(THREE, scene, hourParam, weather);

    await terrain.prepare(camera);
    const th = terrainHeightAt(0, 0);
    if (mode !== 'mini' && mode !== 'infinite' && mode !== 'planet') {
      camera.position.y = th + 40;
      controls.target.set(0, th + 12, 0);
      controls.update();
    }
    const density = Number(query.get('density') ?? 0.12);
    const baseCount = grass.mesh.instanceCount;
    grass.mesh.instanceCount = Math.max(1, Math.floor(baseCount * density));
    lastSeed = seedParam ? Number(seedParam) : 1337;
    button.disabled = false;
    const clock = new THREE.Clock();
    const resize = () => {
      renderer.setSize(innerWidth, innerHeight, false);
      camera.aspect = innerWidth / innerHeight;
      camera.updateProjectionMatrix();
    };
    resize();
    window.addEventListener('resize', resize);
    renderer.setAnimationLoop(() => {
      controls.update();
      terrain.update(clock.getDelta(), { camera });
      grass.update(camera, clock.elapsedTime);
      if (pipeline) pipeline.render(scene, camera); else renderer.render(scene, camera);
      const d = terrain.getDiagnostics();
      status.textContent = `Seed ${terrain.configuration.source.seed} · ${d.chunks} chunks · ${renderer.info.render.calls} draw calls`;
    });
    button.addEventListener('click', async () => {
      const seed = (Math.random() * 0xffffffff) >>> 0;
      try {
        if (terrain.mini) await terrain.mini.configure({ seed });
        else await terrain.configure({ source: { seed } });
        lastSeed = seed;
      } catch (error) {
        status.textContent = error.message;
      }
    });
    window.addEventListener(
      'pagehide',
      () => {
        renderer.setAnimationLoop(null);
        window.removeEventListener('resize', resize);
        pipeline?.dispose();
        terrain.dispose();
        controls.dispose();
        renderer.dispose();
      },
      { once: true }
    );
    return { terrain, renderer, scene, camera, house: alpine, grass };
  } catch (error) {
    status.textContent = error.message;
    pipeline?.dispose();
    terrain?.dispose();
    controls.dispose();
    renderer.dispose();
    throw error;
  }
}
export const ready = main();
window.__ww = {
  get terrain() { return terrain; },
  get renderer() { return renderer; },
  get scene() { return scene; },
  get camera() { return camera; },
  get controls() { return controls; },
  get house() { return alpine; },
  get grass() { return grassRef; },
  get seed() { return lastSeed; },
};
let grassRef = null;
