#!/usr/bin/env node
/**
 * Second asset pack for realistic AI-generated scenes: CC0 furniture, street
 * furniture, vehicles, trees and floor/road/wall PBR textures from Poly Haven
 * (https://polyhaven.com, CC0 1.0). Complements scripts/fetch-photoreal-assets.mjs
 * (alpine pack, frozen); both packs share public/assets/photoreal/.
 *
 *   node scripts/fetch-scene-assets.mjs
 *
 * Raw downloads go to assets-src/ (git-ignored, never deployed). Only optimised
 * `.opt.glb` files and 1k textures land in public/. Each model is optimised in
 * its own child process (heap-capped) and a failure skips that model instead of
 * aborting, so one oversized asset cannot take the machine down.
 * Writes docs/photoreal/SCENE_ASSET_MANIFEST.json (committed): source URLs,
 * licence, raw and deployed sizes, and every skipped asset with the reason.
 */
import { mkdir, writeFile, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';

const OUT = 'public/assets/photoreal';
const RAW = 'assets-src/photoreal';
const API = 'https://api.polyhaven.com';
const LICENSE = { id: 'CC0-1.0', url: 'https://polyhaven.com/license', attribution: 'Not required (Poly Haven, CC0).' };
/** Raw downloads above this size are skipped (7.7 GB machine; see the alpine pack's rejected pine tree). */
const MAX_RAW_BYTES = 120 * 1024 * 1024;

const TEXTURES = [
  ['asphalt_02', '1k', 'Streets'],
  ['concrete_floor_01', '1k', 'Pavements, plazas, hospital floors'],
  ['wood_floor', '1k', 'Interior timber floors'],
  ['floor_tiles_06', '1k', 'Interior tiled floors (kitchens, bathrooms, clinics)'],
  ['white_plaster_02', '1k', 'Interior walls and ceilings'],
  ['red_brick_03', '1k', 'Brick facades'],
  ['leafy_grass', '1k', 'Lawns and gardens'],
];
/** [id, purpose] */
const MODELS = [
  ['tree_small_02', 'Broadleaf street and garden tree'],
  ['covered_car', 'Parked car (covered)'],
  ['fire_hydrant', 'Street fire hydrant'],
  ['metal_trash_can', 'Street bin'],
  ['street_lamp_01', 'Street lamp'],
  ['modular_street_seating', 'Public seating'],
  ['wooden_picnic_table', 'Garden picnic table'],
  ['potted_plant_02', 'Potted plant'],
  ['potted_plant_01', 'Potted plant'],
  ['fern_02', 'Fern'],
  ['sofa_02', 'Living-room sofa'],
  ['ArmChair_01', 'Armchair'],
  ['modern_arm_chair_01', 'Modern armchair'],
  ['dining_table', 'Dining table'],
  ['dining_chair_02', 'Dining chair'],
  ['modern_coffee_table_01', 'Coffee table'],
  ['side_table_01', 'Side table'],
  ['painted_wooden_cabinet', 'Cabinet'],
  ['drawer_cabinet', 'Chest of drawers'],
  ['wooden_bookshelf_worn', 'Bookshelf'],
  ['electric_stove', 'Kitchen stove'],
  ['old_bed_frame', 'Bed frame'],
  ['television_02', 'Television'],
  ['modern_ceiling_lamp_01', 'Ceiling lamp'],
  ['wheelchair_01', 'Wheelchair'],
  ['metal_office_desk', 'Reception or office desk'],
  ['SchoolChair_01', 'Small chair'],
  ['SchoolDesk_01', 'Small desk'],
  ['rubber_duck_toy', 'Toy'],
  ['football', 'Toy ball'],
  ['standing_chalkboard_01', 'Standing board'],
];
const MAPS = { Diffuse: 'diff', nor_gl: 'nor', Rough: 'rough', AO: 'ao' };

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
const rel = (p) => p.replace(/\\/g, '/').replace(/^public/, '');
const manifest = { generated: new Date().toISOString(), source: 'Poly Haven (https://polyhaven.com)', license: LICENSE, assets: [], skipped: [] };

for (const [id, res, purpose] of TEXTURES) {
  try {
    const files = await json(`${API}/files/${id}`);
    const out = [];
    for (const [key, short] of Object.entries(MAPS)) {
      const entry = files[key]?.[res]?.jpg;
      if (!entry) continue;
      const path = join(OUT, 'textures', id, `${short}.jpg`);
      out.push({ map: short, path: rel(path), url: entry.url, bytes: await download(entry.url, path) });
    }
    manifest.assets.push({ id, type: 'texture', resolution: res, purpose, page: `https://polyhaven.com/a/${id}`, files: out, license: LICENSE.id });
    console.log(`texture ${id} ${out.length} maps`);
  } catch (e) {
    manifest.skipped.push({ id, type: 'texture', reason: String(e.message ?? e) });
    console.log(`SKIP texture ${id}: ${e.message}`);
  }
}

for (const [id, purpose] of MODELS) {
  try {
    const files = await json(`${API}/files/${id}`);
    const g = files.gltf?.['1k']?.gltf;
    if (!g) throw new Error('no 1k glTF');
    const declared = (g.size ?? 0) + Object.values(g.include ?? {}).reduce((n, x) => n + (x.size ?? 0), 0);
    if (declared > MAX_RAW_BYTES) throw new Error(`raw ${(declared / 1048576).toFixed(0)} MB exceeds the ${MAX_RAW_BYTES / 1048576} MB limit`);
    const dir = join(RAW, 'models', id);
    const gltfPath = join(dir, `${id}.gltf`);
    const sources = [{ path: gltfPath.replace(/\\/g, '/'), url: g.url, bytes: await download(g.url, gltfPath) }];
    for (const [r, inc] of Object.entries(g.include ?? {})) {
      const p = join(dir, r);
      sources.push({ path: p.replace(/\\/g, '/'), url: inc.url, bytes: await download(inc.url, p) });
    }
    const opt = join(OUT, 'models', id, `${id}.opt.glb`);
    const ratio = id.includes('tree') ? '0.03' : '0.5';
    if (!existsSync(opt)) {
      await mkdir(dirname(opt), { recursive: true });
      execFileSync('npx', ['--yes', '@gltf-transform/cli@4', 'optimize', gltfPath, opt, '--join', 'false', '--simplify-ratio', ratio, '--simplify-error', '0.002', '--texture-compress', 'webp', '--texture-size', id.includes('tree') ? '1024' : '512', '--compress', 'meshopt'], {
        stdio: 'inherit',
        shell: true,
        env: { ...process.env, NODE_OPTIONS: '--max-old-space-size=3500' },
      });
    }
    const optBytes = (await stat(opt)).size;
    const rawBytes = sources.reduce((n, f) => n + f.bytes, 0);
    manifest.assets.push({ id, type: 'model', resolution: '1k', purpose, page: `https://polyhaven.com/a/${id}`, license: LICENSE.id, deployed: { path: rel(opt), bytes: optBytes }, optimisation: { tool: '@gltf-transform/cli@4 optimize', simplifyRatio: Number(ratio), rawBytes }, sources });
    console.log(`model ${id} raw ${(rawBytes / 1048576).toFixed(1)} MB -> ${(optBytes / 1024).toFixed(0)} KB`);
  } catch (e) {
    manifest.skipped.push({ id, type: 'model', reason: String(e.message ?? e).slice(0, 300) });
    console.log(`SKIP model ${id}: ${String(e.message ?? e).slice(0, 200)}`);
  }
}
manifest.deployedBytes = manifest.assets.reduce((n, a) => n + (a.deployed ? a.deployed.bytes : a.files.reduce((m, f) => m + f.bytes, 0)), 0);
await mkdir('docs/photoreal', { recursive: true });
await writeFile('docs/photoreal/SCENE_ASSET_MANIFEST.json', JSON.stringify(manifest, null, 2));
console.log(`done: ${manifest.assets.length} assets, ${manifest.skipped.length} skipped, ${(manifest.deployedBytes / 1048576).toFixed(1)} MB deployed`);
