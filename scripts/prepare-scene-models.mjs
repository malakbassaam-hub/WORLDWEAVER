#!/usr/bin/env node
/**
 * Makes laptop-friendly copies of the deployed scene models:
 *   public/assets/photoreal/models/<id>/<id>.opt.glb  ->  <id>.scene.glb
 *
 * Why: measured in the studio, a neighbourhood scene drew ~2,800 draw calls and
 * 38-52 million triangles, almost all from two trees (185k and 203k triangles
 * each) and a hydrant (45k). The `.scene.glb` copies are simplified to a
 * per-model triangle budget and their meshes are joined per material, which
 * cuts both triangles and draw calls. Meshopt compression is kept.
 * The frozen Alpine Village keeps using the untouched `.opt.glb` files.
 *
 *   node scripts/prepare-scene-models.mjs
 *
 * Budgets come from `window.__ww.models()` measurements (triangles per model).
 */
import { execFileSync } from 'node:child_process';
import { existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = 'public/assets/photoreal/models';
/** simplify ratio (1 = keep all triangles); every model is joined per material. */
const RATIO = {
  tree_small_02: 0.14, // 185k -> ~26k (9k left the foliage too sparse)
  fir_tree_01: 0.09, // 203k -> ~18k
  fire_hydrant: 0.09, // 45k -> ~4k
  flower_ursinia: 0.22,
  flower_gazania: 0.33,
  shrub_02: 0.45,
};
const IDS = [
  'tree_small_02', 'fir_tree_01', 'shrub_02', 'flower_gazania', 'flower_ursinia', 'grass_medium_02', 'boulder_01', 'potted_plant_01', 'potted_plant_02', 'planter_box_01', 'fern_02',
  'street_lamp_01', 'painted_wooden_bench', 'modular_street_seating', 'metal_trash_can', 'fire_hydrant', 'wooden_picnic_table', 'outdoor_table_chair_set_01', 'covered_car',
  'sofa_02', 'ArmChair_01', 'modern_arm_chair_01', 'dining_table', 'dining_chair_02', 'modern_coffee_table_01', 'side_table_01', 'painted_wooden_cabinet', 'drawer_cabinet',
  'wooden_bookshelf_worn', 'old_bed_frame', 'television_02', 'electric_stove', 'modern_ceiling_lamp_01', 'wheelchair_01', 'metal_office_desk', 'SchoolChair_01', 'SchoolDesk_01',
  'rubber_duck_toy', 'football', 'standing_chalkboard_01',
];
const run = (args) =>
  execFileSync('npx', ['--yes', '@gltf-transform/cli@4', ...args], { stdio: 'pipe', shell: true, env: { ...process.env, NODE_OPTIONS: '--max-old-space-size=2500' } });

for (const id of IDS) {
  const src = join(ROOT, id, `${id}.opt.glb`);
  const dst = join(ROOT, id, `${id}.scene.glb`);
  if (!existsSync(src)) {
    console.log(`skip ${id}: no .opt.glb`);
    continue;
  }
  if (existsSync(dst)) {
    console.log(`have ${id}`);
    continue;
  }
  const tmp1 = join(ROOT, id, `${id}.tmp1.glb`);
  const tmp2 = join(ROOT, id, `${id}.tmp2.glb`);
  try {
    let current = src;
    const r = RATIO[id];
    if (r !== undefined) {
      run(['simplify', current, tmp1, '--ratio', String(r), '--error', '0.02']);
      current = tmp1;
    }
    run(['join', current, tmp2]);
    run(['meshopt', tmp2, dst, '--level', 'medium']);
    console.log(`ok   ${id}`);
  } catch (e) {
    console.log(`FAIL ${id}: ${String(e.stderr ?? e.message).slice(0, 200)}`);
  }
}

