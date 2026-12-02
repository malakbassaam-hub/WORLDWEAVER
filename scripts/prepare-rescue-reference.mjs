// Reconstitute the approved renderer from its exact Git checkpoint for comparison.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
await fs.mkdir('rescue/reference',{recursive:true});
for(const name of ['main.ts','buildings.ts','pbr.ts','terrain.ts','grass.ts','batch.ts'])await fs.writeFile(`rescue/reference/${name}`,execFileSync('git',['show',`cd4a42d:src/photoreal/${name}`]));
let html;
try{html=execFileSync('git',['show','cd4a42d:studio-alpine-preview.html']).toString();}
catch{html='<html><body style="margin:0"><canvas id="view"></canvas><p id="status"></p><div id="views"></div><script type="module" src="/src/photoreal/main.ts"></script></body></html>';}
await fs.writeFile('rescue/approved-reference.html',html.replace('/src/photoreal/main.ts','/rescue/reference/main.ts'));
console.log('Prepared approved cd4a42d renderer fixture in rescue/reference. Approved workspace is unchanged.');
