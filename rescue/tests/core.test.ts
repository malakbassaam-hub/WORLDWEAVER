import { describe,it,expect } from 'vitest';
import * as THREE from 'three';
import { DEFAULT_SPEC, validateSpec, specFromInterpretation, interpretScene } from '../src/spec';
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
      const world=buildWorld({...DEFAULT_SPEC,seed,architecture,buildings:12,landmark:true,biome:architecture==='courtyard'?'coastal':'alpine',terrain:architecture==='courtyard'?'coast':'valley',water:architecture==='courtyard'?'sea':'river'});
      expect(auditWorld(world),`${architecture}/${seed}`).toMatchObject({ok:true,errors:[],buildings:13});
      for(const b of world.buildings){expect(b.bounds.min.y).toBeLessThan(b.pad.y);expect(b.bounds.max.y-b.pad.y).toBeGreaterThan(7);}
      world.dispose();
  });
  it('has upward visible river and path faces',()=>{
    const world=buildWorld(DEFAULT_SPEC);world.root.traverse(o=>{const m=o as THREE.Mesh;if(!m.isMesh||!['path','river'].includes(m.name))return;const normal=m.geometry.getAttribute('normal');for(let i=0;i<normal.count;i++)expect(normal.getY(i)).toBeGreaterThan(0);});world.dispose();
  });
  it('uses actual bridge deck geometry for walking support',()=>{
    const world=buildWorld(DEFAULT_SPEC);expect(world.walkHeight(54,0)).toBeGreaterThan(world.field.height(54,0));world.dispose();
  });
  it('is deterministic and materially changes terrain across seeds',()=>{
    const a=new HeightField(DEFAULT_SPEC,[]),b=new HeightField(DEFAULT_SPEC,[]),c=new HeightField({...DEFAULT_SPEC,seed:2},[]);
    expect(a.data).toEqual(b.data);expect(c.data).not.toEqual(a.data);
    expect(()=>a.height(Number.NaN,0)).toThrow();expect(()=>a.height(321,0)).toThrow();
  });
});
describe('untrusted specs and prompt interpretation',()=>{
  it('rejects invalid numbers, unsupported fields and unsupported versions',()=>{
    for(const patch of [{seed:NaN},{seed:-1},{seed:0x100000000},{buildings:13},{buildings:-1},{vegetation:Infinity},{version:2},{code:'alert(1)'},{landmark:0},{time:'midday'},{warnings:[{}]}])expect(()=>validateSpec({...DEFAULT_SPEC,...patch})).toThrow();
    expect(validateSpec(JSON.parse(JSON.stringify(DEFAULT_SPEC)))).toEqual(DEFAULT_SPEC);
  });
  it('maps structure count, climate, water, time and negation to real generation controls',()=>{
    const coast=specFromInterpretation('A coastal village with 6 houses and a sea at sunset',interpretPrompt('A coastal village with 6 houses and a sea at sunset'),'local');
    expect(coast).toMatchObject({biome:'coastal',buildings:6,water:'sea',architecture:'courtyard',time:'sunset'});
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
      globalThis.fetch=async()=>new Response(JSON.stringify({ok:true,interpretation:{language:'en',biome:'coastal',theme:'serene',timeOfDay:'sunset',weather:'clear',requirements:[{concept:'house',count:3},{concept:'sea'}]}}),{status:200});
      expect(await interpretScene('Three houses by the sea at sunset',true)).toMatchObject({source:'gemini',buildings:3,water:'sea',time:'sunset'});
      globalThis.fetch=async()=>new Response(JSON.stringify({ok:true,interpretation:{code:'execute()'}}),{status:200});
      await expect(interpretScene('A village',true)).rejects.toThrow('invalid specification');
    }finally{globalThis.fetch=original;}
  });
});
