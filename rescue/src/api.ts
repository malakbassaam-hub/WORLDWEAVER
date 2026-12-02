export interface SceneReply{ok?:boolean;spec?:unknown;model?:string;message?:string;error?:{message?:string};}
/** Same-origin Node API. Transport, missing-route and provider errors remain
 * distinct; local generation is never relabeled as AI after a failed request. */
export async function postSceneJSON(path:string,body:unknown,signal?:AbortSignal):Promise<SceneReply>{
 let response:Response;
 try{response=await fetch(path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body),signal:signal?AbortSignal.any([signal,AbortSignal.timeout(120000)]):AbortSignal.timeout(120000)});}
 catch(error){if(signal?.aborted)throw error;if(error instanceof DOMException&&error.name==='TimeoutError')throw new Error('The AI request timed out. Your world is preserved. Try again or choose Local generation.');throw new Error('The WORLDWEAVER server could not be reached. Keep its terminal open and use the local studio URL. Your world is preserved; Local generation remains available.');}
 let result:SceneReply;try{const data:unknown=await response.json();if(!data||typeof data!=='object'||Array.isArray(data))throw new Error('Invalid API response');result=data as SceneReply;}catch{throw new Error(`The AI route is unavailable on this server (HTTP ${response.status}). Start the WORLDWEAVER Node server; a static page cannot call Gemini.`);}
 if(!response.ok||!result?.ok)throw new Error(result?.error?.message??result?.message??`AI generation failed (HTTP ${response.status}). Your current world is preserved.`);
 return result;
}
