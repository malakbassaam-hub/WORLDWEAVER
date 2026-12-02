// @vitest-environment node
import {it,expect}from 'vitest';
import {createServer}from 'node:http';
import type {AddressInfo}from 'node:net';
import {createSceneHandler}from '../director-plugin';
import {readConfig}from '../../server/director/config';
import {DEFAULT_SPEC}from '../src/spec';
import {createHash}from 'node:crypto';
const prompt='A coastal village with twelve distinct houses by the sea at sunset';
const controls={title:'The twelve-home harbor',biome:'coastal',terrain:'coast',architecture:'coastal',buildings:12,landmark:false,bridge:false,water:'sea',vegetation:.7,time:'sunset',weather:'clear',layout:'harbor',palette:'pastel',gardens:'natural',unsupported:[]};
it('runs the real HTTP scene proxy through a recorded upstream response without exposing the server credential',async()=>{
 const config=readConfig({GEMINI_API_KEY:'test-only-server-credential',DIRECTOR_MODE:'live'},{minIntervalMs:0});let upstreamCalls=0;
 const handler=createSceneHandler(config,async(url,init)=>{
  upstreamCalls++;expect(url).not.toContain('credential');expect(init.headers['x-goog-api-key']).toBe('test-only-server-credential');
  const body=JSON.parse(init.body);expect(body.generationConfig.responseMimeType).toBe('application/json');expect(body.generationConfig.responseJsonSchema.additionalProperties).toBe(false);expect(body.contents[0].parts[0].text).toBe(prompt);
  return {ok:true,status:200,headers:{get:()=>null},text:async()=>JSON.stringify({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify(controls)}]}}]})};
 });
 const server=createServer((req,res)=>void handler(req,res,()=>{res.statusCode=404;res.end();}));await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));
 const url=`http://127.0.0.1:${(server.address()as AddressInfo).port}/api/studio/scene`;
 try{
  const response=await fetch(url,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({prompt})}),text=await response.text(),result=JSON.parse(text);
  const {unsupported,...expected}=controls;expect(response.status).toBe(200);expect(result.spec).toMatchObject({...expected,source:'gemini',prompt});expect(result.spec).not.toHaveProperty('unsupported');expect(text).not.toContain('credential');expect(upstreamCalls).toBe(1);
  const forbidden=await fetch(url,{method:'POST',headers:{'content-type':'application/json',origin:'https://unrelated.example'},body:JSON.stringify({prompt})});expect(forbidden.status).toBe(403);expect(upstreamCalls).toBe(1);
  const oversized=await fetch(url,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({prompt:'x'.repeat(17000)})});expect(oversized.status).toBe(413);expect(upstreamCalls).toBe(1);
 }finally{await new Promise<void>((resolve,reject)=>server.close(e=>e?reject(e):resolve()));}
});
it('never fabricates a Gemini success without credentials',async()=>{
 const handler=createSceneHandler(readConfig({}));const server=createServer((req,res)=>void handler(req,res,()=>res.end()));await new Promise<void>(r=>server.listen(0,'127.0.0.1',r));
 try{const response=await fetch(`http://127.0.0.1:${(server.address()as AddressInfo).port}/api/studio/scene`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({prompt:DEFAULT_SPEC.prompt})});expect(response.status).toBe(503);expect(await response.text()).toContain('Local generation remains available');}finally{await new Promise<void>(r=>server.close(()=>r()));}
});
it('sends a real inline image to the recorded upstream and persists only its verified fingerprint',async()=>{
 const png='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==';let calls=0;
 const handler=createSceneHandler(readConfig({GEMINI_API_KEY:'fake-image-test',DIRECTOR_MODE:'live'},{minIntervalMs:0}),async(_url,init)=>{
  calls++;const body=JSON.parse(init.body);expect(body.contents[0].parts[1].inlineData).toEqual({mimeType:'image/png',data:png});expect(body.systemInstruction.parts[0].text).toContain('INSPIRED BY');
  return {ok:true,status:200,headers:{get:()=>null},text:async()=>JSON.stringify({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify(controls)}]}}]})};
 });
 const server=createServer((req,res)=>void handler(req,res,()=>res.end()));await new Promise<void>(r=>server.listen(0,'127.0.0.1',r));const url=`http://127.0.0.1:${(server.address()as AddressInfo).port}/api/studio/image-world`;
 try{
  const response=await fetch(url,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({prompt,image:{mimeType:'image/png',data:png}})}),result=await response.json();
  expect(response.status).toBe(200);expect(result.spec.reference).toEqual({mimeType:'image/png',sha256:createHash('sha256').update(Buffer.from(png,'base64')).digest('hex')});expect(result.spec.buildings).toBe(12);expect(result.spec.warnings[0]).toContain('not an exact reconstruction');expect(JSON.stringify(result)).not.toContain(png);expect(calls).toBe(1);
  const spoof=await fetch(url,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({image:{mimeType:'image/jpeg',data:png}})});expect(spoof.status).toBe(400);expect(calls).toBe(1);
  const malformed=await fetch(url,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({image:{mimeType:'image/png',data:'not base64'}})});expect(malformed.status).toBe(400);expect(calls).toBe(1);
  const noInstruction=await fetch(url,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({image:{mimeType:'image/png',data:png}})});expect(noInstruction.status).toBe(200);expect((await noInstruction.json()).spec.prompt).toBe('A world inspired by the reference image');expect(calls).toBe(2);
 }finally{await new Promise<void>(r=>server.close(()=>r()));}
});
it('uses a bounded model patch and preserves all unspecified current-world controls',async()=>{
 const handler=createSceneHandler(readConfig({GEMINI_API_KEY:'fake-patch-test',DIRECTOR_MODE:'live'},{minIntervalMs:0}),async(_url,init)=>{
  const body=JSON.parse(init.body),request=JSON.parse(body.contents[0].parts[0].text);expect(request.current.buildings).toBe(8);expect(request.current.seed).toBeUndefined();expect(request.instruction).toBe('At night');expect(body.generationConfig.responseJsonSchema.properties.changes.additionalProperties).toBe(false);
  return {ok:true,status:200,headers:{get:()=>null},text:async()=>JSON.stringify({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify({changes:{time:'night'},unsupported:[]})}]}}]})};
 });
 const server=createServer((req,res)=>void handler(req,res,()=>res.end()));await new Promise<void>(r=>server.listen(0,'127.0.0.1',r));
 try{const response=await fetch(`http://127.0.0.1:${(server.address()as AddressInfo).port}/api/studio/transform`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({prompt:'At night',current:DEFAULT_SPEC})}),result=await response.json();expect(response.status).toBe(200);expect(result.spec).toMatchObject({time:'night',seed:DEFAULT_SPEC.seed,buildings:8,architecture:DEFAULT_SPEC.architecture,water:'river',source:'gemini'});}finally{await new Promise<void>(r=>server.close(()=>r()));}
});
