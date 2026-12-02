import * as THREE from 'three';
import{mergeGeometries}from 'three/addons/utils/BufferGeometryUtils.js';
import{random,noise}from './terrain-core';
import type{World}from './world';
interface TreeTemplate{meshes:{geometry:THREE.BufferGeometry;material:THREE.Material|THREE.Material[]}[];}
interface RenderAsset{name:string;quadWidth:number;quadHeight:number;centerY:number;}
interface FarTree{name:string;position:THREE.Vector3;matrix:THREE.Matrix4;card:THREE.InstancedMesh;index:number;}
interface State{trees:FarTree[];pools:Map<string,THREE.InstancedMesh[]>;selected:Set<FarTree>;last:THREE.Vector3;budget:number;}
const assets=new Map<string,{geometry:THREE.BufferGeometry;texture:THREE.Texture}>(),states=new WeakMap<World,State>();
export async function loadFarVegetation(){
 if(assets.size===4)return;
 const response=await fetch('/rescue/assets/quaternius/impostors/MANIFEST.json');if(!response.ok)throw new Error('Distant-tree manifest could not load.');const manifest=await response.json()as{results:RenderAsset[]};
 const loader=new THREE.TextureLoader();
 for(const entry of manifest.results){if(assets.has(entry.name))continue;const texture=await loader.loadAsync(`/rescue/assets/quaternius/impostors/${entry.name}.png`);texture.colorSpace=THREE.SRGBColorSpace;
  const planes=Array.from({length:3},(_,i)=>{const g=new THREE.PlaneGeometry(entry.quadWidth,entry.quadHeight);g.rotateY(i*Math.PI/3);g.translate(0,entry.centerY,0);return g;});const geometry=mergeGeometries(planes,false);planes.forEach(g=>g.dispose());if(!geometry)throw new Error('Distant-tree geometry could not be built.');geometry.computeBoundingSphere();assets.set(entry.name,{geometry,texture});
 }
}
/** Low-detail forest stands use real renders of the selected CC0 trees, never
 * cones. Native versions are promoted around the exploring camera. */
export function plantFarVegetation(world:World,templates:ReadonlyMap<string,TreeTemplate>,lowPower:boolean,software:boolean){
 if(assets.size!==4||world.spec.vegetation===0||states.has(world))return;
 const {spec,field}=world,r=random(spec.seed^0x7f939a),sets=new Map<string,{position:THREE.Vector3;matrix:THREE.Matrix4}[]>(),grid=new Map<string,{x:number;z:number}[]>();
 const root=new THREE.Group();root.name='distant-forest';const target=Math.round((lowPower?900:1400)*spec.vegetation);let count=0;
 for(let attempt=0;attempt<25000&&count<target;attempt++){
  const coast=spec.terrain==='coast',back=r()<.78;let x:number,z:number;
  if(coast){x=(r()-.5)*540;z=135+r()*145;}else if(back){x=(r()-.5)*530;z=-82-r()*195;}else{x=(r()<.5?-1:1)*(145+r()*130);z=-90+r()*210;}
  const y=field.height(x,z);if(y<1||y>85||Math.abs(field.height(x+1,z)-y)>.8||noise(x/38,z/34,spec.seed^1987)<.37)continue;
  if(!coast&&z>35&&Math.abs(x-z*.78)<65)continue;
  if(world.buildings.some(b=>Math.abs(x-b.pad.x)<b.pad.halfX+8&&Math.abs(z-b.pad.z)<b.pad.halfZ+8))continue;
  const gx=Math.floor(x/7),gz=Math.floor(z/7);let close=false;
  for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++)if(grid.get(`${gx+dx},${gz+dz}`)?.some(p=>(p.x-x)**2+(p.z-z)**2<49))close=true;
  if(close)continue;const key=`${gx},${gz}`,cell=grid.get(key)??[];cell.push({x,z});grid.set(key,cell);
  const name=spec.biome==='alpine'?(r()<.5?'Pine_1':'Pine_2'):spec.biome==='coastal'?(r()<.75?'Pine_2':'CommonTree_2'):r()<.22?'Pine_2':r()<.5?'CommonTree_1':'CommonTree_2';
  const height=9+r()*8,position=new THREE.Vector3(x,y-.04,z),matrix=new THREE.Matrix4().compose(position,new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),r()*Math.PI*2),new THREE.Vector3(height,height,height));
  const list=sets.get(name)??[];list.push({position,matrix});sets.set(name,list);count++;
 }
 const state:State={trees:[],pools:new Map(),selected:new Set(),last:new THREE.Vector3(Infinity,Infinity,Infinity),budget:software?12:lowPower?32:48};
 const night=spec.time==='night',warm=spec.time==='sunset'||spec.time==='dawn',brightness=night?.13:warm?.72:1;
 for(const [name,instances]of sets){const asset=assets.get(name)!;const material=new THREE.MeshBasicMaterial({name:`${name}-CC0-distant-render`,map:asset.texture,alphaTest:.42,side:THREE.DoubleSide,toneMapped:false,color:new THREE.Color().setRGB(brightness,brightness*(warm?.94:1),brightness*(warm?.83:1))});material.userData.rescueOwned=true;
  const mesh=new THREE.InstancedMesh(asset.geometry.clone(),material,instances.length);mesh.name='forest';mesh.userData.asset=`${name}-distant-render`;instances.forEach((instance,index)=>{mesh.setMatrixAt(index,instance.matrix);state.trees.push({name,...instance,card:mesh,index});});mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();root.add(mesh);
  const template=templates.get(name);if(!template)throw new Error('Native tree LOD is missing.');const pools=template.meshes.map(part=>{const pool=new THREE.InstancedMesh(part.geometry.clone(),part.material,state.budget);pool.name='forest';pool.userData.asset=`${name}-native-LOD`;pool.visible=false;pool.count=0;pool.castShadow=pool.receiveShadow=true;root.add(pool);return pool;});state.pools.set(name,pools);
 }
 world.root.add(root);world.root.userData.farVegetation={trees:count,nativePromoted:0,assetSource:'CC0 Quaternius models and rendered derivatives'};states.set(world,state);
}
export function updateFarVegetation(world:World,cameraPosition:THREE.Vector3):boolean{
 const state=states.get(world);if(!state||state.last.distanceToSquared(cameraPosition)<100)return false;state.last.copy(cameraPosition);
 const selected=state.trees.map(tree=>({tree,d:tree.position.distanceToSquared(cameraPosition)})).filter(v=>v.d<10000).sort((a,b)=>a.d-b.d).slice(0,state.budget).map(v=>v.tree),next=new Set(selected);
 if(next.size===state.selected.size&&selected.every(tree=>state.selected.has(tree)))return false;
 for(const tree of state.selected)tree.card.setMatrixAt(tree.index,tree.matrix);
 const tiny=new THREE.Matrix4().makeScale(.000001,.000001,.000001),byName=new Map<string,FarTree[]>();
 for(const tree of selected){const hidden=tree.matrix.clone().multiply(tiny);tree.card.setMatrixAt(tree.index,hidden);const list=byName.get(tree.name)??[];list.push(tree);byName.set(tree.name,list);}
 for(const tree of [...state.selected,...selected])tree.card.instanceMatrix.needsUpdate=true;
 for(const [name,pools]of state.pools){const list=byName.get(name)??[];for(const pool of pools){pool.count=list.length;pool.visible=!!list.length;list.forEach((tree,i)=>pool.setMatrixAt(i,tree.matrix));pool.instanceMatrix.needsUpdate=true;if(list.length){pool.computeBoundingSphere();pool.computeBoundingBox();}}}
 state.selected=next;world.root.userData.farVegetation.nativePromoted=selected.length;return true;
}
