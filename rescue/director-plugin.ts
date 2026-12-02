import type {Plugin} from 'vite';
import type {IncomingMessage,ServerResponse} from 'node:http';
import {readConfig,type DirectorConfig} from '../server/director/config';
import {callGeminiWithRetry,type FetchLike} from '../server/director/gemini';
import {checkPrompt} from '../src/worldgen/interpret';
import {parseModelScene,SCENE_SCHEMA,SCENE_INSTRUCTIONS} from './scene-director';
export function createSceneHandler(config:DirectorConfig,fetchImpl:FetchLike=fetch){
 let active=false,lastAttempt=0;
 const handler=async(req:IncomingMessage,res:ServerResponse,next:()=>void)=>{
  if(req.url?.split('?')[0]!=='/api/studio/scene'){next();return;}
  res.setHeader('Content-Type','application/json; charset=utf-8');res.setHeader('Cache-Control','no-store');
  const reply=(status:number,data:unknown)=>{if(!res.destroyed){res.statusCode=status;res.end(JSON.stringify(data));}};
  const fail=(status:number,message:string)=>reply(status,{ok:false,error:{message}});
  if(req.method!=='POST'){fail(405,'Use POST.');return;}
  if(req.headers.origin&&req.headers.origin!==`http://${req.headers.host}`){fail(403,'Use the studio on this server.');return;}
  if(!req.headers['content-type']?.startsWith('application/json')){fail(415,'Send JSON.');return;}
  if(config.mode!=='live'||!config.keyConfigured){fail(503,'Gemini is unavailable: configure GEMINI_API_KEY on the server and DIRECTOR_MODE=live. Local generation remains available.');return;}
  if(active||Date.now()-lastAttempt<config.minIntervalMs){fail(429,'Gemini is busy. Wait a few seconds and try again.');return;}
  const controller=new AbortController();req.on('aborted',()=>controller.abort());res.on('close',()=>{if(!res.writableEnded)controller.abort();});
  active=true;
  try{
   let body='';for await(const chunk of req){body+=chunk;if(Buffer.byteLength(body)>16000){fail(413,'Prompt is too large.');return;}}
   const data=JSON.parse(body);if(!data||typeof data!=='object'||Object.keys(data).some(k=>k!=='prompt'))throw new Error('Send only a prompt.');
   const checked=checkPrompt(data.prompt);if(!checked.ok)throw new Error(checked.error);
   const result=await callGeminiWithRetry(config,{systemInstruction:{parts:[{text:SCENE_INSTRUCTIONS}]},contents:[{role:'user',parts:[{text:checked.prompt}]}],generationConfig:{temperature:.35,maxOutputTokens:1800,responseMimeType:'application/json',responseJsonSchema:SCENE_SCHEMA}},{fetchImpl,signal:controller.signal,onAttempt:()=>{lastAttempt=Date.now();}});
   if(!result.ok){fail(result.code==='RATE_LIMITED'?429:502,result.message);return;}
   reply(200,{ok:true,spec:parseModelScene(result.text,checked.prompt),model:config.model,attempts:result.attempts});
  }catch(error){fail(400,error instanceof Error?error.message:'Invalid scene request.');}finally{active=false;}
 };
 return handler;
}
export function sceneDirectorPlugin():Plugin{
 const handler=createSceneHandler(readConfig(process.env));
 return {name:'worldweaver-scene-director',configureServer(s){s.middlewares.use(handler);},configurePreviewServer(s){s.middlewares.use(handler);}};
}
