import{chromium}from '@playwright/test';import fs from 'node:fs/promises';import path from 'node:path';
const cache=path.join(process.env.LOCALAPPDATA,'ms-playwright'),v=(await fs.readdir(cache)).filter(n=>n.startsWith('chromium_headless_shell-')).sort().reverse(),results=[];
for(const entry of [{name:'default',args:[]},{name:'d3d11',args:['--enable-gpu','--use-angle=d3d11']}]){let browser;
 try{browser=await chromium.launch({executablePath:path.join(cache,v[0],'chrome-headless-shell-win64/chrome-headless-shell.exe'),headless:true,args:entry.args,timeout:30000});const p=await browser.newPage();p.setDefaultTimeout(10000);const info=await p.evaluate(()=>{const canvas=document.createElement('canvas'),gl=canvas.getContext('webgl2');if(!gl)return {available:false};const ext=gl.getExtension('WEBGL_debug_renderer_info');return {available:true,renderer:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),vendor:ext?gl.getParameter(ext.UNMASKED_VENDOR_WEBGL):gl.getParameter(gl.VENDOR),maxTextureSize:gl.getParameter(gl.MAX_TEXTURE_SIZE)};});results.push({mode:entry.name,...info});}
 catch(e){results.push({mode:entry.name,error:e.message});}finally{if(browser)await browser.close();}
}
await fs.writeFile('rescue/evidence/quality/gpu-probe.json',JSON.stringify(results,null,2));console.log(results);
