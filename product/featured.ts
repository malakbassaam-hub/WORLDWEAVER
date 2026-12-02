import{SceneRenderer}from '../src/render/SceneRenderer';
import{buildCrystalKingdom}from '../src/worlds/crystalKingdom';
import{engineScene}from '../src/engine/session';
import{adaptiveLiving}from '../src/engine/worlds/adaptiveLiving';
import{SEA_LEVEL}from '../src/render/environment';
const kind=new URLSearchParams(location.search).get('world')??'castle';
let world=buildCrystalKingdom();
if(kind==='adaptive'){const result=engineScene(adaptiveLiving,SEA_LEVEL);if(!result.ok)throw new Error(result.reason);world=result.scene.world;}
const renderer=new SceneRenderer(document.getElementById('featured')!,{onSelect:()=>{}},world.seed);renderer.sync(world);
if(kind==='adaptive'){renderer.setInteriorMode(true);renderer.setInteriorWalkStart(adaptiveLiving.walk??null);}
const initial=renderer.getCameraState();document.getElementById('title')!.textContent=kind==='castle'?'Crystal Kingdom at Dusk':'HUMANOVA · Adaptive Living';
document.getElementById('provenance')!.textContent=kind==='castle'?'Original developer-authored featured castle, seed '+world.seed+'. Existing geometry, materials, environment and bloom renderer retained. This is not claimed as an Image-to-World result.':'Existing developer-authored accessible-home exhibit. Original engine specification retained.';
document.getElementById('reset')!.onclick=()=>renderer.setCameraState(initial);
document.getElementById('walk')!.onclick=()=>{if(renderer.isWalking())renderer.exitWalk();else renderer.enterWalk();document.getElementById('walk')!.textContent=renderer.isWalking()?'Exit walking':'Explore';};
if(!renderer.canWalk()){(document.getElementById('walk')as HTMLButtonElement).disabled=true;document.getElementById('walk')!.title='Orbit this original floating showcase. Ground walking is available in generated worlds.';}
document.getElementById('glb')!.onclick=async()=>{const result=await renderer.exportGlb();if(!result.ok){document.getElementById('provenance')!.textContent=result.message;return;}const url=URL.createObjectURL(new Blob([result.data],{type:'model/gltf-binary'})),a=document.createElement('a');a.href=url;a.download=`worldweaver-featured-${kind}.glb`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
(window as unknown as{__featured:unknown}).__featured={world,renderer,provenance:'developer-authored original',ready:true};
window.addEventListener('pagehide',()=>renderer.dispose(),{once:true});
