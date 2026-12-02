import * as THREE from 'three';
import {Water} from 'three/addons/objects/Water2.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {waterMaterial,animateWater,waterReady} from './water';
import {buildWorld} from './world';
import {DEFAULT_SPEC} from './spec';
import {loadTree,plant} from './vegetation';
const renderer=new THREE.WebGLRenderer({canvas:document.querySelector('#view')!,antialias:true,preserveDrawingBuffer:true});renderer.setSize(800,500);renderer.toneMapping=THREE.ACESFilmicToneMapping;
renderer.info.autoReset=false;
const scene=new THREE.Scene();scene.background=new THREE.Color(0xbacfd7);const pm=new THREE.PMREMGenerator(renderer);scene.environment=pm.fromScene(new RoomEnvironment()).texture;pm.dispose();
const camera=new THREE.PerspectiveCamera(48,1.6,.1,500);camera.position.set(20,18,30);camera.lookAt(0,0,0);const light=new THREE.DirectionalLight(0xffe1bb,3);light.position.set(10,30,20);scene.add(light,new THREE.HemisphereLight(0xc5ddf1,0x686f55,.8));
const land=new THREE.Mesh(new THREE.PlaneGeometry(100,100),new THREE.MeshStandardMaterial({color:0xb9a781}));land.rotation.x=-Math.PI/2;land.position.y=-2;scene.add(land);
for(let i=0;i<16;i++){const o=new THREE.Mesh(new THREE.BoxGeometry(3,3+i%3,3),new THREE.MeshStandardMaterial({color:i%2?0x537552:0xddd2b9}));o.position.set((i%4-1.5)*9,0,(Math.floor(i/4)-1.5)*9);scene.add(o);}
const g=new THREE.PlaneGeometry(90,90,90,90);g.rotateX(-Math.PI/2);g.setAttribute('waterDepth',new THREE.Float32BufferAttribute(Array(g.getAttribute('position').count).fill(2),1));
const ready=(async()=>{const loader=new THREE.TextureLoader(),normals=await Promise.all([1,2].map(i=>loader.loadAsync(`/assets/photoreal/water/Water_${i}_M_Normal.jpg`)));
 await loadTree();const world=buildWorld(DEFAULT_SPEC);plant(world,true,true);const originalRiver=world.root.getObjectByName('river')as THREE.Mesh;originalRiver.removeFromParent();scene.clear();scene.add(light,new THREE.HemisphereLight(0xc5ddf1,0x686f55,.8),world.root);
 camera.position.set(100,65,100);camera.lookAt(0,0,0);
 const candidates={lightweight:new THREE.Mesh(originalRiver.geometry,waterMaterial(false)),officialWater2:new Water(originalRiver.geometry,{textureWidth:256,textureHeight:256,color:0x64aaa2,scale:8,flowDirection:new THREE.Vector2(1,0),normalMap0:normals[0],normalMap1:normals[1]})};
 await waterReady();
 for(let attempt=0;attempt<200;attempt++){let pending=false;world.root.traverse(o=>{const m=o as THREE.Mesh;if(!m.isMesh)return;for(const mat of Array.isArray(m.material)?m.material:[m.material])for(const value of Object.values(mat))if(value?.isTexture&&!value.image)pending=true;});if(!pending)break;await new Promise(resolve=>setTimeout(resolve,50));if(attempt===199)throw new Error('Comparison textures did not load.');}
 const results=[];for(const [name,water]of Object.entries(candidates)){scene.add(water);renderer.render(scene,camera);renderer.getContext().finish();const times=[];let calls=0,triangles=0;
  for(let i=0;i<8;i++){animateWater(i*.5);renderer.info.reset();const start=performance.now();renderer.render(scene,camera);const gl=renderer.getContext();gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));times.push(performance.now()-start);calls=renderer.info.render.calls;triangles=renderer.info.render.triangles;}
  results.push({name,times,calls,triangles,snapshot:renderer.domElement.toDataURL()});water.removeFromParent();
 }return results;})();
(window as unknown as {__waterReview:unknown}).__waterReview={ready};
