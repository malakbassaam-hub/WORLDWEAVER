import * as THREE from 'three';
import type {HeightField} from './terrain-core';

// Two phase normal flow adapted from the official Three.js Water2 technique and
// the approved Alpine material. Standard PBR/IBL replaces two scene render passes.
const clock={value:0};let maps:THREE.Texture[]|null=null;
export function waterMaterial(ocean:boolean):THREE.MeshStandardMaterial{
 if(!maps){const loader=new THREE.TextureLoader();maps=[1,2].map(i=>{const t=loader.load(`/assets/photoreal/water/Water_${i}_M_Normal.jpg`);t.wrapS=t.wrapT=THREE.RepeatWrapping;return t;});}
 const m=new THREE.MeshStandardMaterial({name:ocean?'ocean-flow':'river-flow',color:ocean?0x4dafa8:0x609d92,roughness:ocean?.22:.3,metalness:.12,transparent:true,opacity:.9,normalMap:maps[0],normalScale:new THREE.Vector2(.65,.65),envMapIntensity:.8});
 m.userData.rescueOwned=true;
 m.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,{wwWaterTime:clock,wwWaterNormal2:{value:maps![1]},wwOcean:{value:ocean?1:0}});
  shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nuniform float wwWaterTime;uniform float wwOcean;attribute float waterDepth;varying vec3 wwWaterPos;varying float wwDepth;')
   .replace('#include <begin_vertex>',`#include <begin_vertex>\nwwWaterPos=position;wwDepth=waterDepth;\ntransformed.y+=sin(position.x*.15+position.z*.11+wwWaterTime*.9)*mix(.025,.12,wwOcean)+sin(position.x*.27-position.z*.21+wwWaterTime*1.3)*mix(.012,.055,wwOcean);`);
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nuniform float wwWaterTime;uniform float wwOcean;uniform sampler2D wwWaterNormal2;varying vec3 wwWaterPos;varying float wwDepth;')
   .replace('#include <normal_fragment_maps>',`vec2 flowUV=wwWaterPos.xz*mix(.16,.055,wwOcean);\nvec2 movement=vec2(wwWaterTime*mix(.055,.018,wwOcean),wwWaterTime*.009);\nvec3 n1=texture2D(normalMap,flowUV+movement).xyz*2.-1.;\nvec3 n2=texture2D(wwWaterNormal2,flowUV*.83-movement*.73+vec2(.31,.17)).xyz*2.-1.;\nvec3 mapN=normalize(vec3((n1.xy+n2.xy)*.45,1.));normal=normalize(tbn*mapN);`)
   .replace('#include <color_fragment>',`#include <color_fragment>\nfloat depthMix=smoothstep(.05,4.,wwDepth);\nvec3 shallow=vec3(.16,.48,.40),deep=vec3(.025,.19,.25);\ndiffuseColor.rgb=mix(shallow,deep,depthMix);\nfloat shore=1.-smoothstep(.08,.65,wwDepth);\nfloat rip=.5+.5*sin(wwWaterPos.x*1.7+wwWaterPos.z*1.1-wwWaterTime*2.);\ndiffuseColor.rgb+=pow(rip,10.)*.035;\ndiffuseColor.rgb=mix(diffuseColor.rgb,vec3(.77,.84,.75),shore*(.1+pow(rip,8.)*.35));\ndiffuseColor.a=mix(.32,.9,smoothstep(.02,.75,wwDepth));`);
 };
 m.customProgramCacheKey=()=>`worldweaver-normal-flow-${ocean?1:0}`;return m;
}
export function addWaterDepth(g:THREE.BufferGeometry,field:HeightField){
 const p=g.getAttribute('position'),d=new Float32Array(p.count);
 for(let i=0;i<p.count;i++){const x=THREE.MathUtils.clamp(p.getX(i),-319.9,319.9),z=THREE.MathUtils.clamp(p.getZ(i),-319.9,319.9);d[i]=Math.max(0,-field.height(x,z));}
 g.setAttribute('waterDepth',new THREE.BufferAttribute(d,1));
}
export function animateWater(time:number){clock.value=time;}
export async function waterReady(){const start=performance.now();while(maps?.some(t=>!t.image)){if(performance.now()-start>20000)throw new Error('Water normals did not load.');await new Promise(resolve=>setTimeout(resolve,40));}}
