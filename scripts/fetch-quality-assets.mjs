import fs from 'node:fs/promises';import path from 'node:path';import {createHash} from 'node:crypto';
const origin='https://raw.githubusercontent.com/parrisdigital/repo-magical-kingdom/main/public/assets/world/quaternius/';
const files=['licenses/Stylized_Nature_MegaKit_Standard_LICENSE.txt','nature/Pine_1.glb','nature/Pine_2.glb','nature/CommonTree_1.glb','nature/CommonTree_2.glb','nature/Bush_Common.glb','nature/Bush_Common_Flowers.glb','nature/Fern_1.glb','nature/Flower_3_Group.glb','nature/Grass_Common_Short.glb','nature/Rock_Medium_1.glb','nature/Rock_Medium_2.glb'];
const manifest=[];
for(const file of files){const target=path.join('rescue/assets/quaternius',file);let bytes;try{bytes=await fs.readFile(target);}catch{const r=await fetch(origin+file,{signal:AbortSignal.timeout(30000)});if(!r.ok)throw new Error(`HTTP ${r.status}: ${file}`);bytes=Buffer.from(await r.arrayBuffer());if(file.endsWith('.glb')&&bytes.subarray(0,4).toString()!=='glTF')throw new Error(`Invalid GLB: ${file}`);await fs.mkdir(path.dirname(target),{recursive:true});await fs.writeFile(target,bytes);}
 if(file.endsWith('.txt'))console.log(bytes.toString());
 manifest.push({file,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex'),url:origin+file,license:'CC0-1.0',creator:'Quaternius',upstream:'https://quaternius.com/packs/stylizednaturemegakit.html'});
 if(file.endsWith('.glb')){const j=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)).toString());console.log(file,j.meshes.reduce((s,m)=>s+m.primitives.reduce((a,p)=>a+(j.accessors[p.indices]?.count??0)/3,0),0),'triangles');}
}await fs.writeFile('rescue/assets/quaternius/MANIFEST.json',JSON.stringify(manifest,null,2));
