// Run only in an owner-started server session with its existing Gemini environment.
// This script reads no key and sends one ordinary prompt through the local proxy.
const origin=process.argv[2]||'http://127.0.0.1:6188';
const health=await(await fetch(`${origin}/api/director/health`)).json();
if(!health.liveReady){console.log('BLOCKED: live Gemini is not configured in this server. No model call was made.');process.exit(2);}
const response=await fetch(`${origin}/api/studio/scene`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({prompt:'A coastal village with twelve distinct houses and a sea at sunset'}),signal:AbortSignal.timeout(120000)});
const data=await response.json();if(!response.ok||!data.ok)throw new Error(data.error?.message||data.message||`Director returned HTTP ${response.status}`);
const i=data.spec;
if(i?.biome!=='coastal'||i?.time!=='sunset'||i?.buildings!==12||i?.architecture!=='coastal')throw new Error('Live model response did not match the requested controls.');
console.log('PASS: live Gemini directed the native twelve-home coastal specification. Complete one studio generation in Gemini mode to verify the visible result.');
