// Diagnostic only: deliberately uses the rejected preview's external resolution.
// Launch through rescue/vite.config.js, never imported by the portable studio.
import * as THREE from 'three';
import { createTerrain } from 'procedural-terrains';
import { TerrainRenderPipeline } from 'procedural-terrains/render';
import { buildChalet, buildChurch } from '/C:/Users/user/WORLDWEAVER/WORLDWEAVER-URGENT-UX/src/photoreal/buildings.ts';
const q=new URLSearchParams(location.search),kind=q.get('case')||'terrain';
const renderer=new THREE.WebGLRenderer({canvas:document.querySelector('#c'),antialias:true,preserveDrawingBuffer:true});renderer.setSize(960,600);renderer.setPixelRatio(1);
const scene=new THREE.Scene();scene.background=new THREE.Color(0xb5c9d6);
const camera=new THREE.PerspectiveCamera(48,1.6,0.3,4000),sun=new THREE.DirectionalLight(0xfff1dc,3.2);sun.position.set(-100,180,100);scene.add(sun,new THREE.HemisphereLight(0xd9ecff,0xa89773,1.5));
let terrain=null,pipeline=null;
const ready=(async()=>{
  if(kind!=='flat') {terrain=await createTerrain({renderer,configuration:{source:{seed:1337},...(q.has('bounded')?{heightScale:60,layout:{chunkCount:4,chunkSize:128}}:{})}});scene.add(terrain.object);}
  const samples=[];
  if(kind!=='terrain')for(const [i,x,z]of [[0,-14,-2],[1,16,4],[2,-30,-14]]){
    const g=i===2?buildChurch():buildChalet({width:9,depth:7,floors:2,roof:'roofRed',shutter:'shutterGreen',balconies:true,seed:11}, {planter:null,flower:null});
    const y=terrain?.sampleHeight(x,z)??0;g.position.set(x,y,z);scene.add(g);g.updateMatrixWorld(true);const box=new THREE.Box3().setFromObject(g);
    samples.push({kind:g.userData.kind,x,z,y,footprint:[box.min.toArray(),box.max.toArray()],heights:terrain?[terrain.sampleHeight(box.min.x,box.min.z),terrain.sampleHeight(box.max.x,box.min.z),terrain.sampleHeight(box.min.x,box.max.z),terrain.sampleHeight(box.max.x,box.max.z)]:[0,0,0,0]});
  }
  if(!terrain){const ground=new THREE.Mesh(new THREE.PlaneGeometry(600,600),new THREE.MeshStandardMaterial({color:0x758861}));ground.rotation.x=-Math.PI/2;scene.add(ground);}
  const center=terrain?.sampleHeight(0,0)??0;
  camera.position.set(kind==='terrain'?250:75,center+(kind==='terrain'?170:48),kind==='terrain'?250:80);camera.lookAt(-8,center+10,-5);camera.updateMatrixWorld(true);
  if(terrain){await terrain.prepare(camera);terrain.update(0,{camera});}
  if(kind==='pipeline'){pipeline=new TerrainRenderPipeline({renderer,terrains:[terrain]});pipeline.render(scene,camera);}else renderer.render(scene,camera);
  const diagnostics={kind,configuration:terrain?.configuration,samples,terrain:terrain?.getDiagnostics(),calls:renderer.info.render.calls,triangles:renderer.info.render.triangles};
  document.querySelector('#status').textContent=`${kind} · ${diagnostics.calls} calls · ${diagnostics.triangles} triangles`;
  return diagnostics;
})();
window.__isolation={ready,renderer,scene,camera,snapshot(){if(pipeline)pipeline.render(scene,camera);else renderer.render(scene,camera);return renderer.domElement.toDataURL('image/png');}};
