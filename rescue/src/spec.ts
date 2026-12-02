import { checkPrompt, interpretPrompt, type Interpretation } from '../../src/worldgen/interpret';
import {normalizeText} from '../../src/worldgen/lexicon';
import {postSceneJSON}from './api';
export const IMAGE_PROMPT='A world inspired by the reference image';

export interface SceneSpec {
  schema: 'worldweaver.rescue'; version: 1; seed: number; title: string; prompt: string;
  biome: 'alpine' | 'temperate' | 'coastal'; terrain: 'valley' | 'hills' | 'coast';
  architecture: 'chalet' | 'courtyard' | 'coastal' | 'cabin' | 'modern' | 'villa'; buildings: number; landmark: boolean;
  water: 'river' | 'sea' | 'none'; bridge: boolean; vegetation: number;
  time: 'day' | 'sunset' | 'dawn' | 'night'; weather: 'clear' | 'fog';
  source: 'local' | 'gemini'; warnings: string[];
  layout: 'riverside' | 'harbor' | 'woodland' | 'estate';
  palette: 'natural' | 'warm' | 'pastel' | 'cool';
  gardens: 'none' | 'natural' | 'landscaped';
  reference: {sha256:string;mimeType:'image/png'|'image/jpeg'} | null;
}
export const DEFAULT_SPEC: SceneSpec = {
  schema: 'worldweaver.rescue', version: 1, seed: 1337, title: 'A place to begin',
  prompt: 'An alpine village with eight chalets, a church, a river and pine forests in the morning',
  biome: 'alpine', terrain: 'valley', architecture: 'chalet', buildings: 8, landmark: true,
  water: 'river', bridge: true, vegetation: 0.65, time: 'day', weather: 'clear', source: 'local', warnings: [],
  layout:'riverside',palette:'natural',gardens:'natural',reference:null,
};
const oneOf = (v: unknown, allowed: readonly unknown[]) => allowed.includes(v);
/** Trust boundary for disk files, local storage, adapters and model-derived specs. */
export function validateSpec(raw: unknown): SceneSpec {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('World file must contain a scene specification.');
  const input = raw as Record<string, unknown>;
  const r:Record<string,unknown> = {...input,layout:input.layout??(input.terrain==='coast'?'harbor':['modern','villa'].includes(String(input.architecture))?'estate':input.biome==='temperate'?'woodland':'riverside'),palette:input.palette??'natural',gardens:input.gardens??'natural',reference:input.reference??null};
  const keys = Object.keys(DEFAULT_SPEC);
  if (Object.keys(r).some(k => !keys.includes(k))) throw new Error('Unknown world file property.');
  if (r.schema !== DEFAULT_SPEC.schema || r.version !== 1) throw new Error('Unsupported world file version.');
  if (!Number.isInteger(r.seed) || Number(r.seed) < 0 || Number(r.seed) > 0xffffffff) throw new Error('Invalid world seed.');
  if (!Number.isInteger(r.buildings) || Number(r.buildings) < 0 || Number(r.buildings) > 12) throw new Error('Choose 0–12 buildings.');
  if (typeof r.vegetation !== 'number' || !Number.isFinite(r.vegetation) || r.vegetation < 0 || r.vegetation > 1) throw new Error('Invalid vegetation density.');
  for (const [key, options] of Object.entries({biome:['alpine','temperate','coastal'],terrain:['valley','hills','coast'],architecture:['chalet','courtyard','coastal','cabin','modern','villa'],water:['river','sea','none'],time:['day','sunset','dawn','night'],weather:['clear','fog'],source:['local','gemini'],layout:['riverside','harbor','woodland','estate'],palette:['natural','warm','pastel','cool'],gardens:['none','natural','landscaped']})) {
    if (!oneOf(r[key], options)) throw new Error(`Unsupported ${key}.`);
  }
  if (typeof r.landmark !== 'boolean' || typeof r.bridge !== 'boolean') throw new Error('Invalid structure flag.');
  if ((r.water==='sea'&&r.terrain!=='coast')||(r.terrain==='coast'&&r.water==='river')||(r.bridge&&r.water!=='river'))throw new Error('Water and bridge controls are incompatible with this terrain.');
  if (typeof r.title !== 'string' || r.title.length > 120 || typeof r.prompt !== 'string' || r.prompt.length > 2000) throw new Error('Invalid world description.');
  if (!Array.isArray(r.warnings) || r.warnings.length > 40 || r.warnings.some(w => typeof w !== 'string' || w.length > 1000)) throw new Error('Invalid world notes.');
  if(r.reference!==null){const ref=r.reference as Record<string,unknown>;if(typeof ref!=='object'||Array.isArray(ref)||Object.keys(ref).some(k=>!['sha256','mimeType'].includes(k))||typeof ref.sha256!=='string'||!/^[0-9a-f]{64}$/.test(ref.sha256)||!['image/png','image/jpeg'].includes(String(ref.mimeType))||r.source!=='gemini')throw new Error('Invalid image reference metadata.');}
  // Whitelist only: no executable fields or unvalidated extension objects survive.
  return Object.fromEntries(keys.map(k => [k, r[k]])) as unknown as SceneSpec;
}
export function hashSeed(text: string): number {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}
/** Rescue capacity is 12. The older WorldGen lexicon clamps houses to eight, so
 * explicit quantities must be preserved before that legacy planner boundary. */
export function requestedHomes(prompt:string):number|null{
  const arabic=normalizeText(prompt),arabicCounts:Record<string,number>={صفر:0,واحد:1,واحده:1,اثنان:2,اثنين:2,اثنتان:2,اثنتين:2,ثلاث:3,ثلاثه:3,اربع:4,اربعه:4,خمس:5,خمسه:5,ست:6,سته:6,سبع:7,سبعه:7,ثمان:8,ثماني:8,ثمانيه:8,تسع:9,تسعه:9,عشر:10,عشره:10};
  const arabicMatch=arabic.match(new RegExp(`(?:^|\\s)(${Object.keys(arabicCounts).join('|')})\\s+(?:(?:فاخره|معاصره|حديثه|عصريه|جميله|ساحليه)\\s+){0,4}(?:فلل|فيلا|منازل|منزلا?|بيوت|بيتا?)(?:\\s|$)`));
  if(arabicMatch)return arabicCounts[arabicMatch[1]!]!;
  const text=normalizeText(prompt).replace(/اثن[اي] عشر[ه]?|اثنت[اي] عشر[ه]?/g,'12');
  const words:Record<string,number>={zero:0,one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,eleven:11,twelve:12,thirteen:13,fourteen:14,fifteen:15,sixteen:16,seventeen:17,eighteen:18,nineteen:19,twenty:20,thirty:30,forty:40,fifty:50,sixty:60,seventy:70,eighty:80,ninety:90,تسع:9,تسعه:9,عشر:10,عشره:10};
  const number='zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand';
  // Accept bounded descriptive phrases, not a fixed list of approved adjectives.
  // Stop at connectors/other quantities so "one river and six villas" stays six.
  const modifier=`(?!(?:${number}|and|or|with|without|near|beside|by|river|rivers|trees|forest|pools?|bridges?)\\b)[a-z][a-z-]*`;
  const match=text.match(new RegExp(`\\b(\\d+|(?:${number})(?:[ -]+(?:${number}|and)){0,5})\\s+(?:(?:${modifier})\\s+){0,8}(?:houses?|homes?|chalets?|cabins?|cottages?|villas?|residences?)\\b`))
    ??text.match(/(\d+|تسعه|تسع|عشره|عشر)\s+(?:منزلا?|منازل|بيتا?|بيوت|فلل)/);
  if(!match)return null;if(/^\d+$/.test(match[1]!))return Number(match[1]);
  let total=0,current=0;for(const word of match[1]!.split(/[ -]+/)){if(word==='hundred')current=(current||1)*100;else if(word==='thousand'){total+=(current||1)*1000;current=0;}else current+=words[word]??0;}return total+current;
}
function assertCapabilities(prompt:string,interpretation:Interpretation):void {
  if(!['alpine','temperate','coastal'].includes(interpretation.biome))throw new Error(`${interpretation.biome} terrain is not supported. Choose an alpine, temperate or coastal settlement.`);
  const church=/\b(church|chapel)\b|كنيس[ةه]/i.test(prompt);
  const unavailable=new Set(['castle','lighthouse','tower','temple','ruins','windmill','character','island']);
  const unsupported=interpretation.requirements.find(r=>!r.negated&&unavailable.has(r.concept)&&!(r.concept==='temple'&&church));
  if(unsupported)throw new Error(`Not supported by this renderer: ${unsupported.matchedText||unsupported.concept}. Your current world is preserved.`);
  const features=new Set(['village','house','forest','tree','river','sea','road','bridge','mountain','hill','valley','alpine','coastal','temperate']);
  if(!church&&!/\b(modern|estate|cabins?|cottages?|villas?)\b/i.test(prompt)&&!interpretation.requirements.some(r=>!r.negated&&features.has(r.concept)))throw new Error('Describe a chalet or courtyard settlement, an alpine valley, a forest, or a coast. This renderer cannot represent that request.');
}

export function specFromInterpretation(prompt: string, interpretation: Interpretation, source: SceneSpec['source']): SceneSpec {
  const req = interpretation.requirements;
  const has = (name: string) => req.some(r => r.concept === name && !r.negated);
  const absent = (name: string) => req.some(r => r.concept === name && r.negated);
  const coast = has('sea') || has('island') || interpretation.biome === 'coastal';
  const estate=/\b(modern|contemporary|estate|villas?)\b|فلل|فيلا|معاصر|عصري|حديث/i.test(prompt);
  const biome = coast ? 'coastal' : interpretation.biome === 'temperate'||estate&&!has('alpine') ? 'temperate' : 'alpine';
  const warnings = [...interpretation.warnings];
  if (!['alpine','temperate','coastal'].includes(interpretation.biome)) warnings.push(`${interpretation.biome} terrain is not supported by this renderer. Choose alpine, temperate or coastal.`);
  const supported = new Set(['river','sea','mountain','hill','valley','village','house','forest','tree','road','bridge','alpine','temperate','coastal','day','dawn','sunset','night','fog','serene','mystic','ominous','ancient','vibrant']);
  for (const r of req) if (!r.negated && !supported.has(r.concept)) warnings.push(`Not built: ${r.matchedText || r.concept}.`);
  if (has('island')) warnings.push('A coastal mainland is supported; a fully surrounded island is not yet available.');
  const houses = req.find(r => r.concept === 'house' && !r.negated);
  const count = absent('house') || absent('village') ? 0 : requestedHomes(prompt) ?? houses?.count ?? (has('village') ? 8 : /\b(estate|cabins?|cottages?|villas?)\b/i.test(prompt)?4:0);
  if (count > 12) throw new Error(`You requested ${count} homes. This laptop mode supports up to 12; none were silently discarded.`);
  if (has('bridge') && (coast || absent('river'))) warnings.push('A bridge needs a river; no bridge was built.');
  if (interpretation.weather !== 'clear' && interpretation.weather !== 'fog') warnings.push(`${interpretation.weather} particles are not implemented; clear conditions are used.`);
  const title = biome === 'coastal' ? 'The quiet coast' : biome === 'temperate' ? 'Between the trees' : 'The valley remembers';
  const church = /\b(church|chapel)\b|كنيس[ةه]/i.test(prompt);
  // Church is an existing approved builder outside the older Director vocabulary.
  const cleanWarnings = warnings.filter(w => !church || !/church|chapel/i.test(w));
  return validateSpec({ ...DEFAULT_SPEC, seed: hashSeed(prompt), title, prompt, biome,
    terrain: coast ? 'coast' : has('hill')||estate&&!has('valley') ? 'hills' : 'valley', architecture: /\bvillas?\b|فلل|فيلا/i.test(prompt)?'villa':/\b(modern|contemporary)\b|معاصر|عصري|حديث/i.test(prompt)?'modern':coast?'coastal':/\b(cabins?|cottages?|retreat)\b/i.test(prompt)?'cabin':'chalet',
    buildings: Math.min(12, Math.max(0, count)), landmark: church && !/\bno (church|chapel)\b/i.test(prompt),
    water: coast ? 'sea' : absent('river') || (!has('river') && !has('village')) ? 'none' : 'river',
    bridge: !absent('bridge') && !coast && !absent('river') && (has('river')||has('village')),
    vegetation: absent('forest') || absent('tree') ? 0 : has('forest') ? 0.85 : 0.45,
    time: interpretation.timeOfDay, weather: interpretation.weather === 'fog' ? 'fog' : 'clear', source, warnings: [...new Set(cleanWarnings)],
    layout:coast?'harbor':/\b(modern|contemporary|estate|villas?)\b|فلل|فيلا/i.test(prompt)?'estate':biome==='temperate'?'woodland':'riverside',
    gardens:/\b(no|without)\s+gardens?\b/i.test(prompt)?'none':/\b(gardens?|landscap(?:ed|ing)|manicured|formal paths?)\b|حدائق|حديقة|حديقه/i.test(prompt)?'landscaped':'natural',
    palette:/\bpastel\b/i.test(prompt)?'pastel':/\bwarm\b/i.test(prompt)?'warm':/\bcool\b/i.test(prompt)?'cool':'natural',
  });
}

export async function interpretScene(promptInput: string, useAI: boolean, signal?: AbortSignal): Promise<SceneSpec> {
  const check = checkPrompt(promptInput);
  if (!check.ok) throw new Error(check.error);
  const prompt = check.prompt;
  if (!useAI) {const interpretation=interpretPrompt(prompt);assertCapabilities(prompt,interpretation);return specFromInterpretation(prompt, interpretation, 'local');}
  const result=await postSceneJSON('/api/studio/scene',{prompt},signal);
  try {const spec=validateSpec(result.spec);if(spec.source!=='gemini'||spec.prompt!==prompt)throw new Error('metadata');return spec;}
  catch{throw new Error('Gemini returned an invalid specification. The current world has been preserved.');}
}
