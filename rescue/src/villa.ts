import * as THREE from 'three';
import {buildBuilding,BUILDINGS} from '../../src/render/scenekit-buildings';
import {metricBox,pbr} from '../../src/photoreal/pbr';
import {waterMaterial} from './water';
import {random} from './terrain-core';
import type{SceneSpec}from './spec';
const materials=new Map<string,THREE.MeshStandardMaterial>();
function material(id:string,color:number,tile=2){const key=`${id}:${color}`;let m=materials.get(key);if(!m){m=pbr(id,{tile,color,roughness:.8});materials.set(key,m);}return m;}
/** Reuses the proven building kit, with distinct interlocking wings, shaded
 * terraces, glazing, glass balconies and a real pool/pergola composition. */
export function buildVilla(spec:SceneSpec,index:number){
 const root=new THREE.Group(),r=random(spec.seed+index*173),wide=index%3!==1,w=12+r()*2,d=8+r()*2;
 const plaster=material('white_plaster_02',spec.palette==='warm'?0xf0ddc5:0xf0efea),stone=material('rustic_stone_wall',0xb7afa0),timber=material('brown_planks_05',0x91765c),glass=new THREE.MeshStandardMaterial({name:'villa-glazing',color:0x71969e,roughness:.12,metalness:.3,transparent:true,opacity:.7});glass.userData.rescueOwned=true;
 const box=(width:number,height:number,depth:number,x:number,y:number,z:number,mat:THREE.Material)=>{const m=new THREE.Mesh(metricBox(width,height,depth),mat);m.position.set(x,y,z);m.castShadow=m.receiveShadow=true;root.add(m);return m;};
 const storeys=index%3===1?1:2,main=buildBuilding({...BUILDINGS['house-modern']!,w,d,storeys,porch:false,balconies:storeys===2,cladding:true},'#f0efea');if(index%3===2)main.group.position.set(-1.5,0,-1.5);root.add(main.group);main.paintable.forEach(m=>m.userData.rescueOwned=true);
 const wing=buildBuilding({...BUILDINGS['house-modern']!,w:wide?8:6,d:wide?10:12,storeys:index%3===2?2:1,porch:false,cladding:index%2===0},'#e5dfd3');wing.group.position.set(w/2+2.8,0,1.7);root.add(wing.group);wing.paintable.forEach(m=>m.userData.rescueOwned=true);
 for(const side of [-1,1]){const offset=index%3===2?-1.5:0;box(w*.72,2.35,.08,offset,1.65,(index%3===2?-1.5:0)+side*(d/2+.08),glass);if(storeys===2)box(w*.57,2.15,.08,offset,4.75,(index%3===2?-1.5:0)+side*(d/2+.08),glass);box(.9,storeys*3.1,.11,offset+w*.39,storeys*1.55,(index%3===2?-1.5:0)+side*(d/2+.15),timber);}
 box(w+10,.6,d+10,3,-.1,2,stone);box(w+2,.18,4,0,3.1,d/2+1.8,plaster);
 box(w+1,.9,.06,0,3.7,d/2+3.6,glass);for(const x of [-w/2,w/2])box(.07,.9,3.7,x,3.7,d/2+1.8,glass);
 for(let i=0;i<7;i++)box(.14,2.8,.15,w/2+2.4+i*.28,1.7,d/2+3.1,timber);
 const px=-w/2-3.6,pz=1.8,pw=4,pd=9;
 box(pw+.7,.5,pd+.7,px,.2,pz,plaster);box(pw,.06,pd,px,.48,pz,material('painted_plaster_wall',0x377e8b));
 const poolG=new THREE.PlaneGeometry(pw-.25,pd-.25,6,12);poolG.rotateX(-Math.PI/2);poolG.translate(px,.55,pz);poolG.setAttribute('waterDepth',new THREE.Float32BufferAttribute(new Float32Array(poolG.getAttribute('position').count).fill(1.2),1));const pool=new THREE.Mesh(poolG,waterMaterial(false));pool.name='villa-pool';root.add(pool);
 const pergolaX=w/2+2.6,pergolaZ=d/2+3;
 for(const sx of [-1,1])for(const sz of [-1,1])box(.16,2.8,.16,pergolaX+sx*2.2,1.7,pergolaZ+sz*1.5,timber);
 for(let i=0;i<9;i++)box(.12,.18,3.5,pergolaX-2.3+i*.58,3.15,pergolaZ,timber);
 box(3,.2,1,pergolaX,.75,pergolaZ,plaster);box(3,.6,.25,pergolaX,1.05,pergolaZ+.45,timber);
 root.userData.kind='villa';root.userData.archetype=index%3===0?'contemporary-courtyard-villa':index%3===1?'contemporary-pavilion-villa':'contemporary-terrace-villa';return root;
}
