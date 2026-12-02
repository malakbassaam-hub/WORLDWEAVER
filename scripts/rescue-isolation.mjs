import { chromium } from '@playwright/test';
import fs from 'node:fs/promises';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
execFileSync(process.execPath,['scripts/prepare-rescue-reference.mjs'],{stdio:'inherit'});
const cache=path.join(process.env.LOCALAPPDATA||'C:/Users/user/AppData/Local','ms-playwright');
const installed=(await fs.readdir(cache)).filter(n=>n.startsWith('chromium_headless_shell-')).sort().reverse();
const browser=await chromium.launch({executablePath:path.join(cache,installed[0],'chrome-headless-shell-win64/chrome-headless-shell.exe'),headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const requested=process.argv.slice(2).length?process.argv.slice(2):['flat','terrain','standard','pipeline','approved'];
let results=[];try{results=JSON.parse(await fs.readFile('rescue/evidence/isolation-report.json','utf8')).filter(r=>!requested.includes(r.test));}catch{}
try{
  for(const test of requested){
    const p=await browser.newPage({viewport:{width:960,height:600},reducedMotion:'reduce'});p.setDefaultTimeout(45000);
    const errors=[];p.on('pageerror',e=>errors.push(e.message));
    try{
      const approved=test==='approved';
      if(approved)await p.addInitScript(()=>{window.__noLoop=true;});
      await p.goto(approved?'http://127.0.0.1:6188/rescue/approved-reference.html?density=0.03':`http://127.0.0.1:6180/isolation.html?case=${test}`,{waitUntil:'domcontentloaded',timeout:45000});
      let diagnostics;
      if(approved){await p.waitForFunction(()=>window.__photoreal?.ready,{timeout:90000});await p.waitForTimeout(8000);diagnostics=await p.evaluate(()=>{window.__photoreal.pauseCinematic();window.__photoreal.views.opening();return {ready:window.__photoreal.ready,info:window.__photoreal.info()};});}
      else{await p.waitForFunction(()=>window.__isolation);diagnostics=await p.evaluate(()=>window.__isolation.ready);}
      const data=await p.evaluate(which=>which?window.__photoreal.snapshot():window.__isolation.snapshot(),approved);
      if(approved)diagnostics=await p.evaluate(()=>({ready:window.__photoreal.ready,info:window.__photoreal.info()}));
      await fs.writeFile(`rescue/evidence/isolation-${test}.png`,Buffer.from(data.split(',')[1],'base64'));
      results.push({test,diagnostics,errors,result:'captured; requires visual inspection'});console.log('CAPTURED',test,JSON.stringify(diagnostics));
    }catch(e){results.push({test,errors,result:'BLOCKED',message:e.message});console.log('BLOCKED',test,e.message);}
    finally{await p.close();await fs.writeFile('rescue/evidence/isolation-report.json',JSON.stringify(results,null,2));}
  }
}finally{await browser.close();}
