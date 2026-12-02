import { describe,it,expect } from 'vitest';
import * as THREE from 'three';
import { DEFAULT_SPEC, validateSpec, specFromInterpretation, interpretScene,requestedHomes } from '../src/spec';
import {parseModelScene} from '../scene-director';
import { interpretPrompt } from '../../src/worldgen/interpret';
import { HeightField } from '../src/terrain-core';
import { buildWorld,auditWorld } from '../src/world';

describe('authoritative terrain and real architecture',()=>{
  it('matches independent ray intersections on actual terrain triangles, including cell diagonals',()=>{
    const world=buildWorld(DEFAULT_SPEC);world.root.updateMatrixWorld(true);
    const ray=new THREE.Raycaster(),points=[[1.2,2.1],[-42.3,31.9],[130.7,-119.8],[-301.2,-234.1],[78.4,9.2]];
    for(const [x,z]of points){ray.set(new THREE.Vector3(x!,500,z!),new THREE.Vector3(0,-1,0));const hit=ray.intersectObject(world.terrain)[0];expect(hit).toBeDefined();expect(hit!.point.y).toBeCloseTo(world.field.height(x!,z!),4);}
    world.dispose();
  });
  it.each((['chalet','courtyard'] as const).flatMap(architecture=>[0,1,2,17,42,1337,9011,65535,4294967294,4294967295].map(seed=>({architecture,seed}))))('grounds measured footprints without overlap: $architecture/$seed',({architecture,seed})=>{
      const world=buildWorld({...DEFAULT_SPEC,seed,architecture,buildings:12,landmark:true,biome:architecture==='courtyard'?'coastal':'alpine',terrain:architecture==='courtyard'?'coast':'valley',water:architecture==='courtyard'?'sea':'river',bridge:architecture!=='courtyard'});
      expect(auditWorld(world),`${architecture}/${seed}`).toMatchObject({ok:true,errors:[],buildings:13});
      for(const b of world.buildings){expect(b.bounds.min.y).toBeLessThan(b.pad.y);expect(b.bounds.max.y-b.pad.y).toBeGreaterThan(7);}
      world.dispose();
  });
  it('has upward visible river and path faces',()=>{
    const world=buildWorld(DEFAULT_SPEC);world.root.traverse(o=>{const m=o as THREE.Mesh;if(!m.isMesh||!['path','river'].includes(m.name))return;const normal=m.geometry.getAttribute('normal');for(let i=0;i<normal.count;i++)expect(normal.getY(i)).toBeGreaterThan(0);});world.dispose();
  });
  it('exports only material groups that reference a real material',()=>{
    const world=buildWorld(DEFAULT_SPEC);const mats=Array.isArray(world.terrain.material)?world.terrain.material:[world.terrain.material];
    for(const group of world.terrain.geometry.groups)expect(mats[group.materialIndex??0]).toBeInstanceOf(THREE.Material);world.dispose();
  });
  it('covers the real river banks and samples deep centre and shallow shore',()=>{
    const world=buildWorld(DEFAULT_SPEC),river=world.root.getObjectByName('river') as THREE.Mesh;
    const p=river.geometry.getAttribute('position'),depth=river.geometry.getAttribute('waterDepth');
    expect(p.count).toBeGreaterThan(1000);const values=Array.from(depth.array);
    expect(Math.min(...values)).toBe(0);expect(Math.max(...values)).toBeGreaterThan(1);
    for(const i of [0,22,160*23,160*23+22])expect(world.field.height(p.getX(i),p.getZ(i))).toBeGreaterThan(0);
    world.dispose();
  });
  it('rejects nonfinite vegetation instance matrices before a candidate becomes visible',()=>{
    const world=buildWorld(DEFAULT_SPEC),mesh=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshBasicMaterial(),1);mesh.instanceMatrix.array[12]=NaN;world.root.add(mesh);expect(auditWorld(world).errors).toContain(': non-finite instance transform');world.dispose();mesh.material.dispose();
  });
  it('uses actual bridge deck geometry for walking support',()=>{
    const world=buildWorld(DEFAULT_SPEC);expect(world.walkHeight(54,0)).toBeGreaterThan(world.field.height(54,0));world.dispose();
  });
  it('connects a coastal church and the beach boardwalk to the settlement paths',()=>{
    const world=buildWorld({...DEFAULT_SPEC,biome:'coastal',terrain:'coast',water:'sea',bridge:false,architecture:'coastal',layout:'harbor',buildings:12});
    expect(auditWorld(world).ok).toBe(true);expect(world.root.getObjectByName('waterfront-boardwalk')).toBeDefined();const churchPath=world.paths.at(-1)!,end=churchPath.at(-1)!;
    expect(world.paths.slice(0,-1).some(path=>path.some(point=>point.distanceTo(end)<.05))).toBe(true);world.dispose();
  });
  it('is deterministic and materially changes terrain across seeds',()=>{
    const a=new HeightField(DEFAULT_SPEC,[]),b=new HeightField(DEFAULT_SPEC,[]),c=new HeightField({...DEFAULT_SPEC,seed:2},[]);
    expect(a.data).toEqual(b.data);expect(c.data).not.toEqual(a.data);
    expect(()=>a.height(Number.NaN,0)).toThrow();expect(()=>a.height(321,0)).toThrow();
  });
});
describe('untrusted specs and prompt interpretation',()=>{
  it('rejects invalid numbers, unsupported fields and unsupported versions',()=>{
    for(const patch of [{seed:NaN},{seed:-1},{seed:0x100000000},{buildings:13},{buildings:-1},{vegetation:Infinity},{version:2},{code:'alert(1)'},{landmark:0},{time:'midday'},{warnings:[{}]},{reference:{sha256:'invalid',mimeType:'image/png'}},{reference:{sha256:'a'.repeat(64),mimeType:'image/png'}},{source:'gemini',reference:{sha256:'a'.repeat(64),mimeType:'image/svg+xml'}},{source:'gemini',reference:{sha256:'a'.repeat(64),mimeType:'image/png',data:'untrusted'}}])expect(()=>validateSpec({...DEFAULT_SPEC,...patch})).toThrow();
    expect(validateSpec(JSON.parse(JSON.stringify(DEFAULT_SPEC)))).toEqual(DEFAULT_SPEC);
  });
  it('maps structure count, climate, water, time and negation to real generation controls',()=>{
    const coast=specFromInterpretation('A coastal village with 6 houses and a sea at sunset',interpretPrompt('A coastal village with 6 houses and a sea at sunset'),'local');
    expect(coast).toMatchObject({biome:'coastal',buildings:6,water:'sea',architecture:'coastal',time:'sunset'});
    const forest=specFromInterpretation('A temperate forest village with 4 houses, hills and no river in the morning',interpretPrompt('A temperate forest village with 4 houses, hills and no river in the morning'),'local');
    expect(forest).toMatchObject({biome:'temperate',buildings:4,water:'none',terrain:'hills'});
  });
  it('makes unsupported concepts explicit',async()=>{
    const spec=await interpretScene('An alpine village with a waterfall and two houses',false);
    expect(spec.warnings.some(w=>/waterfall/i.test(w))).toBe(true);expect(spec.buildings).toBe(2);
    await expect(interpretScene('A castle on a tropical island',false)).rejects.toThrow('not supported');
    await expect(interpretScene('A spaceship interior',false)).rejects.toThrow('cannot represent');
  });
  it('uses a validated recorded model response and refuses invalid model output',async()=>{
    const original=globalThis.fetch;
    try{
      globalThis.fetch=async()=>new Response(JSON.stringify({ok:true,spec:{...DEFAULT_SPEC,prompt:'Three houses by the sea at sunset',source:'gemini',biome:'coastal',architecture:'coastal',terrain:'coast',buildings:3,water:'sea',bridge:false,time:'sunset'}}),{status:200});
      expect(await interpretScene('Three houses by the sea at sunset',true)).toMatchObject({source:'gemini',buildings:3,water:'sea',time:'sunset'});
      globalThis.fetch=async()=>new Response(JSON.stringify({ok:true,interpretation:{code:'execute()'}}),{status:200});
      await expect(interpretScene('A village',true)).rejects.toThrow('invalid specification');
    }finally{globalThis.fetch=original;}
  });
});
describe('complete generation contracts',()=>{
 it.each(['A coastal village with 12 houses by the sea','A coastal village with twelve distinct houses by the sea','قرية ساحلية بها ١٢ منزلا'])('preserves twelve through parsing, placement and archetypes: %s',async prompt=>{
  expect(requestedHomes(prompt)).toBe(12);const spec=await interpretScene(prompt,false);expect(spec.buildings).toBe(12);
  const world=buildWorld(spec);expect(auditWorld(world).ok).toBe(true);expect(world.buildings.filter(b=>b.kind!=='church')).toHaveLength(12);world.dispose();
 });
 it('refuses over-capacity counts instead of silently dropping homes',async()=>{await expect(interpretScene('A village with thirteen houses',false)).rejects.toThrow('13 homes');});
 it.each(['A village with 1000 houses','A village with thirty houses','A village with twenty one houses'])('refuses large requests explicitly: %s',async prompt=>{await expect(interpretScene(prompt,false)).rejects.toThrow('supports up to 12');});
 it.each((['coastal','cabin','modern']as const).flatMap(architecture=>[0,1,2,17,42,1337,9011,65535,4294967294,4294967295].map(seed=>({architecture,seed}))))('verifies catalog grounding and fulfillment across seeds: $architecture/$seed',({architecture,seed})=>{
  const coast=architecture==='coastal',world=buildWorld({...DEFAULT_SPEC,architecture,seed,buildings:12,landmark:false,bridge:false,biome:coast?'coastal':'temperate',terrain:coast?'coast':'hills',water:coast?'sea':'none',layout:coast?'harbor':architecture==='modern'?'estate':'woodland'});
  expect(auditWorld(world)).toMatchObject({ok:true,errors:[],buildings:12});expect(world.root.userData.fulfillment.instantiatedHomes).toBe(12);
  if(coast)expect(new Set(world.root.userData.fulfillment.archetypes).size).toBe(3);world.dispose();
 });
 it('allows model controls only and checks count fidelity and unsupported concepts',()=>{
  const {schema,version,seed,prompt,source,warnings,reference,...controls}=DEFAULT_SPEC;
  const response={...controls,buildings:12,unsupported:[]};expect(parseModelScene(JSON.stringify(response),'Twelve houses in an alpine village')).toMatchObject({buildings:12,source:'gemini'});
  expect(()=>parseModelScene(JSON.stringify({...response,buildings:8}),'Twelve houses in an alpine village')).toThrow('requested 12');
  expect(()=>parseModelScene(JSON.stringify({...response,code:'execute()'}),'A village')).toThrow('contract');
  expect(()=>parseModelScene(JSON.stringify({...response,unsupported:['castle']}),'A castle')).toThrow('Not supported');
  expect(()=>parseModelScene(JSON.stringify({...response,vegetation:Infinity}),'A village')).toThrow();
 });
});
