import{createServer}from 'node:http';
import{createReadStream}from 'node:fs';
import{stat}from 'node:fs/promises';
import path from 'node:path';
import{fileURLToPath}from 'node:url';
import{readConfig}from './director/config';
import{createSceneHandler}from '../rescue/director-plugin';
const root=fileURLToPath(new URL('./site/',import.meta.url)),config=readConfig(process.env),handler=createSceneHandler(config);
const mime:Record<string,string>={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.svg':'image/svg+xml','.glb':'model/gltf-binary','.hdr':'application/octet-stream','.txt':'text/plain; charset=utf-8','.wasm':'application/wasm'};
const port=Number(process.env.PORT??6191);if(!Number.isInteger(port)||port<1||port>65535)throw new Error('PORT must be an integer from 1 to 65535.');
const server=createServer((req,res)=>{
 res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','same-origin');res.setHeader('X-Frame-Options','SAMEORIGIN');res.setHeader('X-Worldweaver-Release',(process.env.RENDER_GIT_COMMIT??'local').slice(0,12));
 const reply=(status:number,message:string)=>{res.statusCode=status;res.setHeader('Content-Type','application/json');res.end(JSON.stringify({ok:false,error:{message}}));};
 const next=()=>{void(async()=>{let pathname:string;try{pathname=decodeURIComponent(new URL(req.url??'/',`http://${req.headers.host??'localhost'}`).pathname);}catch{reply(400,'Invalid request path.');return;}
  if(pathname==='/api/director/health'){res.setHeader('Content-Type','application/json');res.setHeader('Cache-Control','no-store');res.end(JSON.stringify({ok:true,service:'worldweaver-director',mode:config.mode,keyConfigured:config.keyConfigured,liveReady:config.mode==='live'&&config.keyConfigured,model:config.model,limits:{minIntervalSec:config.minIntervalMs/1000,timeoutSec:config.timeoutMs/1000}}));return;}
  if(pathname.startsWith('/api/')){reply(404,'This API route is unavailable.');return;}
  if(req.method!=='GET'&&req.method!=='HEAD'){reply(405,'Use GET or HEAD for application files.');return;}
  if(pathname==='/'){res.statusCode=302;res.setHeader('Cache-Control','no-store');res.setHeader('Location','/product/studio.html');res.end();return;}
  if(pathname.split('/').some(part=>part.startsWith('.'))){reply(404,'File not found.');return;}
  const target=path.resolve(root,'.'+pathname);if(!target.startsWith(path.resolve(root)+path.sep)){reply(404,'File not found.');return;}
  let info;try{info=await stat(target);}catch{reply(404,'File not found.');return;}if(!info.isFile()){reply(404,'File not found.');return;}
  res.setHeader('Content-Type',mime[path.extname(target)]??'application/octet-stream');res.setHeader('Content-Length',info.size);res.setHeader('Cache-Control',/\/assets\/[^/]+-[\w-]+\.(js|css)$/.test(pathname)?'public,max-age=31536000,immutable':pathname.endsWith('.html')?'no-store':'public,max-age=86400');
  if(req.method==='HEAD'){res.end();return;}createReadStream(target).on('error',()=>res.destroy()).pipe(res);
 })().catch(()=>{if(!res.headersSent)reply(500,'The server could not complete this request.');else res.destroy();});};
 void handler(req,res,next).catch(()=>{if(!res.headersSent)reply(500,'The AI service could not complete this request.');else res.destroy();});
});
server.listen(port,process.env.HOST??'127.0.0.1',()=>console.log(`WORLDWEAVER production server listening on port ${port}; Gemini ${config.mode==='live'&&config.keyConfigured?'configured':'not configured (Local available)'}.`));
for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>server.close(()=>process.exit(0)));
