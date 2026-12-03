import * as THREE from 'three';
import{createArchetype}from '../../src/render/archetypes';
import{buildCrystalKingdom}from '../../src/worlds/crystalKingdom';
import type{EntityId}from '../../src/core/types';
import type{SceneSpec}from './spec';
/** Reuse the original detailed keep, walls, gate, towers and spires. The featured
 * castle and its renderer are untouched; each generated instance owns resources. */
export function buildCastle(spec:SceneSpec):THREE.Group{
 const original=buildCrystalKingdom(spec.seed),template=Object.values(original.entities).find(e=>e.components.visual?.archetype==='crystalCitadel')!;
 const instance=createArchetype({...template,id:`generated-castle-${spec.seed}` as EntityId});
 const colors=spec.palette==='warm'?['#d4b996','#ffbc78']:spec.palette==='pastel'?['#decbe1','#ffb6dc']:spec.palette==='cool'?['#b6c5da','#79dafa']:['#c5bcae','#a6d6ea'];
 instance.applyVisual({...template.components.visual!,color:colors[0] as `#${string}`,emissive:colors[1] as `#${string}`,emissiveIntensity:spec.time==='night'?1.2:.25});
 const root=new THREE.Group();root.add(instance.body);instance.body.scale.setScalar(.8);
 root.traverse(o=>{const m=o as THREE.Mesh;if(m.material)for(const mat of Array.isArray(m.material)?m.material:[m.material]){mat.userData.rescueOwned=true;if(mat instanceof THREE.MeshStandardMaterial&&mat.color.getHex()===0x1e1830){mat.color.set(colors[0]!);mat.roughness=.86;mat.metalness=.08;}}});
 const beams:THREE.Mesh[]=[];root.traverse(o=>{const m=o as THREE.Mesh;if(m.isMesh&&(Array.isArray(m.material)?m.material:[m.material]).some(mat=>mat instanceof THREE.ShaderMaterial))beams.push(m);});for(const m of beams){m.removeFromParent();m.geometry.dispose();for(const mat of Array.isArray(m.material)?m.material:[m.material])mat.dispose();}
 root.updateMatrixWorld(true);const box=new THREE.Box3().setFromObject(root);instance.body.position.y-=box.min.y;
 root.userData.kind='castle';root.userData.archetype='original-multi-tower-castle';root.userData.provenance='Seeded instance of original WORLDWEAVER castle architecture; not the featured scene';return root;
}
