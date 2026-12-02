import fs from 'node:fs/promises';
import path from 'node:path';
const textures=['painted_plaster_wall','dark_wooden_planks','brown_planks_05','rustic_stone_wall','cobblestone_floor_01','grey_roof_tiles_02','clay_roof_tiles_02','white_plaster_02','aerial_grass_rock'];
const root='public/assets/photoreal';
async function get(url){const res=await fetch(url,{signal:AbortSignal.timeout(60000)});if(!res.ok)throw new Error(`Public asset download failed: HTTP ${res.status}`);return res;}
async function save(url,file){try{if((await fs.stat(file)).size>100)return;}catch{}const res=await get(url),bytes=Buffer.from(await res.arrayBuffer());await fs.mkdir(path.dirname(file),{recursive:true});await fs.writeFile(file,bytes);console.log('Downloaded',file);}
for(const id of textures){const files=await(await get(`https://api.polyhaven.com/files/${id}`)).json();for(const [kind,map]of [['Diffuse','diff'],['nor_gl','nor'],['Rough','rough']]){const file=files[kind]?.['1k']?.jpg;if(!file?.url)throw new Error(`Missing ${id}/${kind} 1k JPG in the official asset API.`);await save(file.url,`${root}/textures/${id}/${map}.jpg`);}}
await save('https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/2k/alps_field_2k.hdr',`${root}/hdri/alps_field_2k.hdr`);
// Water normal is part of the MIT-licensed Three.js examples, not a Poly Haven asset.
await save('https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/textures/water/Water_1_M_Normal.jpg',`${root}/water/Water_1_M_Normal.jpg`);
await save('https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/textures/water/Water_2_M_Normal.jpg',`${root}/water/Water_2_M_Normal.jpg`);
console.log('Required rescue assets are present. Quaternius models and Poly Haven sand are committed in rescue/assets with provenance.');
