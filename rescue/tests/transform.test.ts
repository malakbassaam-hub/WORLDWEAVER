import{it,expect}from 'vitest';
import{DEFAULT_SPEC}from '../src/spec';
import{applyScenePatch,transformScene,changedControls}from '../src/transform';
import{parseModelPatch}from '../scene-director';
import{buildWorld,auditWorld}from '../src/world';
it('changes time while preserving every unspecified scene control and seed',async()=>{
 const spec=await transformScene(DEFAULT_SPEC,'At sunset',false);expect(changedControls(DEFAULT_SPEC,spec)).toEqual(['time']);expect(spec.seed).toBe(DEFAULT_SPEC.seed);expect(DEFAULT_SPEC.time).toBe('day');
});
it('transforms actual geometry and count while preserving river and seed',async()=>{
 const next=await transformScene(DEFAULT_SPEC,'Replace homes with four modern houses at night',false),before=buildWorld(DEFAULT_SPEC),after=buildWorld(next);
 expect(next).toMatchObject({architecture:'modern',buildings:4,time:'night',seed:DEFAULT_SPEC.seed,water:'river'});expect(auditWorld(after).ok).toBe(true);expect(after.field.data).not.toEqual(before.field.data);expect(after.root.userData.fulfillment.archetypes).toContain('modern-pavilion');before.dispose();after.dispose();
});
it('distinguishes source architecture/count from replacement targets',async()=>{
 const next=await transformScene(DEFAULT_SPEC,'Replace eight modern houses with four cabins',false);expect(next).toMatchObject({architecture:'cabin',buildings:4});
 const retained=await transformScene(DEFAULT_SPEC,'Replace eight chalets with modern houses',false);expect(retained.buildings).toBe(DEFAULT_SPEC.buildings);expect(retained.architecture).toBe('modern');
});
it('applies vegetation and palette edits while preserving home count',async()=>{
 const next=await transformScene(DEFAULT_SPEC,'More trees and pastel colors',false);expect(changedControls(DEFAULT_SPEC,next)).toEqual(['vegetation','palette']);expect(next.buildings).toBe(8);
});
it('rejects invalid controls, code, seed replacement and incompatible water without mutation',()=>{
 const original=JSON.stringify(DEFAULT_SPEC);for(const patch of [{seed:2},{code:'execute()'},{water:'sea'},{buildings:13},{vegetation:NaN}])expect(()=>applyScenePatch(DEFAULT_SPEC,patch,'A change','local')).toThrow();expect(JSON.stringify(DEFAULT_SPEC)).toBe(original);
});
it('refuses unsupported or ambiguous local changes before partial replacement',async()=>{
 await expect(transformScene(DEFAULT_SPEC,'A castle at sunset',false)).rejects.toThrow('Not supported');await expect(transformScene(DEFAULT_SPEC,'Turn this into a coast at sunset',false)).rejects.toThrow('need Gemini');await expect(transformScene(DEFAULT_SPEC,'Surprise me please',false)).rejects.toThrow('supported change');
});
it('validates a partial model patch without resetting the rest of the scene',()=>{
 const next=parseModelPatch(JSON.stringify({changes:{time:'night'},unsupported:[]}),DEFAULT_SPEC,'At night');expect(changedControls(DEFAULT_SPEC,next)).toEqual(['time']);expect(next.source).toBe('gemini');expect(()=>parseModelPatch(JSON.stringify({changes:{buildings:4},unsupported:[]}),DEFAULT_SPEC,'Twelve houses')).toThrow('home count');expect(()=>parseModelPatch(JSON.stringify({changes:{time:'night'},unsupported:['castle']}),DEFAULT_SPEC,'A castle')).toThrow('Not supported');
});
it('preserves image provenance through local edits and treats equal controls as no-op',async()=>{
 const image={...DEFAULT_SPEC,source:'gemini' as const,reference:{mimeType:'image/png' as const,sha256:'a'.repeat(64)}};
 expect((await transformScene(image,'At sunset',false)).reference).toEqual(image.reference);expect(applyScenePatch(DEFAULT_SPEC,{time:'day'},'Daylight','local')).toEqual(DEFAULT_SPEC);expect(applyScenePatch(DEFAULT_SPEC,{},'Already matching','gemini')).toEqual(DEFAULT_SPEC);
});
