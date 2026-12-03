import {checkPrompt,interpretPrompt} from '../../src/worldgen/interpret';
import {requestedHomes,validateSpec,type SceneSpec} from './spec';
import {postSceneJSON}from './api';

export const PATCH_KEYS=['biome','terrain','architecture','buildings','landmark','landmarkStyle','water','bridge','vegetation','time','weather','layout','palette','gardens']as const;
export type ScenePatch=Partial<Pick<SceneSpec,typeof PATCH_KEYS[number]>>;
export function changedControls(before:SceneSpec,after:SceneSpec){return PATCH_KEYS.filter(key=>before[key]!==after[key]);}
export function transformationCount(instruction:string){const target=instruction.match(/\b(?:replace|convert|switch|change|turn)\b[\s\S]*?\b(?:with|into|to)\b([\s\S]*)/i);return requestedHomes(target?target[1]!:instruction);}
/** Closed patch boundary: seed, provenance and executable fields are immutable. */
export function applyScenePatch(currentInput:SceneSpec,raw:unknown,instruction:string,provider:'local'|'gemini'):SceneSpec{
 const current=validateSpec(currentInput);
 if(!raw||typeof raw!=='object'||Array.isArray(raw)||Object.keys(raw).some(k=>!PATCH_KEYS.includes(k as typeof PATCH_KEYS[number])))throw new Error('Invalid world transformation controls.');
 if(!Object.keys(raw).length)return current;
 const candidate=validateSpec({...current,...raw});
 if(!changedControls(current,candidate).length)return current;
 return validateSpec({...candidate,source:provider==='gemini'?'gemini':current.source,prompt:`${current.prompt}\nTransform: ${instruction}`.slice(-2000),warnings:[...current.warnings.filter(w=>!w.startsWith('Transformation:')),`Transformation: ${provider==='local'?'local controls':'Gemini patch'} — ${instruction}`.slice(0,1000)].slice(-40)});
}
/** Deliberately bounded local edits; full topology changes use the AI patch route. */
export function localScenePatch(current:SceneSpec,instruction:string):ScenePatch{
 const interpreted=interpretPrompt(instruction),text=instruction.toLowerCase(),patch:ScenePatch={};
 const unsupported=interpreted.requirements.find(r=>!r.negated&&['castle','lighthouse','tower','ruins','windmill','character','island','waterfall'].includes(r.concept));
 if(unsupported)throw new Error(`Not supported by this renderer: ${unsupported.matchedText||unsupported.concept}. Your world is preserved.`);
 if(/\b(spaceship|skyscraper|dragon|underwater|furnished|tropical|interior)\b/.test(text))throw new Error('That structure or environment is not supported. Your world is preserved.');
 if(interpreted.requirements.some(r=>['river','sea','coastal','alpine','temperate','mountain','hill','valley'].includes(r.concept)))throw new Error('Terrain and water transformations need Gemini. Local transforms support time, fog, architecture, counts, vegetation and palettes.');
 const time={day:'day',dawn:'dawn',sunset:'sunset',night:'night'}as const;
 for(const r of interpreted.requirements)if(!r.negated&&r.concept in time)patch.time=time[r.concept as keyof typeof time];
 if(/\b(clear weather|clear skies|remove fog|no fog|without fog)\b/.test(text))patch.weather='clear';else if(/\bfog(?:gy)?\b/.test(text))patch.weather='fog';
 const count=transformationCount(instruction);if(count!==null)patch.buildings=count;
 if(interpreted.requirements.some(r=>r.concept==='house'&&r.negated)||/\bremove\s+(?:all\s+)?(?:houses|homes|buildings)\b/.test(text))patch.buildings=0;
 const styles=[...text.matchAll(/\b(modern|contemporary|villas?|cabins?|cottages?|chalets?|mediterranean|courtyards?)\b/g)].filter(m=>!/(?:\bno|\bnot|\bwithout|rather than|instead of)\s+(?:\w+\s+){0,2}$/.test(text.slice(0,m.index)));
 const style=styles.at(-1)?.[1];
 if(style){if(/modern|contemporary|villa/.test(style)){patch.architecture=/villa/.test(style)?'villa':'modern';if(current.terrain!=='coast')patch.layout='estate';}else if(/cabin|cottage/.test(style)){patch.architecture='cabin';if(current.terrain!=='coast')patch.layout='woodland';}else if(/chalet/.test(style))patch.architecture='chalet';else patch.architecture='courtyard';}
 if(/\b(remove|no|without)\s+gardens?\b/.test(text))patch.gardens='none';else if(/\b(gardens?|landscap(?:ed|ing))\b/.test(text))patch.gardens='landscaped';
 if(/\b(more|denser|lush|dense)\b.{0,25}\b(trees?|forest|vegetation)\b|\b(trees?|forest|vegetation)\b.{0,25}\b(denser|dense)\b/.test(text))patch.vegetation=Math.min(1,current.vegetation+.25);
 if(/\b(fewer|sparser|less)\b.{0,25}\b(trees?|forest|vegetation)\b/.test(text))patch.vegetation=Math.max(0,current.vegetation-.25);
 if(interpreted.requirements.some(r=>['tree','forest'].includes(r.concept)&&r.negated))patch.vegetation=0;
 for(const palette of ['pastel','cool','warm','natural']as const)if(new RegExp(`\\b${palette}\\s+(?:palette|colou?rs?|facades?)\\b`).test(text))patch.palette=palette;
 if(/\b(no|without|remove(?: the)?)\s+(church|chapel)\b/.test(text))patch.landmark=false;else if(/\b(add|include)\s+(?:a\s+)?(church|chapel)\b/.test(text))patch.landmark=true;
 if(/\b(no|without|remove(?: the)?)\s+(?:the\s+)?bridge\b/.test(text))patch.bridge=false;else if(/\b(add|include)\s+(?:a\s+)?bridge\b/.test(text))patch.bridge=true;
 if(!Object.keys(patch).length)throw new Error('Describe a supported change, such as “at sunset”, “more trees”, or “replace homes with four modern houses”.');
 return patch;
}
export async function transformScene(currentInput:SceneSpec,instructionInput:string,useGemini:boolean,signal?:AbortSignal):Promise<SceneSpec>{
 const current=validateSpec(currentInput),checked=checkPrompt(instructionInput);if(!checked.ok)throw new Error(checked.error);
 if(!useGemini)return applyScenePatch(current,localScenePatch(current,checked.prompt),checked.prompt,'local');
 const result=await postSceneJSON('/api/studio/transform',{prompt:checked.prompt,current},signal);
 try{const spec=validateSpec(result.spec);if(spec.seed!==current.seed||(spec.source!=='gemini'&&changedControls(current,spec).length>0)||spec.reference?.sha256!==current.reference?.sha256)throw new Error('metadata');return spec;}catch{throw new Error('Gemini returned an invalid world transformation. Your current world is preserved.');}
}
