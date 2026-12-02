import { chromium } from '@playwright/test';
import fs from 'node:fs/promises';
import path from 'node:path';
const cache=path.join(process.env.LOCALAPPDATA||'C:/Users/user/AppData/Local','ms-playwright');
const installed=(await fs.readdir(cache)).filter(n=>n.startsWith('chromium_headless_shell-')).sort().reverse();
const executablePath=path.join(cache,installed[0],'chrome-headless-shell-win64/chrome-headless-shell.exe');
const browser=await chromium.launch({executablePath,headless:true,timeout:20000,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
const evidence='rescue/evidence';await fs.mkdir(evidence,{recursive:true});
const page=await browser.newPage({viewport:{width:1280,height:800}});page.setDefaultTimeout(90000);
const errors=[],failed=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,500));});page.on('response',r=>{if(r.status()>=400)failed.push({status:r.status(),url:r.url()});});
try {
  await page.goto(process.argv[2]||'http://127.0.0.1:6188/rescue/studio.html?lite',{waitUntil:'domcontentloaded',timeout:45000});
  await page.waitForFunction(()=>window.__rescue?.loaded,{timeout:90000});
  await page.evaluate(()=>window.__rescue.ready);
  const snapshot=await page.evaluate(()=>window.__rescue.snapshot());
  await fs.writeFile(`${evidence}/initial-canvas.png`,Buffer.from(snapshot.split(',')[1],'base64'));
  await page.screenshot({path:`${evidence}/initial-studio.png`,timeout:90000});
  const report=await page.evaluate(()=>({spec:window.__rescue.spec,audit:window.__rescue.audit(),stats:window.__rescue.frameStats(),camera:window.__rescue.camera.position.toArray()}));
  await fs.writeFile(`${evidence}/initial-report.json`,JSON.stringify({errors,failed,...report},null,2));
  console.log(JSON.stringify({errors,failed,...report},null,2));
} catch(e){console.log('CAPTURE FAILED',e.message,await page.locator('#load-note').textContent().catch(()=>''));console.log(JSON.stringify({errors,failed}));process.exitCode=1;}
finally {await browser.close();}
