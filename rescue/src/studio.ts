import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { setMaxAnisotropy } from '../../src/photoreal/pbr';
import { DEFAULT_SPEC, interpretScene, validateSpec, type SceneSpec } from './spec';
import { auditWorld, buildWorld, type World } from './world';
import { loadTree, plant,animateVegetation,vegetationAssets } from './vegetation';
import {loadFarVegetation,plantFarVegetation,updateFarVegetation} from './far-vegetation';
import {animateWater,waterReady} from './water';
import { riverZ } from './terrain-core';
import {alpinePanorama} from './background';
import {prepareReference,interpretReference,type ReferenceImage} from './image';
import {transformScene,changedControls} from './transform';

const $=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T;
const status=$('status'),canvas=$<HTMLCanvasElement>('view'),loading=$('loading');
canvas.tabIndex=0;
const query=new URLSearchParams(location.search);let lowPower=!query.has('high');
const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(48,1,0.2,2400);
const renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'low-power',preserveDrawingBuffer:true});
// Installed Three r185 creates WebGL2 only; older @types still return a union.
const gl=renderer.getContext() as WebGL2RenderingContext,gpuExtension=gl.getExtension('WEBGL_debug_renderer_info');
const softwareGPU=/swiftshader|llvmpipe/i.test(String(gpuExtension?gl.getParameter(gpuExtension.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER)));
renderer.setPixelRatio(Math.min(devicePixelRatio,lowPower?1:1.25));
renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=0.95;
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap;renderer.shadowMap.autoUpdate=false;
if(softwareGPU)renderer.shadowMap.type=THREE.BasicShadowMap;
setMaxAnisotropy(Math.min(8,renderer.capabilities.getMaxAnisotropy()));
const controls=new OrbitControls(camera,canvas);controls.enableDamping=false;controls.maxDistance=450;controls.minDistance=3;controls.maxPolarAngle=Math.PI*0.62;
const sun=new THREE.DirectionalLight(0xfff1dc,3.2);sun.castShadow=true;sun.position.set(-120,180,100);
sun.shadow.mapSize.set(lowPower?1024:2048,lowPower?1024:2048);
Object.assign(sun.shadow.camera,{left:-150,right:150,top:150,bottom:-150,near:10,far:600});sun.shadow.bias=-0.0002;sun.shadow.normalBias=0.24;
const fill=new THREE.HemisphereLight(0xd9ecff,0xa89773,0.6);scene.add(sun,sun.target,fill);
const sky=new Sky();sky.scale.setScalar(1500);sky.visible=false;scene.add(sky);
sky.material.uniforms.worldSkyExposure={value:.35};sky.material.fragmentShader='uniform float worldSkyExposure;\n'+sky.material.fragmentShader.replace('gl_FragColor = vec4( texColor, 1.0 );','gl_FragColor = vec4( texColor * worldSkyExposure, 1.0 );');
let world:World|null=null,base:SceneSpec|null=null,worldReady=false,contextLost=false,request:AbortController|null=null;
let environment:THREE.WebGLRenderTarget|null=null,hdr:THREE.Texture|null=null;
let panorama:ReturnType<typeof alpinePanorama>|null=null;
let walk=false,framePending=false,last=performance.now(),animationTime=0,motionEnabled=true;const keys=new Set<string>();
const frameTimes:number[]=[];let bootAssetNotes:string[]=[];
let gpuFence:WebGLSync|null=null,gpuWaits=0;
let reference:{image:ReferenceImage;url:string}|null=null,referenceTask=0,preparingReference=false;
// Rendering is demand-driven. Newly loaded PBR images must schedule a frame too;
// otherwise a first-time architectural style would stay untextured until a drag.
THREE.DefaultLoadingManager.onLoad=()=>{renderer.shadowMap.needsUpdate=true;invalidate();};
THREE.DefaultLoadingManager.onError=()=>{bootAssetNotes.push('A world asset failed to load. Reload or restore a saved world.');updateUI();say('A required world asset could not load.',true);};

function say(message:string,error=false){status.textContent=message;status.classList.toggle('error',error);}
function resize(){const scale=softwareGPU?Math.min(1,800/innerWidth):1;renderer.setSize(Math.round(innerWidth*scale),Math.round(innerHeight*scale),false);camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();invalidate();}
function invalidate(delay=0){if(!framePending&&!contextLost){framePending=true;const due=performance.now()+delay;
  const tick=(now:number)=>{if(now+.5<due){requestAnimationFrame(tick);return;}frame(now);};
  setTimeout(()=>requestAnimationFrame(tick),Math.max(0,delay-1000/60));
}}
function renderWorld(){if(world&&updateFarVegetation(world,camera.position))renderer.shadowMap.needsUpdate=true;renderer.render(scene,camera);}
function gpuReady(){if(!gpuFence)return true;const result=gl.clientWaitSync(gpuFence,0,0);
  if(result===gl.TIMEOUT_EXPIRED){gpuWaits++;return false;}
  gl.deleteSync(gpuFence);gpuFence=null;return true;
}
function clampCamera(){
  if(!world)return;
  camera.position.x=THREE.MathUtils.clamp(camera.position.x,-300,300);camera.position.z=THREE.MathUtils.clamp(camera.position.z,-300,300);
  camera.position.y=Math.max(camera.position.y,world.walkHeight(camera.position.x,camera.position.z)+(walk?1.7:1.2),1.7);
  if(!walk)for(const b of world.buildings)if(camera.position.x>b.bounds.min.x-0.6&&camera.position.x<b.bounds.max.x+0.6&&camera.position.z>b.bounds.min.z-0.6&&camera.position.z<b.bounds.max.z+0.6)camera.position.y=Math.max(camera.position.y,b.bounds.max.y+1.5);
}
function frame(now:number){framePending=false;if(contextLost)return;
  // Nonblocking WebGL2 fence: keep at most one animated frame in flight. Even
  // a 30 Hz timer can outrun this laptop's high-detail forest and queue input lag.
  if(!softwareGPU&&!gpuReady()){invalidate(8);return;}
  const dt=Math.min(0.1,(now-last)/1000);last=now;
  if(walk&&world&&keys.size){
    const forward=camera.getWorldDirection(new THREE.Vector3());forward.y=0;forward.normalize();const right=forward.clone().cross(new THREE.Vector3(0,1,0));
    const v=new THREE.Vector3();if(keys.has('w')||keys.has('arrowup'))v.add(forward);if(keys.has('s')||keys.has('arrowdown'))v.sub(forward);if(keys.has('d'))v.add(right);if(keys.has('a'))v.sub(right);
    v.normalize().multiplyScalar(dt*(keys.has('shift')?12:6));const next=camera.position.clone().add(v);
    const blocked=Math.abs(next.x)>290||Math.abs(next.z)>290||world.buildings.some(b=>next.x>b.bounds.min.x-0.6&&next.x<b.bounds.max.x+0.6&&next.z>b.bounds.min.z-0.6&&next.z<b.bounds.max.z+0.6);
    if(!blocked){const ground=world.walkHeight(next.x,next.z);if(ground>0.35&&Math.abs(ground-world.walkHeight(camera.position.x,camera.position.z))<1){camera.position.copy(next);camera.position.y=ground+1.7;controls.target.add(v);}}
  }
  if(motionEnabled){animationTime=now/1000;animateWater(animationTime);animateVegetation(animationTime);sky.material.uniforms.time!.value=animationTime;}
  clampCamera();const t=performance.now();renderWorld();if(softwareGPU)gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));frameTimes.push(performance.now()-t);if(frameTimes.length>120)frameTimes.shift();
  if(!softwareGPU){gpuFence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);gl.flush();}
  // Pace from the frame start. The RAF deadline prevents both double waits
  // (~20 Hz) and timer/RAF rounding that can overschedule a 30 Hz balanced world.
  if((motionEnabled&&worldReady&&!document.hidden)||(walk&&keys.size))invalidate(softwareGPU?250:Math.max(0,1000/30-(performance.now()-now)));
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden){last=performance.now();invalidate();}});
controls.addEventListener('change',()=>invalidate());
window.addEventListener('resize',resize);

function light(spec:SceneSpec){
  const night=spec.time==='night',warm=spec.time==='sunset'||spec.time==='dawn';
  sun.color.set(night?0xa9c9ff:warm?0xffc189:0xfff1dc);sun.intensity=night?0.65:warm?2.7:3.2;
  sun.position.set(spec.time==='dawn'?130:-120,spec.time==='sunset'?35:spec.time==='dawn'?55:180,100);fill.intensity=night?0.35:0.65;
  scene.environmentIntensity=night?0.22:warm?0.7:0.85;scene.backgroundIntensity=night?0.08:warm?0.75:1;
  sky.material.uniforms.worldSkyExposure!.value=warm?.15:.35;
  sky.visible=spec.biome!=='alpine'&&!night;
  if(panorama)panorama.visible=spec.biome==='alpine';
  if(spec.biome!=='alpine'){sky.material.uniforms.sunPosition!.value.copy(sun.position).normalize();sky.material.uniforms.turbidity!.value=2.5;sky.material.uniforms.rayleigh!.value=2.2;sky.material.uniforms.mieCoefficient!.value=.003;sky.material.uniforms.cloudCoverage!.value=softwareGPU?0:spec.weather==='fog'?.5:.42;sky.material.uniforms.cloudDensity!.value=.3;scene.background=new THREE.Color(night?0x162a43:0xaacbdc);}
  else if(hdr){scene.background=null;scene.backgroundBlurriness=0;}
  else scene.background=new THREE.Color(night?0x182e4c:warm?0xdabda6:0xb4d0df);
  scene.fog=new THREE.FogExp2(night?0x172c43:warm?0xc9b3a0:0xb5c9d6,spec.weather==='fog'?0.006:0.0009);
  renderer.shadowMap.needsUpdate=true;
}
function setView(name:'overview'|'street'|'opening'='opening'){
  if(!world)return;setWalk(false);
  const bounds=new THREE.Box3();world.buildings.forEach(b=>bounds.union(b.bounds));
  const center=world.buildings.length?bounds.getCenter(new THREE.Vector3()):new THREE.Vector3(0,3,0);center.y=6;
  if(name==='overview') {const size=world.buildings.length?bounds.getSize(new THREE.Vector3()).length():100;const dist=Math.max(100,size*0.85);controls.target.copy(center);camera.position.copy(center).add(new THREE.Vector3(dist*0.65,dist*0.6,dist*0.8));}
  else if(name==='street'){const x=world.buildings.length?bounds.max.x+15:65;const z=world.spec.terrain==='coast'?-4:world.spec.water==='river'?riverZ(x,world.spec.seed)+14:0;camera.position.set(x,world.field.height(x,z)+2.1,z);controls.target.set(center.x,7,z-4);}
  else {
    controls.target.copy(center);const direction=new THREE.Vector3(.78,.46,world.spec.terrain==='coast'?-1:1).normalize();camera.position.copy(center).add(direction);camera.lookAt(center);camera.updateMatrixWorld(true);
    const inv=camera.quaternion.clone().invert(),tanV=Math.tan(THREE.MathUtils.degToRad(camera.fov/2)),tanH=tanV*camera.aspect;let distance=75;
    if(world.buildings.length)for(const x of [bounds.min.x,bounds.max.x])for(const y of [bounds.min.y,bounds.max.y])for(const z of [bounds.min.z,bounds.max.z]){const p=new THREE.Vector3(x,y,z).sub(center).applyQuaternion(inv);distance=Math.max(distance,p.z+Math.abs(p.x)/(tanH*.83),p.z+Math.abs(p.y)/(tanV*.75));}
    camera.position.copy(center).addScaledVector(direction,distance+10);
  }
  clampCamera();controls.update();invalidate();
}
function setWalk(enabled:boolean){
  walk=enabled;keys.clear();document.body.classList.toggle('walking',walk);$('walk').classList.toggle('active',walk);$('walk').textContent=walk?'Exit walk · Esc':'Explore on foot';
  controls.enablePan=!walk;controls.enableZoom=!walk;controls.minDistance=walk?0.5:3;controls.maxPolarAngle=walk?Math.PI*0.75:Math.PI*0.62;
  controls.enableRotate=!walk;
  if(walk&&world){
    camera.clearViewOffset();
    const x=35,z=world.spec.terrain==='coast'?-4:world.spec.water==='river'?riverZ(x,world.spec.seed)+14:0;
    camera.position.set(x,world.field.height(x,z)+1.7,z);controls.target.set(x-5,camera.position.y,z);controls.update();
    canvas.focus({preventScroll:true});
  }
  $('explore-help').textContent=walk?'WASD to walk · Drag to look · Shift for faster movement · Esc to exit':'Drag to orbit · Scroll to zoom · Right drag to pan';invalidate();
}
window.addEventListener('keydown',e=>{
  if(e.key==='Escape'){setWalk(false);return;}
  if(!walk||e.target instanceof HTMLInputElement||e.target instanceof HTMLTextAreaElement||e.target instanceof HTMLSelectElement)return;
  if(['w','a','s','d','shift','arrowup','arrowdown'].includes(e.key.toLowerCase())){e.preventDefault();keys.add(e.key.toLowerCase());last=performance.now();invalidate();}
});window.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));window.addEventListener('blur',()=>keys.clear());
let drag:{id:number;x:number;y:number}|null=null;
canvas.addEventListener('pointerdown',e=>{if(walk){drag={id:e.pointerId,x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId);}});
canvas.addEventListener('pointermove',e=>{if(!walk||!drag||e.pointerId!==drag.id)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;drag.x=e.clientX;drag.y=e.clientY;camera.rotation.order='YXZ';camera.rotation.y-=dx*0.003;camera.rotation.x=THREE.MathUtils.clamp(camera.rotation.x-dy*0.003,-1.1,1.1);controls.target.copy(camera.position).add(camera.getWorldDirection(new THREE.Vector3()).multiplyScalar(5));controls.update();invalidate();});
canvas.addEventListener('pointerup',()=>{drag=null;});canvas.addEventListener('pointercancel',()=>{drag=null;});

function updateUI(){
  if(!world)return;const s=world.spec;
  $('world-title').textContent=s.title;$('world-meta').textContent=`${s.biome[0]!.toUpperCase()+s.biome.slice(1)} · ${s.time==='day'?'Daylight':s.time} · Seed ${s.seed}`;
  const actual=world.buildings.filter(b=>b.kind!=='church').length;
  $('world-facts').textContent=`${actual} of ${s.buildings} homes built · ${s.architecture}${s.landmark?' + a village church':''}`;
  const warnings=[...bootAssetNotes,...s.warnings];$('notes').hidden=!warnings.length;$('note-list').replaceChildren(...warnings.map(w=>{const li=document.createElement('li');li.textContent=w;return li;}));
  const gl=renderer.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info'),gpu=String(ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER));
  $('runtime').textContent=`${s.reference?'Image-inspired Gemini':s.source==='gemini'?'Gemini interpreted':'Local generation'} · ${Math.round(renderer.info.render.triangles/1000)}k triangles · ${/swiftshader|llvmpipe/i.test(gpu)?'Software preview · reduced foliage':lowPower?'Balanced':'Higher detail'}`;
  $('future-choice').hidden=!base;$('future').hidden=!!base;
  if(base){const changes=changedControls(base,s).slice(0,5).map(key=>`${key}: ${base![key]} → ${s[key]}`).join('; ');$('future-diff').textContent=`${base.seed===s.seed?'Same seed.':'New seed.'} ${changes||'Same world controls.'} Your original is preserved.`;}
}

/** Atomic replacement: verify a candidate before disposing the currently visible world. */
function generate(spec:SceneSpec,keepBase=false){
  const candidate=buildWorld(validateSpec(spec));let audit;
  try{plant(candidate,lowPower,softwareGPU);plantFarVegetation(candidate,vegetationAssets(),lowPower,softwareGPU);audit=auditWorld(candidate);if(!audit.ok)throw new Error(audit.errors.slice(0,3).join('; '));}catch(e){candidate.dispose();throw e;}
  const old=world;scene.add(candidate.root);world=candidate;light(spec);old?.dispose();if(!keepBase)base=null;
  setView('opening');worldReady=true;renderer.shadowMap.needsUpdate=true;updateUI();
  requestAnimationFrame(()=>updateUI());
  return audit;
}
function transformCurrent(next:SceneSpec){
 if(!world)throw new Error('Create a world first.');
 const original=base??world.spec,position=camera.position.clone(),rotation=camera.quaternion.clone(),target=controls.target.clone(),walking=walk;
 const audit=generate(next,true);base=original;
 const blocked=world!.buildings.some(b=>position.x>b.bounds.min.x-.6&&position.x<b.bounds.max.x+.6&&position.z>b.bounds.min.z-.6&&position.z<b.bounds.max.z+.6),ground=world!.walkHeight(position.x,position.z);
 if(!blocked&&(!walking||ground>.35)){setWalk(walking);camera.position.copy(position);if(walking)camera.position.y=ground+1.7;camera.quaternion.copy(rotation);controls.target.copy(target);clampCamera();controls.update();invalidate();}
 updateUI();return audit;
}
function busy(value:boolean){$('generate').toggleAttribute('disabled',value);$('cancel').hidden=!value;for(const id of ['new-seed','future','return-base','save','gallery','import','export','reference-pick','clear-reference','mode','quality','operation'])$(id).toggleAttribute('disabled',value);}
$('composer').addEventListener('submit',async e=>{
  e.preventDefault();request?.abort();const mine=new AbortController();request=mine;busy(true);say('Interpreting your description…');
  try {
    if(preparingReference)throw new Error('Wait for the reference image to finish preparing.');
    const transforming=$<HTMLSelectElement>('operation').value==='transform';if(transforming&&reference)throw new Error('Remove the reference to transform the current world. Image references create a new world.');
    const useGemini=$<HTMLSelectElement>('mode').value==='gemini';if(reference&&!useGemini)throw new Error('Image-to-World needs Gemini. Remove the reference to generate locally.');
    const prompt=$<HTMLTextAreaElement>('prompt').value;
    const spec=transforming?await transformScene(world!.spec,prompt,useGemini,mine.signal):reference?await interpretReference(prompt,reference.image,mine.signal):await interpretScene(prompt,useGemini,mine.signal);if(mine.signal.aborted)return;
    if(transforming&&!changedControls(world!.spec,spec).length){say('Your world already matches those controls.');return;}
    const unsupportedBiome=spec.warnings.find(w=>w.includes('terrain is not supported'));if(unsupportedBiome)throw new Error(unsupportedBiome);
    say('Shaping the terrain and settling every foundation…');await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));if(transforming)transformCurrent(spec);else generate(spec,base!==null);
    say(`${transforming?'Transformed the current world. Your original is preserved.':spec.reference?'Created a world inspired by your reference.':spec.source==='gemini'?'Gemini interpreted your world.':'Generated locally using the English/Arabic keyword interpreter.'}${spec.warnings.length?' Review the notes below.':''}`);
  }catch(error){if(!mine.signal.aborted)say(error instanceof Error?error.message:'Could not generate this world.',true);}
  finally{if(request===mine){request=null;busy(false);}}
});
$('cancel').onclick=()=>{request?.abort();say('Generation cancelled. Your world is preserved.');};
$('reference-pick').onclick=()=>$<HTMLInputElement>('reference-file').click();
function clearReference(){referenceTask++;preparingReference=false;if(reference)URL.revokeObjectURL(reference.url);reference=null;$('reference-preview').hidden=true;$<HTMLImageElement>('reference-thumbnail').removeAttribute('src');}
$('clear-reference').onclick=()=>{clearReference();say('Reference removed. Your current world is unchanged.');};
$('reference-file').onchange=async()=>{
 const input=$<HTMLInputElement>('reference-file'),file=input.files?.[0];if(!file)return;const task=++referenceTask;preparingReference=true;say('Preparing your reference locally…');
 try{const prepared=await prepareReference(file);if(task!==referenceTask)return;if(reference)URL.revokeObjectURL(reference.url);reference={image:prepared.image,url:URL.createObjectURL(prepared.preview)};$<HTMLImageElement>('reference-thumbnail').src=reference.url;$('reference-name').textContent=file.name;$('reference-preview').hidden=false;$<HTMLSelectElement>('mode').value='gemini';$('mode-hint').textContent='Image-inspired · Gemini';say('Reference ready. Weave to send it to Gemini and create an inspired world.');}
 catch(error){if(task===referenceTask)say(error instanceof Error?error.message:'Could not prepare the reference.',true);}finally{if(task===referenceTask)preparingReference=false;input.value='';}
};
$<HTMLSelectElement>('quality').value=lowPower?'balanced':'high';
$('quality').onchange=()=>{lowPower=$<HTMLSelectElement>('quality').value==='balanced';renderer.setPixelRatio(Math.min(devicePixelRatio,lowPower?1:1.25));sun.shadow.map?.dispose();sun.shadow.map=null;sun.shadow.mapSize.set(lowPower?1024:2048,lowPower?1024:2048);if(world)generate(world.spec,base!==null);resize();};
$('motion').onclick=()=>{motionEnabled=!motionEnabled;$('motion').textContent=motionEnabled?'Pause motion':'Resume motion';if(motionEnabled)invalidate();};
document.querySelectorAll<HTMLButtonElement>('[data-prompt]').forEach(b=>b.onclick=()=>{$<HTMLTextAreaElement>('prompt').value=b.dataset.prompt!;$<HTMLTextAreaElement>('prompt').focus();});
$('mode').onchange=()=>{$('mode-hint').textContent=$<HTMLSelectElement>('mode').value==='gemini'?'Uses the server’s Gemini connection':'Deterministic, on your device';};
$('operation').onchange=()=>{const transforming=$<HTMLSelectElement>('operation').value==='transform';$<HTMLTextAreaElement>('prompt').placeholder=transforming?'At sunset, add more trees, or replace homes with four modern houses…':'Describe a complete world…';$('generate').textContent=transforming?'Weave change ✦':'Weave world ✦';say(transforming?'Describe a change. Other world controls and your original are preserved.':'Describe a complete new world.');};
$('overview').onclick=()=>setView('overview');$('street').onclick=()=>setView('street');$('walk').onclick=()=>setWalk(!walk);
$('new-seed').onclick=()=>{if(!world)return;try{const seed=crypto.getRandomValues(new Uint32Array(1))[0]!;generate({...world.spec,seed},base!==null);say('A new seed rebuilt the complete world.');}catch(e){say(String(e),true);}};
$('future').onclick=()=>{
  if(!world)return;const original=world.spec;
  const next={...original,title:`${original.title} · A gentler future`,buildings:Math.max(0,Math.floor(original.buildings*0.6)),vegetation:Math.min(1,original.vegetation+0.3),warnings:[...original.warnings,'Parallel Futures is a deterministic design alternative, not a prediction of real-world outcomes.']};
  try{generate(next,true);base=original;$('future-diff').textContent=`Same seed. ${original.buildings} → ${next.buildings} homes; ${Math.round(original.vegetation*100)}% → ${Math.round(next.vegetation*100)}% forest density. Return at any time.`;updateUI();say('Exploring an alternate design. The original world is preserved.');}catch(e){say(String(e),true);}
};
$('return-base').onclick=()=>{if(base){try{generate(base);say('Returned to your original world.');}catch(e){say(String(e),true);}}};

interface Saved {id:string;date:string;spec:SceneSpec;original:SceneSpec|null;}
const STORAGE='worldweaver.rescue.library.v1';
function readLibrary():Saved[]{
  const text=localStorage.getItem(STORAGE);if(!text)return [];if(text.length>1_000_000)throw new Error('Saved collection is too large. Export current work before clearing browser storage.');
  const value=JSON.parse(text);if(!Array.isArray(value)||value.length>30)throw new Error('The saved world collection is invalid.');
  return value.map(v=>{if(!v||typeof v.id!=='string'||typeof v.date!=='string')throw new Error('Invalid saved world.');return {id:v.id,date:v.date,spec:validateSpec(v.spec),original:v.original?validateSpec(v.original):null};});
}
function savedCount(){try{$('saved-count').textContent=String(readLibrary().length);}catch{ $('saved-count').textContent='!';}}
$('save').onclick=()=>{if(!world)return;try{const list=readLibrary();if(list.length>=30)throw new Error('Your collection holds 30 worlds. Export or remove a saved world first.');list.unshift({id:crypto.randomUUID(),date:new Date().toISOString(),spec:world.spec,original:base});const serialized=JSON.stringify(list);if(serialized.length>1_000_000)throw new Error('Your saved collection is full. Export or remove a world before saving another.');localStorage.setItem(STORAGE,serialized);savedCount();say('World saved in this browser. Export a world file for a portable copy.');}catch(e){say(e instanceof Error?e.message:'Browser storage is unavailable.',true);}};
$('gallery').onclick=()=>{
  try{const list=readLibrary(),out=$('world-list');out.replaceChildren();if(!list.length){const p=document.createElement('p');p.textContent='Your collection starts with the first world you save.';out.append(p);}
    for(const item of list){const row=document.createElement('div');row.className='saved-world';const label=document.createElement('div'),title=document.createElement('strong'),meta=document.createElement('p');title.textContent=item.spec.title;meta.textContent=`${item.spec.biome} · ${item.spec.buildings} homes · Seed ${item.spec.seed}${item.original?' · Alternate future':''}`;label.append(title,meta);
      const open=document.createElement('button');open.textContent='Open';open.onclick=()=>{try{generate(item.spec);base=item.original;updateUI();$<HTMLDialogElement>('library').close();say('Saved world restored.');}catch(e){say(String(e),true);}};
      const del=document.createElement('button');del.textContent='Remove';del.className='delete';del.onclick=()=>{try{localStorage.setItem(STORAGE,JSON.stringify(readLibrary().filter(s=>s.id!==item.id)));savedCount();row.remove();}catch(e){say(String(e),true);}};
      row.append(label,open,del);out.append(row);
    }$<HTMLDialogElement>('library').showModal();
  }catch(e){say(String(e),true);}
};
$('close-library').onclick=()=>$<HTMLDialogElement>('library').close();$('close-export').onclick=()=>$<HTMLDialogElement>('export-dialog').close();
function download(data:BlobPart,name:string,type:string){const url=URL.createObjectURL(new Blob([data],{type})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function documentData(){if(!world)throw new Error('No world is loaded.');return {format:'worldweaver.world',version:1,spec:world.spec,original:base};}
function restoreDocument(input:unknown){if(!input||typeof input!=='object')throw new Error('Invalid world file.');const d=input as Record<string,unknown>;if(d.format!=='worldweaver.world'||d.version!==1)throw new Error('This is not a supported WORLDWEAVER world file.');const spec=validateSpec(d.spec),original=d.original?validateSpec(d.original):null;generate(spec);base=original;updateUI();}
$('import').onclick=()=>$<HTMLInputElement>('file').click();
$('file').onchange=async()=>{const input=$<HTMLInputElement>('file'),file=input.files?.[0];if(!file)return;try{if(file.size>100_000)throw new Error('World files must be smaller than 100 KB.');restoreDocument(JSON.parse(await file.text()));say('World file restored.');}catch(e){say(e instanceof Error?e.message:'Invalid world file.',true);}finally{input.value='';}};
$('export').onclick=()=>{if(world)$<HTMLDialogElement>('export-dialog').showModal();};
$('export-json').onclick=()=>{if(world){download(JSON.stringify(documentData(),null,2),`worldweaver-${world.spec.seed}.json`,'application/json');$('export-status').textContent='World file downloaded.';}};
async function exportGLB():Promise<ArrayBuffer>{
  if(!world)throw new Error('No world is loaded.');
  const exportedWorld=world;
  // Export ordinary geometry/materials; no runtime displacement or terrain engine required.
  const exporter=new GLTFExporter();await texturesReady(exportedWorld.root);const bytes=await exporter.parseAsync(exportedWorld.root,{binary:true,maxTextureSize:512,onlyVisible:true});
  if(!(bytes instanceof ArrayBuffer))throw new Error('Unexpected GLB export result.');return bytes;
}
$('export-glb').onclick=async()=>{if(!world)return;const seed=world.spec.seed,b=$('export-glb');b.setAttribute('disabled','');$('export-status').textContent='Packing geometry and textures…';try{const bytes=await exportGLB();download(bytes,`worldweaver-${seed}.glb`,'model/gltf-binary');$('export-status').textContent='3D scene downloaded. Import it in Blender or another GLB viewer.';}catch(e){$('export-status').textContent=String(e);}finally{b.removeAttribute('disabled');}};
async function texturesReady(root:THREE.Object3D=scene){
  await waterReady();
  const started=performance.now();while(performance.now()-started<20000){let pending=0;root.traverse(o=>{const m=o as THREE.Mesh;if(!m.isMesh)return;for(const mat of Array.isArray(m.material)?m.material:[m.material])for(const k of ['map','normalMap','roughnessMap'] as const){const t=(mat as THREE.MeshStandardMaterial)[k];if(t&&!t.image)pending++;}});if(!pending)return;await new Promise(r=>setTimeout(r,50));}throw new Error('Some textures did not finish loading. Try again after the network recovers.');
}
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();contextLost=true;gpuFence=null;worldReady=false;say('The graphics context was lost. Reload to restore your saved world.',true);});
canvas.addEventListener('webglcontextrestored',()=>{contextLost=false;say('Graphics context restored. Reload to rebuild image lighting safely.',true);});

async function start(){
  try{
    resize();$('load-note').textContent='Loading the approved Alpine sky and architecture…';
    // Asset failures are visible; directional and hemisphere lighting remain usable.
    try{hdr=await new HDRLoader().loadAsync('/assets/photoreal/hdri/alps_field_2k.hdr');hdr.mapping=THREE.EquirectangularReflectionMapping;const pmrem=new THREE.PMREMGenerator(renderer);environment=pmrem.fromEquirectangular(hdr);scene.environment=environment.texture;pmrem.dispose();panorama=alpinePanorama(hdr);scene.add(panorama);}catch{bootAssetNotes.push('The Alpine HDR sky could not load. Using standard daylight.');}
    try{await loadTree();}catch{bootAssetNotes.push('The forest model could not load. Architecture remains available.');}
    try{await loadFarVegetation();}catch{bootAssetNotes.push('The distant forest could not load. Native vegetation remains available.');}
    generate({...DEFAULT_SPEC,seed:query.has('seed')?Number(query.get('seed')):DEFAULT_SPEC.seed});
    await texturesReady();renderer.shadowMap.needsUpdate=true;clampCamera();renderWorld();loading.hidden=true;$<HTMLTextAreaElement>('prompt').value=DEFAULT_SPEC.prompt;savedCount();updateUI();
  }catch(e){$('load-note').textContent=e instanceof Error?e.message:String(e);say(String(e),true);}
}
const ready=start();
// Explicit adapter for browser verification and the approved studio integration.
const api={ready,get loaded(){return worldReady;},get world(){return world;},get spec(){return world?.spec;},get renderer(){return renderer;},get camera(){return camera;},get controls(){return controls;},get scene(){return scene;},generate,transform:async(instruction:string,useGemini=false,signal?:AbortSignal)=>{if(!world)throw new Error('Create a world first.');const current=world,next=await transformScene(current.spec,instruction,useGemini,signal);if(signal?.aborted||world!==current)throw new Error('The world changed before this transformation finished.');return changedControls(current.spec,next).length?transformCurrent(next):auditWorld(current);},validateSpec,audit:()=>world?auditWorld(world):null,setView,setWalk,
  snapshot:async()=>{await texturesReady();renderWorld();return canvas.toDataURL('image/png');},
  exportGLB,serialize:documentData,restore:restoreDocument,assetsReady:texturesReady,
  motion:()=>({time:animationTime,water:!!world?.root.getObjectByName('river')||!!world?.root.getObjectByName('sea'),vegetation:world?.root.userData.vegetation}),
  setMotion:(value:boolean)=>{motionEnabled=value;if(value)invalidate();},
  frameAt:async(time:number)=>{await texturesReady();animateWater(time);animateVegetation(time);sky.material.uniforms.time!.value=time;renderWorld();return canvas.toDataURL('image/png');},
  inspectGLB:async()=>{
    const data=await exportGLB(),restored=await new GLTFLoader().parseAsync(data,'');
    restored.scene.updateMatrixWorld(true);
    const bounds=new THREE.Box3().setFromObject(restored.scene);
    const ownedGeometry=new Set<THREE.BufferGeometry>(),ownedMaterials=new Set<THREE.Material>(),ownedTextures=new Set<THREE.Texture>();
    let meshes=0,invalid=0,metadata:unknown=null;
    restored.scene.traverse(o=>{
      if(o.userData.spec)metadata=o.userData.spec;
      const m=o as THREE.Mesh;if(!m.isMesh)return;meshes++;ownedGeometry.add(m.geometry);
      for(const mat of Array.isArray(m.material)?m.material:[m.material]){ownedMaterials.add(mat);for(const v of Object.values(mat))if(v?.isTexture)ownedTextures.add(v);}
      const a=m.geometry.getAttribute('position');for(let i=0;i<a.count;i++)if(!Number.isFinite(a.getX(i)+a.getY(i)+a.getZ(i)))invalid++;
    });
    const original=world!.root;original.visible=false;scene.add(restored.scene);
    let snapshot='';
    try{renderer.shadowMap.needsUpdate=true;renderWorld();snapshot=canvas.toDataURL('image/png');}
    finally{restored.scene.removeFromParent();original.visible=true;restored.scene.traverse(o=>{if((o as THREE.InstancedMesh).isInstancedMesh)(o as THREE.InstancedMesh).dispose();});ownedGeometry.forEach(g=>g.dispose());ownedMaterials.forEach(m=>m.dispose());ownedTextures.forEach(t=>t.dispose());renderer.shadowMap.needsUpdate=true;invalidate();}
    return {bytes:data.byteLength,meshes,invalid,bounds:[bounds.min.toArray(),bounds.max.toArray()],metadata,snapshot};
  },
  frameStats:()=>({renderMs:frameTimes.slice(),calls:renderer.info.render.calls,triangles:renderer.info.render.triangles,textures:renderer.info.memory.textures,geometries:renderer.info.memory.geometries,softwareGPU,gpuBackpressureWaits:gpuWaits,resolution:[canvas.width,canvas.height],quality:lowPower?'balanced':'high'}),
};
(window as unknown as {__rescue:typeof api}).__rescue=api;
window.addEventListener('pagehide',()=>{request?.abort();if(gpuFence)gl.deleteSync(gpuFence);if(reference)URL.revokeObjectURL(reference.url);controls.dispose();world?.dispose();environment?.dispose();panorama?.geometry.dispose();panorama?.material.dispose();hdr?.dispose();renderer.dispose();},{once:true});
