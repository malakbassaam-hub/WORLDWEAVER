// Run only in an owner-started server session with its existing Gemini environment.
// This script reads no key and sends one ordinary prompt through the local proxy.
const origin=process.argv[2]||'http://127.0.0.1:6188';
const health=await(await fetch(`${origin}/api/director/health`)).json();
if(!health.liveReady){console.log('BLOCKED: live Gemini is not configured in this server. No model call was made.');process.exit(2);}
const response=await fetch(`${origin}/api/director/worldgen`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({prompt:'A coastal village with 3 houses and a sea at sunset'}),signal:AbortSignal.timeout(120000)});
const data=await response.json();if(!response.ok||!data.ok)throw new Error(data.error?.message||data.message||`Director returned HTTP ${response.status}`);
const i=data.interpretation;
if(i?.biome!=='coastal'||i?.timeOfDay!=='sunset'||!i?.requirements?.some(r=>r.concept==='house'&&r.count===3))throw new Error('Live model response did not match the requested controls.');
console.log('PASS: live Gemini interpreted biome, time and house count. Complete one studio generation in Gemini mode to verify the visible result.');
