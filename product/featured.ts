import{SceneRenderer}from './approved-featured/SceneRenderer';
import{buildCrystalKingdom}from '../src/worlds/crystalKingdom';
import{engineScene}from '../src/engine/session';
import{adaptiveLiving}from '../src/engine/worlds/adaptiveLiving';
import * as THREE from 'three';
const assets={ready:true,errors:[]as string[]};THREE.DefaultLoadingManager.onStart=()=>assets.ready=false;THREE.DefaultLoadingManager.onLoad=()=>assets.ready=true;THREE.DefaultLoadingManager.onError=url=>assets.errors.push(url);
const kind=new URLSearchParams(location.search).get('world')??'castle';
let world=buildCrystalKingdom();
let interiorStart:typeof adaptiveLiving.walk|null=null;
if(kind==='adaptive'){
 // Interior walking uses a zero-height floor. The shared scene adapter places
 // rooms at blueprint baseHeight + studioSeaLevel; align that coordinate origin
 // without changing the authored floor plan, furniture, geometry or materials.
 const draft=engineScene(adaptiveLiving,0);if(!draft.ok)throw new Error(draft.reason);
 const result=engineScene(adaptiveLiving,-draft.scene.blueprint.terrain.baseHeight);if(!result.ok)throw new Error(result.reason);world=result.scene.world;interiorStart=result.result.layout.walk;
 const room=result.result.layout.items.find(item=>item.assetId==='slab'&&item.dims);
 if(room?.dims)interiorStart={x:room.x,z:room.z+room.dims[1]*.3,lookX:room.x+room.dims[0]*.2,lookZ:room.z-room.dims[1]*.2};
}
const renderer=new SceneRenderer(document.getElementById('featured')!,{onSelect:()=>{}},world.seed);renderer.sync(world);
if(kind==='adaptive'){renderer.setPresentationProfile('interior');renderer.setInteriorWalkStart(interiorStart);renderer.enterWalk();}else renderer.setPresentationProfile('original');
const initial=renderer.getCameraState();document.getElementById('title')!.textContent=kind==='castle'?'Crystal Kingdom at Dusk':'HUMANOVA · Adaptive Living';
document.getElementById('provenance')!.textContent=kind==='castle'?'Original featured castle · Orbit and zoom to explore. Developer-authored, not image-generated.':'Original Adaptive Living design study · WASD to walk, drag to look. Accessibility features are design intentions, not certified compliance.';
document.getElementById('walk')!.textContent=renderer.isWalking()?'Exit walking':'Explore';
document.getElementById('reset')!.onclick=()=>{if(kind==='adaptive'){renderer.exitWalk();renderer.enterWalk();document.getElementById('walk')!.textContent='Exit walking';}else renderer.setCameraState(initial);};
document.getElementById('walk')!.onclick=()=>{if(renderer.isWalking())renderer.exitWalk();else renderer.enterWalk();document.getElementById('walk')!.textContent=renderer.isWalking()?'Exit walking':'Explore';};
if(!renderer.canWalk()){(document.getElementById('walk')as HTMLButtonElement).disabled=true;document.getElementById('walk')!.title='Orbit this original floating showcase. Ground walking is available in generated worlds.';}
document.getElementById('glb')!.onclick=async()=>{const result=await renderer.exportGlb();if(!result.ok){document.getElementById('provenance')!.textContent=result.message;return;}const url=URL.createObjectURL(new Blob([result.data],{type:'model/gltf-binary'})),a=document.createElement('a');a.href=url;a.download=`worldweaver-featured-${kind}.glb`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
(window as unknown as{__featured:unknown}).__featured={world,renderer,assets,provenance:'developer-authored original',ready:true};
window.addEventListener('pagehide',()=>renderer.dispose(),{once:true});
