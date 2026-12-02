import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';

const root=process.cwd(),out=path.resolve(root,'dist-rescue');
if(!out.startsWith(root+path.sep))throw new Error('Build output must stay inside the workspace.');
const textures=['painted_plaster_wall','dark_wooden_planks','brown_planks_05','rustic_stone_wall','cobblestone_floor_01','grey_roof_tiles_02','clay_roof_tiles_02','white_plaster_02','aerial_grass_rock'];
const files=textures.flatMap(id=>['diff','nor','rough'].map(map=>`assets/photoreal/textures/${id}/${map}.jpg`));
files.push('assets/photoreal/hdri/alps_field_2k.hdr','assets/photoreal/water/Water_1_M_Normal.jpg','assets/photoreal/water/Water_2_M_Normal.jpg');
// Fail before building if required sources are missing. Do not produce a partial package.
for(const file of files)await fs.access(path.join(root,'public',file));
execFileSync(process.execPath,['node_modules/typescript/bin/tsc','--noEmit','-p','rescue/tsconfig.json'],{stdio:'inherit'});
execFileSync(process.execPath,['node_modules/vite/bin/vite.js','build','--config','rescue/stable.vite.config.ts'],{stdio:'inherit',env:{...process.env,VITE_CONFIG_NATIVE_IGNORE_WARNING:'true'}});
const manifest=[];
async function copy(source,destination,origin,license='CC0-1.0'){const bytes=await fs.readFile(source);await fs.mkdir(path.dirname(destination),{recursive:true});await fs.writeFile(destination,bytes);manifest.push({file:path.relative(out,destination).replaceAll('\\','/'),bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex'),origin,license});}
for(const file of files)await copy(path.join(root,'public',file),path.join(out,file),file.includes('/water/')?'Three.js examples':'Poly Haven',file.includes('/water/')?'MIT':'CC0-1.0');
for(const folder of ['nature','licenses','impostors'])for(const file of await fs.readdir(path.join(root,'rescue/assets/quaternius',folder)))await copy(path.join(root,'rescue/assets/quaternius',folder,file),path.join(out,'rescue/assets/quaternius',folder,file),'Quaternius / Stylized Nature MegaKit Standard and CC0 render derivatives');
for(const file of await fs.readdir(path.join(root,'rescue/assets/sand_01')))await copy(path.join(root,'rescue/assets/sand_01',file),path.join(out,'rescue/assets/sand_01',file),'Poly Haven / sand_01');
await copy(path.join(root,'rescue/assets/quaternius/MANIFEST.json'),path.join(out,'rescue/assets/quaternius/MANIFEST.json'),'Quaternius source URLs and hashes');
await copy(path.join(root,'node_modules/three/LICENSE'),path.join(out,'THREE-LICENSE.txt'),'Three.js','MIT');
await fs.writeFile(path.join(out,'ASSET_MANIFEST.json'),JSON.stringify(manifest,null,2));
await fs.copyFile(path.join(root,'LICENSE'),path.join(out,'LICENSE'));
console.log(`Packaged ${manifest.length} licensed asset files (${(manifest.reduce((s,a)=>s+a.bytes,0)/1048576).toFixed(1)} MiB). Entry: /rescue/studio.html`);
