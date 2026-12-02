import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
const cache=path.join(process.env.LOCALAPPDATA||'C:/Users/user/AppData/Local','ms-playwright');
const installed=(await fs.readdir(cache)).filter(n=>n.startsWith('chromium_headless_shell-')).sort().reverse();
const browser=await chromium.launch({executablePath:path.join(cache,installed[0],'chrome-headless-shell-win64/chrome-headless-shell.exe'),headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
const page=await browser.newPage({viewport:{width:1280,height:800}});page.setDefaultTimeout(90000);
const report={checks:[],errors:[],failedResponses:[],seeds:[],performance:null,export:null};
const evidence='rescue/evidence';await fs.mkdir(evidence,{recursive:true});
page.on('pageerror',e=>report.errors.push(e.message));
page.on('response',r=>{if(r.status()>=400)report.failedResponses.push({url:r.url(),status:r.status()});});
const check=(name,value=true)=>{assert.ok(value,name);report.checks.push(name);console.log('PASS',name);};
async function capture(name,ui=false){await page.evaluate(()=>window.__rescue.assetsReady());if(ui)await page.screenshot({path:`${evidence}/${name}-studio.png`});const data=await page.evaluate(()=>window.__rescue.snapshot());await fs.writeFile(`${evidence}/${name}.png`,Buffer.from(data.split(',')[1],'base64'));}
try{
  await page.goto(process.argv[2]||'http://127.0.0.1:6188/rescue/studio.html?lite',{waitUntil:'domcontentloaded'});
  report.url=page.url();
  await page.waitForFunction(()=>window.__rescue?.loaded);await page.evaluate(()=>window.__rescue.ready);
  await page.evaluate(()=>window.__rescue.setMotion(false));
  check('initial load and foundation audit',(await page.evaluate(()=>window.__rescue.audit())).ok);
  const original=await page.evaluate(()=>window.__rescue.serialize());
  await capture('initial',true);
  await page.click('#overview');await capture('alternative-angle');
  await page.click('#street');await capture('street');
  check('camera movement changes framing',await page.evaluate(()=>window.__rescue.camera.position.y<15));
  await page.click('#walk');const before=await page.evaluate(()=>window.__rescue.camera.position.toArray());
  await page.keyboard.down('w');
  try{await page.waitForFunction(p=>{const c=window.__rescue.camera.position;return Math.hypot(c.x-p[0],c.z-p[2])>0.2;},before,{timeout:12000});}finally{await page.keyboard.up('w');}
  const after=await page.evaluate(()=>window.__rescue.camera.position.toArray());report.walk={before,after};
  check('WASD walking moves the actual camera',Math.hypot(after[0]-before[0],after[2]-before[2])>0.1);
  check('walking maintains terrain clearance',await page.evaluate(()=>{const w=window.__rescue,c=w.camera.position;return c.y>=w.world.field.height(c.x,c.z)+1.65;}));
  const lookBefore=await page.evaluate(()=>window.__rescue.camera.position.toArray());
  await page.mouse.move(600,300);await page.mouse.down();await page.mouse.move(670,320,{steps:5});await page.mouse.up();
  check('walking drag looks in place',await page.evaluate(p=>window.__rescue.camera.position.distanceTo({x:p[0],y:p[1],z:p[2]})<0.02,lookBefore));
  const bridgeStart=await page.evaluate(()=>{const w=window.__rescue,x=54;const deck=w.world.root.getObjectByName('village-footbridge');deck.updateMatrixWorld(true);const z=5*Math.sin(x/43+(w.spec.seed%17)/9)+2*Math.sin(x/21)+5;const y=w.world.walkHeight(x,z)+1.7;w.camera.position.set(x,y,z);w.controls.target.set(x,y,z-5);w.controls.update();return z;});
  await page.keyboard.down('w');try{await page.waitForFunction(z=>window.__rescue.camera.position.z<z-2,bridgeStart,{timeout:15000});}finally{await page.keyboard.up('w');}
  check('walking crosses water on actual bridge support',await page.evaluate(()=>{const w=window.__rescue,p=w.camera.position;return w.world.walkHeight(p.x,p.z)>w.world.field.height(p.x,p.z)+1&&Math.abs(p.y-w.world.walkHeight(p.x,p.z)-1.7)<0.03;}));
  await page.keyboard.press('Escape');
  const initialGeometries=await page.evaluate(()=>window.__rescue.renderer.info.memory.geometries);
  for(const seed of [0,1,2,17,42,1337,9011,65535,4294967294,4294967295]){
    const audit=await page.evaluate(async({spec,seed})=>{const w=window.__rescue,audit=w.generate({...spec,seed});await w.assetsReady();w.renderer.render(w.scene,w.camera);return {...audit,geometries:w.renderer.info.memory.geometries};},{spec:original.spec,seed});
    check(`browser regeneration and footprint audit: seed ${seed}`,audit.ok);report.seeds.push(audit);
  }
  check('GPU geometry stays bounded across rendered regenerations',report.seeds.every(s=>s.geometries<=initialGeometries+3));
  await capture('regenerated');
  await page.evaluate(d=>window.__rescue.restore(d),original);
  const terrainBefore=await page.evaluate(()=>Array.from(window.__rescue.world.field.data));
  await page.evaluate(d=>window.__rescue.restore(d),original);
  check('repeated seed reproduces terrain exactly',JSON.stringify(terrainBefore)===JSON.stringify(await page.evaluate(()=>Array.from(window.__rescue.world.field.data))));
  await page.click('#future');check('Parallel Futures changes real scene parameters',await page.evaluate(()=>window.__rescue.spec.buildings===4&&window.__rescue.spec.vegetation>0.65));
  await capture('parallel-future');
  await page.locator('#prompt').fill('A temperate forest village with 3 houses and no river');await page.click('#generate');await page.waitForFunction(()=>window.__rescue.spec.buildings===3&&window.__rescue.spec.biome==='temperate');
  check('new prompts edit a future while preserving its original',await page.locator('#return-base').isVisible());
  await page.click('#new-seed');check('new seeds retain the original future branch',await page.locator('#return-base').isVisible());
  await page.click('#return-base');
  check('original world survives the future branch',await page.evaluate(s=>JSON.stringify(window.__rescue.spec)===JSON.stringify(s),original.spec));
  await page.click('#save');check('save writes a validated browser entry',(await page.locator('#saved-count').textContent())==='1');
  await page.click('#new-seed');check('New seed rebuilds the current scene',(await page.evaluate(()=>window.__rescue.spec.seed))!==original.spec.seed);
  await page.click('#gallery');await page.locator('#world-list button').filter({hasText:'Open'}).first().click();
  check('saved world restores its complete specification',await page.evaluate(s=>JSON.stringify(window.__rescue.spec)===JSON.stringify(s),original.spec));
  await page.reload();await page.waitForFunction(()=>window.__rescue?.loaded);await page.evaluate(()=>window.__rescue.ready);
  await page.evaluate(()=>window.__rescue.setMotion(false));
  await page.click('#gallery');await page.locator('#world-list button').filter({hasText:'Open'}).first().click();
  check('saved collection survives page reload',(await page.locator('#saved-count').textContent())==='1');
  await page.click('#export');const downloadWait=page.waitForEvent('download');await page.click('#export-json');const downloaded=await downloadWait;await downloaded.saveAs(`${evidence}/roundtrip-world.json`);await page.click('#close-export');
  const json=JSON.parse(await fs.readFile(`${evidence}/roundtrip-world.json`,'utf8'));
  await page.click('#new-seed');await page.locator('#file').setInputFiles(`${evidence}/roundtrip-world.json`);await page.waitForFunction(seed=>window.__rescue.spec.seed===seed,json.spec.seed);
  check('downloaded world file reimports through UI',await page.evaluate(s=>JSON.stringify(window.__rescue.spec)===JSON.stringify(s),json.spec));
  const beforeImportGeometry=await page.evaluate(()=>window.__rescue.renderer.info.memory.geometries);
  report.export=await page.evaluate(()=>window.__rescue.inspectGLB());
  await fs.writeFile(`${evidence}/export-reimport.png`,Buffer.from(report.export.snapshot.split(',')[1],'base64'));delete report.export.snapshot;
  check('GLB exports and reimports as finite ordinary geometry',report.export.bytes>10000&&report.export.meshes>10&&report.export.invalid===0);
  check('GLB retains the world specification',report.export.metadata?.seed===original.spec.seed);
  check('reimport verification releases its GPU geometry',await page.evaluate(n=>window.__rescue.renderer.info.memory.geometries<=n+1,beforeImportGeometry));
  await page.locator('#prompt').fill('A coastal village with 6 houses and a sea at sunset');await page.click('#generate');await page.waitForFunction(()=>window.__rescue.spec.biome==='coastal');
  check('prompt changes architecture, biome, count, water and lighting',await page.evaluate(()=>{const s=window.__rescue.spec;return s.architecture==='coastal'&&s.buildings===6&&s.water==='sea'&&s.time==='sunset';}));
  check('coastal environment passes grounding checks',(await page.evaluate(()=>window.__rescue.audit())).ok);await capture('coastal',true);
  await page.locator('#prompt').fill('A temperate forest village with 4 houses, hills and no river in the morning');await page.click('#generate');await page.waitForFunction(()=>window.__rescue.spec.biome==='temperate');
  check('forest prompt changes settlement and removes river',await page.evaluate(()=>window.__rescue.spec.buildings===4&&window.__rescue.spec.water==='none'));await capture('forest',true);
  const kept=await page.evaluate(()=>JSON.stringify(window.__rescue.spec));await page.locator('#prompt').fill('A floating castle with dragons');await page.click('#generate');await page.waitForFunction(()=>document.querySelector('#status').classList.contains('error'));
  check('unsupported request preserves current world',(await page.evaluate(()=>JSON.stringify(window.__rescue.spec)))===kept);
  await page.evaluate(d=>window.__rescue.restore(d),original);
  report.performance=await page.evaluate(async()=>{const w=window.__rescue,r=w.renderer,gl=r.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info');const times=[];for(let i=0;i<8;i++){const t=performance.now();r.render(w.scene,w.camera);gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));times.push(performance.now()-t);await new Promise(resolve=>requestAnimationFrame(resolve));}return {gpu:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),timingMethod:'one-pixel synchronous readback after each frame',gpuCompletedFrameMs:times,stats:w.frameStats()};});
  check('no uncaught browser exceptions',report.errors.length===0);check('no missing required browser assets',report.failedResponses.length===0);
  check('graphics context remains live',await page.evaluate(()=>!window.__rescue.renderer.getContext().isContextLost()));
  report.result='PASS (technical browser checks; visual review recorded separately)';
}catch(e){report.result='FAIL';report.failure=e.stack;console.error(e);process.exitCode=1;}
finally{await fs.writeFile(`${evidence}/browser-verification.json`,JSON.stringify(report,null,2));await browser.close();}
