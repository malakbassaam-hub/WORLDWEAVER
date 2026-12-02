import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { random, riverZ } from './terrain-core';
import type { World } from './world';

let tree: THREE.Group | null=null;
export async function loadTree():Promise<void> {
  const loader=new GLTFLoader();loader.setMeshoptDecoder(MeshoptDecoder);
  const gltf=await loader.loadAsync('/assets/photoreal/models/fir_tree_01/fir_tree_01.scene.glb');
  const root=gltf.scene,children=root.children.length===1&&root.children[0]!.children.length>1?root.children[0]!.children:root.children;
  // The scene-optimized asset preserves the full crown of variant A (16k
  // triangles). Its other variants were simplified to trunks, so select A.
  const count=(o:THREE.Object3D)=>{let n=0;o.traverse(c=>{const m=c as THREE.Mesh;if(m.isMesh)n+=(m.geometry.index?.count??m.geometry.getAttribute('position').count)/3;});return n;};
  const sorted=[...children].sort((a,b)=>count(a)-count(b));
  const chosen=sorted[sorted.length-1]!;
  tree=new THREE.Group();tree.add(chosen.clone());
  const box=new THREE.Box3().setFromObject(tree),center=box.getCenter(new THREE.Vector3());
  tree.children[0]!.position.sub(new THREE.Vector3(center.x,box.min.y,center.z));tree.updateMatrixWorld(true);
  tree.traverse(o=>{const m=o as THREE.Mesh;if(!m.isMesh)return;for(const mat of Array.isArray(m.material)?m.material:[m.material]){const s=mat as THREE.MeshStandardMaterial;if(s.transparent||s.alphaTest>0){s.transparent=false;s.alphaTest=0.04;s.alphaToCoverage=true;s.side=THREE.DoubleSide;s.depthWrite=true;}}});
}
export function plant(world:World,lowPower=false) {
  if(!tree||world.spec.vegetation===0)return;
  const r=random(world.spec.seed^0x91477),transforms:THREE.Matrix4[]=[];
  const budget=Math.round((lowPower?38:64)*world.spec.vegetation);
  for(let i=0;i<6000&&transforms.length<budget;i++) {
    const x=(r()-0.5)*440,z=(r()-0.5)*330;
    if(world.buildings.some(b=>Math.abs(x-b.pad.x)<b.pad.halfX+7&&Math.abs(z-b.pad.z)<b.pad.halfZ+7))continue;
    if(Math.abs(z-riverZ(x,world.spec.seed))<48&&Math.abs(x)<115)continue;
    if(world.spec.terrain==='coast'&&z<58)continue;
    const y=world.field.height(x,z);
    if(y<1||y>80||Math.abs(world.field.height(x+1,z)-y)>0.8)continue;
    const scale=0.65+r()*0.6;
    transforms.push(new THREE.Matrix4().compose(new THREE.Vector3(x,y-0.08,z),new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),r()*Math.PI*2),new THREE.Vector3(scale,scale,scale)));
  }
  tree.updateMatrixWorld(true);
  tree.traverse(o=>{const m=o as THREE.Mesh;if(!m.isMesh||!transforms.length)return;
    // Clone geometry so disposing a generated world never invalidates the source.
    const im=new THREE.InstancedMesh(m.geometry.clone(),m.material,transforms.length);
    transforms.forEach((t,i)=>im.setMatrixAt(i,new THREE.Matrix4().multiplyMatrices(t,m.matrixWorld)));
    im.name='forest';im.castShadow=false;im.receiveShadow=true;im.computeBoundingSphere();world.root.add(im);
  });
  // Controlled comparison: one ordinary scene graph copy next to the settlement.
  if(new URLSearchParams(location.search).has('tree-probe')){
    const specimen=tree.clone();specimen.position.set(-55,world.field.height(-55,-15),-15);
    specimen.traverse(o=>{const m=o as THREE.Mesh;if(m.isMesh)m.geometry=m.geometry.clone();});world.root.add(specimen);
  }
  // Low-cost individual meadow blades, in one call. No shader displacement.
  const blade=new THREE.ConeGeometry(0.08,0.55,3);blade.translate(0,0.27,0);
  const grass=new THREE.InstancedMesh(blade,new THREE.MeshStandardMaterial({color:0x697c39,roughness:1}),Math.round(1600*world.spec.vegetation));
  const dummy=new THREE.Object3D();let n=0;
  for(let i=0;i<10000&&n<grass.count;i++){
    const x=(r()-0.5)*240,z=(r()-0.5)*150,y=world.field.height(x,z);
    if(y<1||world.buildings.some(b=>Math.abs(x-b.pad.x)<b.pad.halfX&&Math.abs(z-b.pad.z)<b.pad.halfZ))continue;
    if(world.paths.some(p=>p.some(v=>Math.hypot(v.x-x,v.z-z)<2.5)))continue;
    dummy.position.set(x,y,z);dummy.rotation.y=r()*6.28;dummy.scale.setScalar(0.6+r()*0.9);dummy.updateMatrix();grass.setMatrixAt(n++,dummy.matrix);
  }
  grass.count=n;grass.name='meadow';grass.computeBoundingSphere();world.root.add(grass);
}
