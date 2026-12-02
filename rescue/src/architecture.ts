import * as THREE from 'three';
import {BUILDINGS,buildBuilding,type BuildingSpec} from '../../src/render/scenekit-buildings';
import {pbr,metricBox} from '../../src/photoreal/pbr';
import type {SceneSpec} from './spec';
import {random} from './terrain-core';
import {buildVilla}from './villa';
let foundation:THREE.MeshStandardMaterial|null=null;
export function catalogBuilding(spec:SceneSpec,index:number,courtyard:(seed:number)=>THREE.Group):THREE.Group|null{
 const r=random(spec.seed+index*173),family=spec.architecture;
 if(family==='chalet')return null;
 if(family==='villa')return buildVilla(spec,index);
 if(family==='courtyard'||family==='coastal'&&index%3===0){const g=courtyard(spec.seed+index);g.userData.archetype='mediterranean-courtyard';return g;}
 const key=family==='modern'?'house-modern':family==='cabin'?'house-gable':index%3===1?'house-gable':'house-villa';
 const original=BUILDINGS[key]!;
 const config:BuildingSpec={...original,w:original.w*(.88+r()*.2),d:original.d*(.88+r()*.2),storeys:family==='cabin'?1:family==='modern'&&index%3===0?1:2,porch:family==='modern'?index%2===0:true,roofTex:family==='cabin'||family==='modern'?'grey_roof_tiles_02':index%2?'clay_roof_tiles_02':'grey_roof_tiles_02'};
 const {group,paintable}=buildBuilding(config,'#ffffff');
 const colors=spec.palette==='pastel'?[0xe5d3c8,0xd4dfda,0xe7dfc7,0xd8d4dd]:spec.palette==='cool'?[0xd9e2e1,0xc7d4d9,0xe3e7e2]:[0xf0e7d8,0xe3d7c3,0xf1eddf,0xd8ded4];
 for(const mat of paintable){mat.color.set(colors[index%colors.length]!);mat.userData.rescueOwned=true;
  if(family==='cabin'){const wood=pbr('dark_wooden_planks',{tile:2,color:0xffffff,roughness:.95});mat.map=wood.map;mat.normalMap=wood.normalMap;mat.roughnessMap=wood.roughnessMap;mat.color.set(index%2?0xb49a7c:0x9d8062);wood.dispose();}
 }
 foundation??=pbr('rustic_stone_wall',{tile:2.4,color:0xbeb8ab,roughness:1});
 const plinth=new THREE.Mesh(metricBox(config.w+.2,1.2,config.d+.2),foundation);plinth.position.y=-.48;plinth.castShadow=plinth.receiveShadow=true;group.add(plinth);
 group.userData.kind=family;group.userData.archetype=family==='modern'?(config.storeys===1?'modern-pavilion':'modern-residence'):family==='cabin'?'timber-gabled-cabin':key==='house-villa'?'coastal-hip-villa':'coastal-gabled-home';
 return group;
}
