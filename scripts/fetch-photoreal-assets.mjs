#!/usr/bin/env node
/**
 * Downloads the CC0 assets of the photoreal alpine slice from Poly Haven
 * (https://polyhaven.com, license: CC0 1.0, no attribution required) into
 * public/assets/photoreal/ and writes public/assets/photoreal/manifest.json
 * plus docs/photoreal/ASSET_MANIFEST.json (committed) with source URLs,
 * license, resolution and byte sizes.
 *
 *   node scripts/fetch-photoreal-assets.mjs
 *
 * Binaries are not committed (see .gitignore); rerun this script after a
 * clone. Only Poly Haven's public API is used; nothing is paid or private.
 */
import { mkdir, writeFile, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';

const OUT = 'public/assets/photoreal';
/** Raw model downloads (not deployed): only optimised .opt.glb files go to public/. */
const RAW = 'assets-src/photoreal';
const API = 'https://api.polyhaven.com';
const LICENSE = { id: 'CC0-1.0', url: 'https://polyhaven.com/license', attribution: 'Not required (Poly Haven, CC0). Credited in docs/photoreal/ASSET_MANIFEST.json.' };

/** [id, resolution, purpose] */
const HDRIS = [['alps_field', '4k', 'Sky, sun direction and image-based lighting (alpine meadow, daylight)']];
const TEXTURES = [
  ['painted_plaster_wall', '2k', 'House walls (white lime plaster)'],
  ['dark_wooden_planks', '2k', 'Chalet upper storey timber cladding'],
  ['brown_planks_05', '1k', 'Balconies, shutters, beams'],
  ['grey_roof_tiles_02', '2k', 'Roof tiles'],
  ['clay_roof_tiles_02', '1k', 'Alternative roof tiles (church, variation)'],
  ['rustic_stone_wall', '2k', 'Stone plinths, church tower, bridge'],
  ['cobblestone_floor_01', '2k', 'Village street'],
  ['aerial_grass_rock', '2k', 'Meadow terrain'],
  ['aerial_rocks_02', '2k', 'Mountain rock faces'],
  ['snow_02', '1k', 'Snow on peaks'],
  ['coast_sand_rocks_02', '1k', 'River bed'],
  ['forest_ground_04', '1k', 'Terrain under trees'],
];
const MODELS = [
  ['fir_tree_01', '1k', 'Spruce/fir forest'],
  ['shrub_01', '1k', 'Shrubs'],
  ['shrub_02', '1k', 'Shrubs'],
  ['shrub_03', '1k', 'Shrubs'],
  ['shrub_04', '1k', 'Shrubs'],
  ['boulder_01', '1k', 'Boulders on banks'],
  ['coast_rocks_01', '1k', 'River rocks'],
  ['grass_medium_01', '1k', 'Grass clumps'],
  ['grass_medium_02', '1k', 'Grass clumps'],
  ['flower_gazania', '1k', 'Flowers along banks'],
  ['flower_ursinia', '1k', 'Flowers along banks'],
  ['planter_box_01', '1k', 'Balcony flower boxes'],
  ['outdoor_table_chair_set_01', '1k', 'Riverside café seating'],
  ['street_lamp_02', '1k', 'Street lamps'],
  ['painted_wooden_bench', '1k', 'Benches'],
];
const TEXTURE_MAPS = { Diffuse: 'diff', nor_gl: 'nor', Rough: 'rough', AO: 'ao', Displacement: 'disp' };

async function json(url) {
  const r = await fetch(url, { headers: { 'user-agent': 'worldweaver-asset-fetch/1.0' } });
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  return r.json();
}

async function download(url, path) {
  try {
    const s = await stat(path);
    if (s.size > 0) return s.size;
  } catch {
    /* not downloaded yet */
  }
  const r = await fetch(url, { headers: { 'user-agent': 'worldweaver-asset-fetch/1.0' } });
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  const buf = Buffer.from(await r.arrayBuffer());
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, buf);
  return buf.length;
}

const manifest = { generated: new Date().toISOString(), source: 'Poly Haven (https://polyhaven.com)', license: LICENSE, assets: [] };

for (const [id, res, purpose] of HDRIS) {
  const files = await json(`${API}/files/${id}`);
  const f = files.hdri[res].hdr;
  const path = join(OUT, 'hdri', `${id}_${res}.hdr`);
  const bytes = await download(f.url, path);
  manifest.assets.push({ id, type: 'hdri', resolution: res, purpose, page: `https://polyhaven.com/a/${id}`, files: [{ path: path.replace(/\\/g, '/').replace(/^public/, ''), url: f.url, bytes }], license: LICENSE.id });
  console.log(`hdri ${id} ${bytes}`);
}

for (const [id, res, purpose] of TEXTURES) {
  const files = await json(`${API}/files/${id}`);
  const out = [];
  for (const [key, short] of Object.entries(TEXTURE_MAPS)) {
    const entry = files[key]?.[res]?.jpg ?? files[key]?.[res]?.png;
    if (!entry) continue;
    const ext = entry.url.endsWith('.png') ? 'png' : 'jpg';
    const path = join(OUT, 'textures', id, `${short}.${ext}`);
    const bytes = await download(entry.url, path);
    out.push({ map: short, path: path.replace(/\\/g, '/').replace(/^public/, ''), url: entry.url, bytes });
  }
  manifest.assets.push({ id, type: 'texture', resolution: res, purpose, page: `https://polyhaven.com/a/${id}`, files: out, license: LICENSE.id });
  console.log(`texture ${id} ${out.length} maps`);
}

for (const [id, res, purpose] of MODELS) {
  const files = await json(`${API}/files/${id}`);
  const g = files.gltf[res].gltf;
  const dir = join(RAW, 'models', id);
  const out = [];
  const gltfPath = join(dir, `${id}.gltf`);
  out.push({ path: gltfPath.replace(/\\/g, '/').replace(/^public/, ''), url: g.url, bytes: await download(g.url, gltfPath) });
  for (const [rel, inc] of Object.entries(g.include ?? {})) {
    const p = join(dir, rel);
    out.push({ path: p.replace(/\\/g, '/').replace(/^public/, ''), url: inc.url, bytes: await download(inc.url, p) });
  }
  // Optimise: simplify (trees are millions of triangles raw), meshopt geometry, WebP textures.
  const opt = join(OUT, 'models', id, `${id}.opt.glb`);
  const ratio = id.includes('tree') ? '0.03' : /rock|boulder/.test(id) ? '0.1' : '0.5';
  if (!existsSync(opt)) {
    await mkdir(dirname(opt), { recursive: true });
    execFileSync('npx', ['--yes', '@gltf-transform/cli@4', 'optimize', gltfPath, opt, '--join', 'false', '--simplify-ratio', ratio, '--simplify-error', '0.002', '--texture-compress', 'webp', '--texture-size', id.includes('tree') ? '1024' : '512', '--compress', 'meshopt'], { stdio: 'inherit', shell: true, env: { ...process.env, NODE_OPTIONS: '--max-old-space-size=6000' } });
  }
  const optBytes = (await stat(opt)).size;
  const rawBytes = out.reduce((n, f) => n + f.bytes, 0);
  manifest.assets.push({ id, type: 'model', resolution: res, purpose, page: `https://polyhaven.com/a/${id}`, license: LICENSE.id, deployed: { path: opt.replace(/\\/g, '/').replace(/^public/, ''), bytes: optBytes }, optimisation: { tool: '@gltf-transform/cli@4 optimize', simplifyRatio: Number(ratio), geometry: 'meshopt', textures: id.includes('tree') ? 'webp, max 1024' : 'webp, max 512', rawBytes, reduction: `${(100 - (optBytes / rawBytes) * 100).toFixed(1)}%` }, sources: out });
  console.log(`model ${id} ${out.length} files`);
}

manifest.rejected = [{ id: 'pine_tree_01', page: 'https://polyhaven.com/a/pine_tree_01', reason: 'Raw 905 MB; gltf-transform simplify ran out of WASM memory (memory access out of bounds) on a 7.7 GB machine. Not used.' }];
const total = manifest.assets.reduce((n, a) => n + (a.deployed ? a.deployed.bytes : a.files.reduce((m, f) => m + f.bytes, 0)), 0);
manifest.deployedBytes = total;
await mkdir(OUT, { recursive: true });
await writeFile(join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 2));
await mkdir('docs/photoreal', { recursive: true });
await writeFile('docs/photoreal/ASSET_MANIFEST.json', JSON.stringify(manifest, null, 2));
console.log(`total ${(total / 1048576).toFixed(1)} MB in ${manifest.assets.length} assets`);
