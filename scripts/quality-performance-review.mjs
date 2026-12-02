import {chromium} from '@playwright/test';
import fs from 'node:fs/promises';import path from 'node:path';
const cache=path.join(process.env.LOCALAPPDATA,'ms-playwright'),versions=(await fs.readdir(cache)).filter(n=>n.startsWith('chromium_headless_shell-')).sort().reverse();
const browser=await chromium.launch({executablePath:path.join(cache,versions[0],'chrome-headless-shell-win64/chrome-headless-shell.exe'),args:process.env.WW_BROWSER_GPU==='d3d11'?['--enable-gpu','--use-angle=d3d11']:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const report={stage:process.argv[3]||'final',errors:[],worlds:[]};
try{
 const p=await browser.newPage({viewport:{width:1440,height:900}});p.setDefaultTimeout(120000);p.on('pageerror',e=>report.errors.push(e.message));await p.goto(process.argv[2]||'http://127.0.0.1:6189/rescue/studio.html?lite');await p.waitForFunction(()=>window.__rescue?.loaded);await p.evaluate(async()=>{await window.__rescue.ready;window.__rescue.setMotion(false);});
 for(const [name,prompt]of [['alpine','An alpine village with 8 chalets, a church and a river in the morning'],['forest','A temperate forest retreat with 5 timber cabins and no river in daylight']]){
  await p.locator('#prompt').fill(prompt);await p.click('#generate');await p.waitForFunction(()=>!document.querySelector('#generate').disabled);await p.evaluate(()=>window.__rescue.assetsReady());
  const result=await p.evaluate(async()=>{const w=window.__rescue,r=w.renderer,gl=r.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info'),times=[];
   for(let i=0;i<7;i++){const start=performance.now();r.render(w.scene,w.camera);gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));if(i>1)times.push(performance.now()-start);}
   const original=r.render,stamps=[];r.render=function(...args){const result=original.apply(this,args);stamps.push(performance.now());return result;};
   let postWindowGpuFlushMs=0;const start=performance.now();try{w.setMotion(true);await new Promise(resolve=>setTimeout(resolve,6000));const flushStart=performance.now();gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));postWindowGpuFlushMs=performance.now()-flushStart;}finally{w.setMotion(false);r.render=original;}
   const elapsed=performance.now()-start,intervals=stamps.slice(1).map((t,i)=>t-stamps[i]),sorted=[...intervals].sort((a,b)=>a-b);
   const sky=w.scene.getObjectByProperty('isSky',true);return {gpu:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),spec:w.spec,cloudCoverage:sky?.material.uniforms.cloudCoverage.value,gpuCompletedFrameMs:times,animation:{measurement:'normal application render cadence for 6 seconds, GPU flushed at end; headless compositor, not display scanout',frames:stamps.length,elapsedIncludingFinalFlushMs:elapsed,postWindowGpuFlushMs,fps:1000*stamps.length/elapsed,medianIntervalMs:sorted[Math.floor(sorted.length*.5)],p95IntervalMs:sorted[Math.min(sorted.length-1,Math.floor(sorted.length*.95))]},audit:w.audit(),...w.frameStats()};
  });delete result.renderMs;report.worlds.push({name,...result});console.log(name,JSON.stringify(result));
 }
 if(report.errors.length)throw new Error(report.errors.join('; '));
}catch(e){report.errors.push(e.stack);process.exitCode=1;}finally{await fs.writeFile(`rescue/evidence/quality/performance-${report.stage}.json`,JSON.stringify(report,null,2));await browser.close();}
