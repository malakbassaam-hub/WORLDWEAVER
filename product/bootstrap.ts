// Keep startup recovery outside the renderer's module evaluation boundary.
export {};
type StartupWindow=Window&{__studioStartup:{state:string;started:number};__studioStartupFailure:(message:string)=>void};
const startup=window as unknown as StartupWindow;
const status=document.getElementById('statusText')!;
const recovery=document.getElementById('startupRecovery')!;
const fail=(error:unknown)=>{
 const message=error instanceof Error?error.message:String(error);
 const graphics=/webgl|context|gpu|graphics/i.test(message);
 startup.__studioStartupFailure(graphics?'3D graphics could not start. Retry with compatible graphics; this browser needs WebGL 2 and graphics acceleration.':`The Alpine studio could not start: ${message}. Please retry.`);
 console.error('WORLDWEAVER startup failed',error);
};
const phase=document.getElementById('status')!;
const observer=new MutationObserver(()=>{if(startup.__studioStartup.state==='loading'&&phase.textContent)status.textContent=`Loading Alpine studio: ${phase.textContent}`;});
observer.observe(phase,{childList:true,subtree:true,characterData:true});
window.addEventListener('unhandledrejection',event=>{if(startup.__studioStartup.state!=='ready')fail(event.reason);});
void import('./studio').then(async()=>{
 const {studio}=await import('./controller');
 studio.renderer.domElement.addEventListener('webglcontextlost',()=>startup.__studioStartupFailure('The graphics device was reset. Close other 3D tabs and retry with compatible graphics.'));
 await studio.ready;
 // Complete a real frame before declaring the startup ready.
 studio.renderer.render(studio.scene,studio.camera);
 startup.__studioStartup.state='ready';recovery.hidden=true;observer.disconnect();
 if(status.textContent?.startsWith('Loading')||status.textContent?.includes('could not')||status.textContent?.includes('taking longer'))status.textContent='Alpine studio ready. Describe your world, or open Integration for generation settings.';
}).catch(error=>{observer.disconnect();fail(error);});
