import { checkPrompt, interpretPrompt, parseInterpretation, type Interpretation } from '../../src/worldgen/interpret';

export interface SceneSpec {
  schema: 'worldweaver.rescue'; version: 1; seed: number; title: string; prompt: string;
  biome: 'alpine' | 'temperate' | 'coastal'; terrain: 'valley' | 'hills' | 'coast';
  architecture: 'chalet' | 'courtyard'; buildings: number; landmark: boolean;
  water: 'river' | 'sea' | 'none'; bridge: boolean; vegetation: number;
  time: 'day' | 'sunset' | 'dawn' | 'night'; weather: 'clear' | 'fog';
  source: 'local' | 'gemini'; warnings: string[];
}
export const DEFAULT_SPEC: SceneSpec = {
  schema: 'worldweaver.rescue', version: 1, seed: 1337, title: 'A place to begin',
  prompt: 'An alpine village with eight chalets, a church, a river and pine forests in the morning',
  biome: 'alpine', terrain: 'valley', architecture: 'chalet', buildings: 8, landmark: true,
  water: 'river', bridge: true, vegetation: 0.65, time: 'day', weather: 'clear', source: 'local', warnings: [],
};
const oneOf = (v: unknown, allowed: readonly unknown[]) => allowed.includes(v);
/** Trust boundary for disk files, local storage, adapters and model-derived specs. */
export function validateSpec(raw: unknown): SceneSpec {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('World file must contain a scene specification.');
  const r = raw as Record<string, unknown>;
  const keys = Object.keys(DEFAULT_SPEC);
  if (Object.keys(r).some(k => !keys.includes(k))) throw new Error('Unknown world file property.');
  if (r.schema !== DEFAULT_SPEC.schema || r.version !== 1) throw new Error('Unsupported world file version.');
  if (!Number.isInteger(r.seed) || Number(r.seed) < 0 || Number(r.seed) > 0xffffffff) throw new Error('Invalid world seed.');
  if (!Number.isInteger(r.buildings) || Number(r.buildings) < 0 || Number(r.buildings) > 12) throw new Error('Choose 0–12 buildings.');
  if (typeof r.vegetation !== 'number' || !Number.isFinite(r.vegetation) || r.vegetation < 0 || r.vegetation > 1) throw new Error('Invalid vegetation density.');
  for (const [key, options] of Object.entries({biome:['alpine','temperate','coastal'],terrain:['valley','hills','coast'],architecture:['chalet','courtyard'],water:['river','sea','none'],time:['day','sunset','dawn','night'],weather:['clear','fog'],source:['local','gemini']})) {
    if (!oneOf(r[key], options)) throw new Error(`Unsupported ${key}.`);
  }
  if (typeof r.landmark !== 'boolean' || typeof r.bridge !== 'boolean') throw new Error('Invalid structure flag.');
  if (typeof r.title !== 'string' || r.title.length > 120 || typeof r.prompt !== 'string' || r.prompt.length > 2000) throw new Error('Invalid world description.');
  if (!Array.isArray(r.warnings) || r.warnings.length > 40 || r.warnings.some(w => typeof w !== 'string' || w.length > 1000)) throw new Error('Invalid world notes.');
  // Whitelist only: no executable fields or unvalidated extension objects survive.
  return Object.fromEntries(keys.map(k => [k, r[k]])) as unknown as SceneSpec;
}
export function hashSeed(text: string): number {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}
function assertCapabilities(prompt:string,interpretation:Interpretation):void {
  if(!['alpine','temperate','coastal'].includes(interpretation.biome))throw new Error(`${interpretation.biome} terrain is not supported. Choose an alpine, temperate or coastal settlement.`);
  const church=/\b(church|chapel)\b|كنيس[ةه]/i.test(prompt);
  const unavailable=new Set(['castle','lighthouse','tower','temple','ruins','windmill','character','island']);
  const unsupported=interpretation.requirements.find(r=>!r.negated&&unavailable.has(r.concept)&&!(r.concept==='temple'&&church));
  if(unsupported)throw new Error(`Not supported by this renderer: ${unsupported.matchedText||unsupported.concept}. Your current world is preserved.`);
  const features=new Set(['village','house','forest','tree','river','sea','road','bridge','mountain','hill','valley','alpine','coastal','temperate']);
  if(!church&&!interpretation.requirements.some(r=>!r.negated&&features.has(r.concept)))throw new Error('Describe a chalet or courtyard settlement, an alpine valley, a forest, or a coast. This renderer cannot represent that request.');
}

export function specFromInterpretation(prompt: string, interpretation: Interpretation, source: SceneSpec['source']): SceneSpec {
  const req = interpretation.requirements;
  const has = (name: string) => req.some(r => r.concept === name && !r.negated);
  const absent = (name: string) => req.some(r => r.concept === name && r.negated);
  const coast = has('sea') || has('island') || interpretation.biome === 'coastal';
  const biome = coast ? 'coastal' : interpretation.biome === 'temperate' ? 'temperate' : 'alpine';
  const warnings = [...interpretation.warnings];
  if (!['alpine','temperate','coastal'].includes(interpretation.biome)) warnings.push(`${interpretation.biome} terrain is not supported by this renderer. Choose alpine, temperate or coastal.`);
  const supported = new Set(['river','sea','mountain','hill','valley','village','house','forest','tree','road','bridge','alpine','temperate','coastal','day','dawn','sunset','night','fog','serene','mystic','ominous','ancient','vibrant']);
  for (const r of req) if (!r.negated && !supported.has(r.concept)) warnings.push(`Not built: ${r.matchedText || r.concept}.`);
  if (has('island')) warnings.push('A coastal mainland is supported; a fully surrounded island is not yet available.');
  const houses = req.find(r => r.concept === 'house' && !r.negated);
  const count = absent('house') || absent('village') ? 0 : houses?.count ?? (has('village') ? 8 : 0);
  if (count > 12) warnings.push('Building count is limited to 12 for laptop performance.');
  if (has('bridge') && (coast || absent('river'))) warnings.push('A bridge needs a river; no bridge was built.');
  if (interpretation.weather !== 'clear' && interpretation.weather !== 'fog') warnings.push(`${interpretation.weather} particles are not implemented; clear conditions are used.`);
  const title = biome === 'coastal' ? 'The quiet coast' : biome === 'temperate' ? 'Between the trees' : 'The valley remembers';
  const church = /\b(church|chapel)\b|كنيس[ةه]/i.test(prompt);
  // Church is an existing approved builder outside the older Director vocabulary.
  const cleanWarnings = warnings.filter(w => !church || !/church|chapel/i.test(w));
  return validateSpec({ ...DEFAULT_SPEC, seed: hashSeed(prompt), title, prompt, biome,
    terrain: coast ? 'coast' : has('hill') ? 'hills' : 'valley', architecture: coast ? 'courtyard' : 'chalet',
    buildings: Math.min(12, Math.max(0, count)), landmark: church && !/\bno (church|chapel)\b/i.test(prompt),
    water: coast ? 'sea' : absent('river') || (!has('river') && !has('village')) ? 'none' : 'river',
    bridge: !absent('bridge') && !coast && !absent('river') && (has('river')||has('village')),
    vegetation: absent('forest') || absent('tree') ? 0 : has('forest') ? 0.85 : 0.45,
    time: interpretation.timeOfDay, weather: interpretation.weather === 'fog' ? 'fog' : 'clear', source, warnings: [...new Set(cleanWarnings)],
  });
}

export async function interpretScene(promptInput: string, useAI: boolean, signal?: AbortSignal): Promise<SceneSpec> {
  const check = checkPrompt(promptInput);
  if (!check.ok) throw new Error(check.error);
  const prompt = check.prompt;
  if (!useAI) {const interpretation=interpretPrompt(prompt);assertCapabilities(prompt,interpretation);return specFromInterpretation(prompt, interpretation, 'local');}
  const response = await fetch('/api/director/worldgen', { method: 'POST', headers: {'content-type':'application/json'}, body: JSON.stringify({prompt}), signal });
  const result = await response.json();
  if (!response.ok || !result.ok) throw new Error(result.error?.message ?? result.message ?? 'Gemini is unavailable. Switch to Local mode to continue.');
  const parsed = parseInterpretation(result.interpretation);
  if (!parsed.ok) throw new Error('Gemini returned an invalid specification. The current world has been preserved.');
  assertCapabilities(prompt,parsed.value);
  return specFromInterpretation(prompt, parsed.value, 'gemini');
}
