import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { random, riverZ, noise } from './terrain-core';
import type { World } from './world';

interface Template {meshes:{geometry:THREE.BufferGeometry;material:THREE.Material|THREE.Material[]}[];radius:number;}
const templates=new Map<string,Template>();
export const vegetationAssets=()=>templates as ReadonlyMap<string,Template>;
const wind={value:0};
const names=['Pine_1','Pine_2','CommonTree_1','CommonTree_2','Bush_Common_Flowers','Fern_1','Flower_3_Group','Grass_Common_Short','Rock_Medium_1','Rock_Medium_2'];
function floatGeometry(source:THREE.BufferGeometry,matrix:THREE.Matrix4){
 const g=new THREE.BufferGeometry();
 for(const [name,a]of Object.entries(source.attributes)){const data=new Float32Array(a.count*a.itemSize);for(let i=0;i<a.count;i++)for(let k=0;k<a.itemSize;k++)data[i*a.itemSize+k]=a.getComponent(i,k);g.setAttribute(name,new THREE.BufferAttribute(data,a.itemSize));}
 if(source.index)g.setIndex(Array.from(source.index.array));g.applyMatrix4(matrix);g.computeBoundingBox();g.computeBoundingSphere();return g;
}
export async function loadTree():Promise<void>{
 if(templates.size===names.length)return;
 const loader=new GLTFLoader();loader.setMeshoptDecoder(MeshoptDecoder);
 for(const name of names){
  if(templates.has(name))continue;
  const gltf=await loader.loadAsync(`/rescue/assets/quaternius/nature/${name}.glb`),holder=new THREE.Group();holder.add(gltf.scene);
  let box=new THREE.Box3().setFromObject(holder),c=box.getCenter(new THREE.Vector3()),height=box.max.y-box.min.y;
  gltf.scene.position.sub(new THREE.Vector3(c.x,box.min.y,c.z));holder.scale.setScalar(1/height);holder.updateMatrixWorld(true);box=new THREE.Box3().setFromObject(holder);
  const meshes:Template['meshes']=[];
  holder.traverse(o=>{const m=o as THREE.Mesh;if(!m.isMesh)return;
   const mats=(Array.isArray(m.material)?m.material:[m.material]).map(original=>{
    const mat=original.clone() as THREE.MeshStandardMaterial;mat.roughness=.94;mat.metalness=0;mat.color.multiply(new THREE.Color(.84,.88,.80));
    if(mat.transparent||mat.alphaTest>0){mat.transparent=false;mat.alphaTest=.28;mat.alphaToCoverage=true;mat.side=THREE.DoubleSide;}
    if(!name.startsWith('Rock')){
     mat.onBeforeCompile=shader=>{shader.uniforms.wwWind=wind;shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nuniform float wwWind;').replace('#include <begin_vertex>',`#include <begin_vertex>\nfloat phase=wwWind*.7+position.y*2.;\n#ifdef USE_INSTANCING\nphase+=instanceMatrix[3].x*.07+instanceMatrix[3].z*.05;\n#endif\ntransformed.x+=sin(phase)*.012*pow(max(position.y,0.),1.7);\ntransformed.z+=cos(phase*.83)*.007*pow(max(position.y,0.),1.7);`);};
     mat.customProgramCacheKey=()=> 'worldweaver-vegetation-wind-v1';
    }
    return mat;
   });
   meshes.push({geometry:floatGeometry(m.geometry,m.matrixWorld),material:Array.isArray(m.material)?mats:mats[0]!});
  });
  templates.set(name,{meshes,radius:Math.max(box.max.x-box.min.x,box.max.z-box.min.z)/2});
 }
}
export function animateVegetation(time:number){wind.value=time;}
export function plant(world:World,lowPower=false,software=false){
 if(templates.size!==names.length||world.spec.vegetation===0)return;
 const {spec,field}=world,r=random(spec.seed^0x91477),sets=new Map<string,THREE.Matrix4[]>(),trees:{x:number;z:number;radius:number}[]=[];
 const add=(name:string,x:number,z:number,height:number,sink=0)=>{const list=sets.get(name)??[];list.push(new THREE.Matrix4().compose(new THREE.Vector3(x,field.height(x,z)-sink,z),new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),r()*Math.PI*2),new THREE.Vector3(height*(.85+r()*.25),height,height*(.85+r()*.25))));sets.set(name,list);};
 const pathDistance=(x:number,z:number)=>world.paths.some(p=>p.some(v=>Math.hypot(v.x-x,v.z-z)<2.8));
 const clear=(x:number,z:number,margin:number)=>!world.buildings.some(b=>Math.abs(x-b.pad.x)<b.pad.halfX+margin&&Math.abs(z-b.pad.z)<b.pad.halfZ+margin);
 const budget=Math.round((lowPower?105:165)*(software?.55:1)*spec.vegetation);
 for(let i=0;i<10000&&trees.length<budget;i++){
  const woodland=spec.biome==='temperate',x=(r()-.5)*(woodland?260:360),z=(r()-.5)*(woodland?190:240),y=field.height(x,z);
  if(y<2.2||y>80||Math.abs(field.height(x+1,z)-y)>.65||!clear(x,z,5)||pathDistance(x,z))continue;
  if(spec.terrain==='coast'&&z<5)continue;
  if(spec.water==='river'&&Math.abs(z-riverZ(x,spec.seed))<22)continue;
  if(noise(x/42,z/42,spec.seed^7341)<.4)continue;
  const height=9+r()*7,rad=3.5;
  if(trees.some(t=>Math.hypot(t.x-x,t.z-z)<rad+t.radius))continue;
  const name=spec.biome==='alpine'?(r()<.5?'Pine_1':'Pine_2'):spec.biome==='coastal'?(r()<.6?'Pine_2':'CommonTree_2'):(r()<.5?'CommonTree_1':'CommonTree_2');
  add(name,x,z,height,.06);trees.push({x,z,radius:rad});
 }
 const detailCount=Math.round((lowPower?230:420)*spec.vegetation);
 // Door gardens occupy the measured construction margin, outside architecture.
 // Reuse the same instances instead of adding a material or draw call per home.
 if(spec.gardens!=='none')for(const b of world.buildings){for(const side of [-1,1])for(let j=0;j<(spec.gardens==='landscaped'?9:4);j++){
  const landscaped=spec.gardens==='landscaped',x=b.pad.x+side*(b.pad.halfX-(landscaped?2:1.5)),z=b.pad.z+(j-(landscaped?4:1.5))*(landscaped?.75:2);
  if(!pathDistance(x,z))add(j%2?'Bush_Common_Flowers':'Flower_3_Group',x,z,j%2?(landscaped?1:.8):.4,.02);
 }}
 for(let i=0,n=0;i<9000&&n<detailCount;i++){
  const x=(r()-.5)*250,z=(r()-.5)*160,y=field.height(x,z);
  if(y<.4||!clear(x,z,.8)||pathDistance(x,z))continue;
  const nearTree=trees.some(t=>Math.hypot(t.x-x,t.z-z)<12),pick=r();
  if(!nearTree&&noise(x/18,z/18,spec.seed)<.54)continue;
  let name=pick<.22?'Rock_Medium_1':pick<.35?'Rock_Medium_2':pick<.58?'Fern_1':pick<.76?'Bush_Common_Flowers':pick<.9?'Grass_Common_Short':'Flower_3_Group';
  if(spec.terrain==='coast'&&y<2.5&&!name.startsWith('Rock'))continue;
  const height=name.startsWith('Rock')?.45+r()*.8:name.startsWith('Bush')?.65+r()*.6:name.startsWith('Fern')?.35+r()*.45:.25+r()*.45;
  add(name,x,z,height,name.startsWith('Rock')?.15:.02);n++;
 }
 for(const [name,matrices]of sets){const t=templates.get(name)!;for(const part of t.meshes){
  const mesh=new THREE.InstancedMesh(part.geometry.clone(),part.material,matrices.length);matrices.forEach((m,i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,new THREE.Color().setRGB(.9+r()*.12,.9+r()*.12,.9+r()*.1));});
  mesh.instanceMatrix.needsUpdate=true;mesh.name=name.startsWith('Rock')?'natural-rocks':name.includes('Tree')||name.startsWith('Pine')?'forest':'undergrowth';mesh.userData.asset=name;mesh.castShadow=!name.startsWith('Grass')&&!name.startsWith('Flower');mesh.receiveShadow=true;mesh.computeBoundingSphere();world.root.add(mesh);
 }}
 world.root.userData.vegetation={trees:trees.length,types:Array.from(sets.keys())};
}
