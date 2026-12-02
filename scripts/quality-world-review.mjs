import {chromium} from '@playwright/test';import fs from 'node:fs/promises';import path from 'node:path';
const cache=path.join(process.env.LOCALAPPDATA,'ms-playwright'),v=(await fs.readdir(cache)).filter(n=>n.startsWith('chromium_headless_shell-')).sort().reverse();
const b=await chromium.launch({executablePath:path.join(cache,v[0],'chrome-headless-shell-win64/chrome-headless-shell.exe'),headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});const p=await b.newPage({viewport:{width:1440,height:900}});p.setDefaultTimeout(90000);
const errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,1500));});
const prompts={alpine:'An alpine village with 8 chalets, a church, a river and pine forests in the morning',coastal:'A coastal village with twelve distinct houses, a sea and warm sunset lighting',forest:'A temperate forest retreat with 5 timber cabins, hills and no river in daylight',estate:'A modern residential estate with 4 houses, woodland gardens and no river in daylight'};
const reports=[];await fs.mkdir('rescue/evidence/quality',{recursive:true});
try{await p.goto('http://127.0.0.1:6188/rescue/studio.html?lite');await p.waitForFunction(()=>window.__rescue?.loaded);await p.evaluate(async()=>{await window.__rescue.ready;window.__rescue.setMotion(false);});
for(const [name,prompt]of Object.entries(prompts)){
 await p.locator('#prompt').fill(prompt);await p.click('#generate');await p.waitForFunction(()=>!document.querySelector('#generate').disabled);await p.evaluate(()=>window.__rescue.assetsReady());
 const report=await p.evaluate(()=>{const w=window.__rescue;return {spec:w.spec,audit:w.audit(),fulfillment:w.world.root.userData.fulfillment,vegetation:w.motion(),framed:w.world.buildings.map(b=>{const c=b.bounds.getCenter(w.camera.position.clone()).project(w.camera);return {id:b.id,inFrame:Math.abs(c.x)<1&&Math.abs(c.y)<1&&c.z>-1&&c.z<1};}),stats:w.frameStats()};});report.name=name;reports.push(report);
 const image=await p.evaluate(()=>window.__rescue.frameAt(5));await fs.writeFile(`rescue/evidence/quality/${name}.png`,Buffer.from(image.split(',')[1],'base64'));await p.screenshot({path:`rescue/evidence/quality/${name}-studio.png`});
 report.performance=await p.evaluate(()=>{const w=window.__rescue,r=w.renderer,gl=r.getContext(),times=[];for(let i=0;i<4;i++){const start=performance.now();r.render(w.scene,w.camera);gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));times.push(performance.now()-start);}return {completedFrameMs:times,...w.frameStats()};});
 if(report.spec.water!=='none'){
  await p.evaluate(()=>window.__rescue.world.root.traverse(o=>{if(['forest','undergrowth'].includes(o.name))o.visible=false;}));
  await p.evaluate(()=>{const w=window.__rescue;if(w.spec.water==='river'){w.camera.position.set(40,12,28);w.controls.target.set(0,0,0);}else{w.camera.position.set(20,8,-43);w.controls.target.set(0,0,-65);}w.camera.clearViewOffset();w.controls.update();});
  const a=await p.evaluate(()=>window.__rescue.frameAt(0)),c=await p.evaluate(()=>window.__rescue.frameAt(3));
  report.waterFramesDifferent=a!==c;for(const [i,data]of [a,c].entries())await fs.writeFile(`rescue/evidence/quality/${name}-water-${i}.png`,Buffer.from(data.split(',')[1],'base64'));
  const before=await p.evaluate(()=>{const w=window.__rescue;w.setMotion(true);return w.motion().time;});await p.waitForFunction(t=>window.__rescue.motion().time>t+.8,before);
  const liveA=await p.evaluate(()=>window.__rescue.snapshot());const mid=await p.evaluate(()=>window.__rescue.motion().time);await p.waitForFunction(t=>window.__rescue.motion().time>t+.8,mid);const liveB=await p.evaluate(()=>window.__rescue.snapshot());report.automaticWaterFramesDifferent=liveA!==liveB;await p.evaluate(()=>window.__rescue.setMotion(false));
 }
 console.log(name,JSON.stringify({buildings:report.audit.buildings,framed:report.framed.filter(x=>x.inFrame).length,audit:report.audit.ok,archetypes:report.fulfillment.archetypes,motion:report.waterFramesDifferent}));
}
}catch(e){errors.push(e.stack);console.log(e.stack);process.exitCode=1;}finally{await fs.writeFile('rescue/evidence/quality/world-review.json',JSON.stringify({errors,reports},null,2));await b.close();}
