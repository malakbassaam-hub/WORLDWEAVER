// @vitest-environment node
import {it,expect}from 'vitest';
import {createServer}from 'node:http';
import type {AddressInfo}from 'node:net';
import {createSceneHandler}from '../director-plugin';
import {readConfig}from '../../server/director/config';
import {DEFAULT_SPEC}from '../src/spec';
const prompt='A coastal village with twelve distinct houses by the sea at sunset';
const controls={title:'The twelve-home harbor',biome:'coastal',terrain:'coast',architecture:'coastal',buildings:12,landmark:false,bridge:false,water:'sea',vegetation:.7,time:'sunset',weather:'clear',layout:'harbor',palette:'pastel',unsupported:[]};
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
