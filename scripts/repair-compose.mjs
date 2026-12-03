import fs from 'node:fs/promises';
const edits=new Map();async function edit(file,fn){const before=edits.get(file)??await fs.readFile(file,'utf8');edits.set(file,fn(before));}function sub(s,a,b){if(!s.includes(a))throw new Error('Missing anchor: '+a.slice(0,80));return s.replace(a,b);}
await edit('rescue/src/world.ts',s=>{
 s=sub(s,"import {catalogBuilding} from './architecture';","import {catalogBuilding} from './architecture';\nimport{buildCastle}from './castle';\nconst isLandmark=(kind:string)=>kind==='church'||kind==='castle';");
 s=sub(s,"if(spec.landmark)kinds.push('church');","if(spec.landmark)kinds.push(spec.landmarkStyle);");
 s=sub(s,"const object=kind==='church'?buildChurch():catalogBuilding", "const object=kind==='castle'?buildCastle(spec):kind==='church'?buildChurch():catalogBuilding");
 s=sub(s,'batch(object);return {object,kind,measure:footprint(object)',"if(kind!=='castle')batch(object);return {object,kind,measure:footprint(object)");
 s=s.replaceAll("b.kind!=='church'","!isLandmark(b.kind)").replaceAll("b.kind==='church'","isLandmark(b.kind)");
 s=sub(s,"const x=isLandmark(b.kind)?-112:","const x=isLandmark(b.kind)?(b.kind==='castle'?0:-112):");
 s=sub(s,"const z=isLandmark(b.kind)?(coastal?105:-57):", "const z=isLandmark(b.kind)?(b.kind==='castle'?110:coastal?105:-57):");
 return s;
});
await edit('rescue/src/spec.ts',s=>{
 const a=s.indexOf('function assertCapabilities('),b=s.indexOf('\nexport function specFromInterpretation',a);if(a<0||b<a)throw new Error('Capability anchors missing');
 s=s.slice(0,a)+`function assertCapabilities(prompt:string,interpretation:Interpretation):void {
  const known=interpretation.requirements.some(r=>!r.negated&&['village','house','forest','tree','river','sea','road','bridge','mountain','hill','valley','castle','tower','alpine','coastal','temperate','island'].includes(r.concept));
  if(!known&&!/modern|estate|cabin|cottage|villa|courtyard|fortress|kingdom|citadel|chapel|church|قلع|قصر|مملك|فلل|فيلا|شاليه|اكواخ|جبلي|ساحل|قر[يى]/i.test(normalizeText(prompt)))throw new Error('No faithful local interpretation is available. Choose Gemini AI for semantic interpretation, or describe the landscape and architecture around your subject. Your current world is preserved.');
}
`+s.slice(b);
 s=sub(s,"const church = /\\b(church|chapel)\\b|كنيس[ةه]/i.test(prompt);","const church = /\\b(church|chapel)\\b|كنيس[ةه]/i.test(prompt);\n  const castle=/\\b(castles?|fortress|citadel|kingdom|medieval|fantasy)\\b|قلع|قصر|مملك/i.test(prompt);");
 s=sub(s,"if (!['alpine','temperate','coastal'].includes(interpretation.biome)) warnings.push(`${interpretation.biome} terrain is not supported by this renderer. Choose alpine, temperate or coastal.`);","if (!['alpine','temperate','coastal'].includes(interpretation.biome)) warnings.push(`Adapted ${interpretation.biome} scenery to the closest available ${biome} landscape; specialized vegetation is not represented.`);");
 s=sub(s,"landmark: church && !/\\bno (church|chapel)\\b/i.test(prompt),", "landmark: castle||church&&!/\\bno (church|chapel)\\b/i.test(prompt),landmarkStyle:castle?'castle':'church',");
 s=sub(s,"warnings: [...new Set(cleanWarnings)],","warnings: [...new Set(cleanWarnings.filter(w=>!castle||!/Not built:.*(?:castle|kingdom|قلع|قصر|مملك)/i.test(w)))],");
 return s;
});
for(const[file,text]of edits)await fs.writeFile(file,text);
console.log('Wired original castle landmark into measured placement; relaxed Local secondary-detail vetoes.');
