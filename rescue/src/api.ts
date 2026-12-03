export interface SceneReply{ok?:boolean;spec?:unknown;model?:string;message?:string;error?:{message?:string;code?:string;retryAfterMs?:number};}
function wait(ms:number,signal:AbortSignal){return new Promise<void>((resolve,reject)=>{if(signal.aborted){reject(signal.reason);return;}const timer=setTimeout(done,ms);function done(){signal.removeEventListener('abort',cancel);resolve();}function cancel(){clearTimeout(timer);signal.removeEventListener('abort',cancel);reject(signal.reason);}signal.addEventListener('abort',cancel,{once:true});});}
/** Same-origin API with bounded temporary-busy recovery. No automatic relabeling
 * of Local or recorded output as Gemini. A failed request never mutates a world. */
export async function postSceneJSON(path:string,body:unknown,signal?:AbortSignal):Promise<SceneReply>{
 const deadline=AbortSignal.timeout(120000),combined=signal?AbortSignal.any([signal,deadline]):deadline;
 for(let attempt=1;attempt<=3;attempt++){
  let response:Response;
  try{response=await fetch(path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body),signal:combined});}
  catch(error){if(signal?.aborted)throw error;if(deadline.aborted)throw new Error('The AI request timed out. Your world and reference are preserved. Retry Gemini or choose Local generation.');throw new Error('The WORLDWEAVER server could not be reached. Keep its terminal open and use the local studio URL. Your current world is preserved.');}
  let result:SceneReply;try{const data:unknown=await response.json();if(!data||typeof data!=='object'||Array.isArray(data))throw new Error('Invalid API response');result=data as SceneReply;}catch{throw new Error(`The AI route is unavailable on this server (HTTP ${response.status}). Start the WORLDWEAVER Node server; a static page cannot call Gemini.`);}
  if(response.status===429&&result.error?.code==='BUSY'&&attempt<3){await wait(Math.max(500,Math.min(10000,result.error.retryAfterMs??5000)),combined);continue;}
  if(!response.ok||!result.ok)throw new Error(result.error?.message??result.message??`AI generation failed (HTTP ${response.status}). Your current world is preserved.`);
  return result;
 }
 throw new Error('Gemini is still busy after three attempts. Your world and reference are preserved. Try again shortly or explicitly choose Local generation.');
}
