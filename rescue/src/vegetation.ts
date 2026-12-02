import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { random, riverZ, noise } from './terrain-core';
import type { World } from './world';

let tree:THREE.Group|null=null;
const grassMaterial=new THREE.MeshStandardMaterial({color:0x697c39,roughness:1});
/** Small artist-authored CC0 conifer; license/source bundled in rescue/assets. */
export async function loadTree():Promise<void> {
  const gltf=await new GLTFLoader().loadAsync('/rescue/assets/kenney-tree.glb');
  tree=new THREE.Group();tree.add(gltf.scene);
  const box=new THREE.Box3().setFromObject(tree),c=box.getCenter(new THREE.Vector3());
  gltf.scene.position.sub(new THREE.Vector3(c.x,box.min.y,c.z));
  tree.scale.setScalar(12/box.getSize(new THREE.Vector3()).y);
  tree.traverse(o=>{const m=o as THREE.Mesh;if(!m.isMesh)return;for(const mat of Array.isArray(m.material)?m.material:[m.material]){const s=mat as THREE.MeshStandardMaterial;s.color.set(0x9cb66a);s.roughness=1;s.metalness=0;s.side=THREE.FrontSide;}});
  tree.updateMatrixWorld(true);
}
export function plant(world:World,lowPower=false) {
  if(!tree||world.spec.vegetation===0)return;
  const r=random(world.spec.seed^0x91477),transforms:THREE.Matrix4[]=[];
  const budget=Math.round((lowPower?400:650)*world.spec.vegetation);
  for(let i=0;i<20000&&transforms.length<budget;i++) {
    const x=(r()-0.5)*460,z=(r()-0.5)*340;
    if(world.buildings.some(b=>Math.abs(x-b.pad.x)<b.pad.halfX+8&&Math.abs(z-b.pad.z)<b.pad.halfZ+8))continue;
    if(Math.abs(z-riverZ(x,world.spec.seed))<48&&Math.abs(x)<125)continue;
    if(world.spec.terrain==='coast'&&z<65)continue;
    if(noise(x/55,z/55,world.spec.seed^7341)<0.42)continue;
    const y=world.field.height(x,z);
    if(y<1||y>80||Math.abs(world.field.height(x+1,z)-y)>0.8)continue;
    const s=0.6+r()*0.85;
    transforms.push(new THREE.Matrix4().compose(new THREE.Vector3(x,y-0.08,z),new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),r()*Math.PI*2),new THREE.Vector3(s,s*(0.85+r()*0.3),s)));
  }
  tree.updateMatrixWorld(true);
  tree.traverse(o=>{const m=o as THREE.Mesh;if(!m.isMesh||!transforms.length)return;
    const im=new THREE.InstancedMesh(m.geometry.clone(),m.material,transforms.length);
    transforms.forEach((t,i)=>im.setMatrixAt(i,new THREE.Matrix4().multiplyMatrices(t,m.matrixWorld)));
    im.instanceMatrix.needsUpdate=true;im.name='forest';im.castShadow=true;im.receiveShadow=true;im.computeBoundingSphere();world.root.add(im);
  });
  const blade=new THREE.ConeGeometry(0.035,0.25,3);blade.translate(0,0.12,0);
  const grass=new THREE.InstancedMesh(blade,grassMaterial,Math.round(2200*world.spec.vegetation));
  const dummy=new THREE.Object3D();let n=0;
  for(let i=0;i<14000&&n<grass.count;i++){
    const x=(r()-0.5)*240,z=(r()-0.5)*150,y=world.field.height(x,z);
    if(y<1||world.buildings.some(b=>Math.abs(x-b.pad.x)<b.pad.halfX&&Math.abs(z-b.pad.z)<b.pad.halfZ))continue;
    if(world.paths.some(p=>p.some(v=>Math.hypot(v.x-x,v.z-z)<2.5)))continue;
    dummy.position.set(x,y,z);dummy.rotation.y=r()*6.28;dummy.scale.setScalar(0.6+r()*0.9);dummy.updateMatrix();grass.setMatrixAt(n++,dummy.matrix);
  }
  grass.count=n;grass.instanceMatrix.needsUpdate=true;grass.name='meadow';grass.computeBoundingSphere();world.root.add(grass);
}
