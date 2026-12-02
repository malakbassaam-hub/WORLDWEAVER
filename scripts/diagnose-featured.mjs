import{chromium}from '@playwright/test';import fs from 'node:fs/promises';import path from 'node:path';
const cache=path.join(process.env.LOCALAPPDATA,'ms-playwright'),v=(await fs.readdir(cache)).filter(n=>n.startsWith('chromium_headless_shell-')).sort().reverse();
const b=await chromium.launch({executablePath:path.join(cache,v[0],'chrome-headless-shell-win64/chrome-headless-shell.exe'),args:['--enable-gpu','--use-angle=d3d11']});
try{
 const p=await b.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});p.setDefaultTimeout(45000);
 p.on('pageerror',e=>console.log('PAGE ERROR',e.message));p.on('response',r=>{if(r.status()>=400)console.log('HTTP ERROR',r.status(),r.url());});
 await p.goto('http://127.0.0.1:6190/product/featured.html?world=adaptive',{waitUntil:'domcontentloaded'});await p.waitForFunction(()=>window.__featured?.ready);await p.waitForTimeout(2000);
 console.log(await p.evaluate(()=>{const f=window.__featured,r=f.renderer;return{camera:r.getCameraState(),walking:r.isWalking(),bounds:r.getSceneBounds(),assets:f.assets,walkStart:r.interiorWalkStart,room:f.world.entities[f.world.order[0]].components.transform};}));await p.screenshot({path:'product/evidence/adaptive-diagnostic.png'});
}finally{await b.close();}
