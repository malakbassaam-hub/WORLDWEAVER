// Run only in an owner-started server session with its existing Gemini environment.
// Reads no key. One text call, or one image call when an explicit file is supplied.
import fs from 'node:fs/promises';
import path from 'node:path';
import{createHash}from 'node:crypto';
const local=new URL(process.argv[2]||'http://127.0.0.1:6189');if(local.protocol!=='http:'||!['127.0.0.1','localhost'].includes(local.hostname))throw new Error('Use the local rescue proxy URL.');
const origin=local.origin,imagePath=process.argv[3],reportURL=new URL(imagePath?'../rescue/evidence/quality/live-image-check.json':'../rescue/evidence/quality/live-text-check.json',import.meta.url),report={checkedAt:new Date().toISOString(),kind:imagePath?'live image':'live text',origin};
try{
const health=await(await fetch(`${origin}/api/director/health`,{signal:AbortSignal.timeout(10000)})).json();
if(!health.liveReady){report.result='BLOCKED';report.reason='Live Gemini is not configured. No model call was made.';await fs.writeFile(reportURL,JSON.stringify(report,null,2));console.log('BLOCKED: live Gemini is not configured in this server. No model call was made.');process.exit(2);}
const payload={prompt:'A coastal village with twelve distinct houses and a sea at sunset'};let fingerprint=null;
if(imagePath){const ext=path.extname(imagePath).toLowerCase(),mimeType=ext==='.png'?'image/png':['.jpg','.jpeg'].includes(ext)?'image/jpeg':null;if(!mimeType)throw new Error('Use a PNG or JPEG reference.');const stat=await fs.stat(imagePath);if(!stat.isFile()||stat.size>2*1024*1024)throw new Error('Use a prepared reference smaller than 2 MB.');const bytes=await fs.readFile(imagePath);payload.image={mimeType,data:bytes.toString('base64')};fingerprint=createHash('sha256').update(bytes).digest('hex');}
const response=await fetch(`${origin}${imagePath?'/api/studio/image-world':'/api/studio/scene'}`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(120000)});
const data=await response.json();if(!response.ok||!data.ok)throw new Error(data.error?.message||data.message||`Director returned HTTP ${response.status}`);
const i=data.spec;
if(i?.biome!=='coastal'||i?.terrain!=='coast'||i?.water!=='sea'||i?.time!=='sunset'||i?.buildings!==12||i?.architecture!=='coastal'||i?.source!=='gemini')throw new Error('Live model response did not match the requested controls.');
if(imagePath&&i.reference?.sha256!==fingerprint)throw new Error('The response did not preserve the uploaded reference fingerprint.');
report.result='PASS API controls only';report.spec=i;report.model=data.model;report.needsVisualVerification=true;await fs.writeFile(reportURL,JSON.stringify(report,null,2));
console.log(`PASS: live Gemini returned the expected ${imagePath?'image-inspired':'text'} coastal controls. Complete visible studio generation before claiming visual acceptance.`);
}catch(error){report.result='FAIL';report.reason=error instanceof Error?error.message:'Live check failed.';await fs.writeFile(reportURL,JSON.stringify(report,null,2));console.error('FAIL:',report.reason);process.exitCode=1;}
