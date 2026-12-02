import {chromium} from '@playwright/test';
import fs from 'node:fs/promises';import path from 'node:path';
const cache=path.join(process.env.LOCALAPPDATA,'ms-playwright'),versions=(await fs.readdir(cache)).filter(n=>n.startsWith('chromium_headless_shell-')).sort().reverse();
const browser=await chromium.launch({executablePath:path.join(cache,versions[0],'chrome-headless-shell-win64/chrome-headless-shell.exe'),headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const p=await browser.newPage({viewport:{width:1280,height:800}});p.setDefaultTimeout(90000);await fs.mkdir('rescue/evidence/quality',{recursive:true});
try{await p.goto('http://127.0.0.1:6188/rescue/studio.html?lite');await p.waitForFunction(()=>window.__rescue?.loaded);await p.evaluate(()=>window.__rescue.ready);
const results=[];for(const count of ['12','twelve']){
 await p.locator('#prompt').fill(`A coastal village with ${count} houses, a sea and warm sunset lighting`);await p.click('#generate');await p.waitForFunction(()=>!document.querySelector('#generate').disabled);
 const trace=await p.evaluate(async()=>{const w=window.__rescue;await w.assetsReady();w.renderer.render(w.scene,w.camera);const matrix=w.camera.projectionMatrix.clone().multiply(w.camera.matrixWorldInverse);return {spec:w.spec,actual:w.world.buildings.length,audit:w.audit(),camera:w.camera.position.toArray(),houses:w.world.buildings.map(b=>{const c=b.bounds.getCenter(w.camera.position.clone()).project(w.camera);return {id:b.id,position:b.object.position.toArray(),projected:c.toArray(),inFrame:Math.abs(c.x)<=1&&Math.abs(c.y)<=1&&c.z>=-1&&c.z<=1};}),stats:w.frameStats()};});
 trace.promptCount=count;results.push(trace);await p.screenshot({path:`rescue/evidence/quality/before-coast-${count}.png`});
}await fs.writeFile('rescue/evidence/quality/before-count-trace.json',JSON.stringify(results,null,2));console.log(JSON.stringify(results.map(r=>({prompt:r.promptCount,requested:r.spec.buildings,actual:r.actual,framed:r.houses.filter(b=>b.inFrame).length})),null,2));
}finally{await browser.close();}
