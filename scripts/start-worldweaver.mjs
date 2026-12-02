// A local server process owns the credential; no key is persisted or bundled.
import {createServer} from 'vite';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
process.env.DIRECTOR_MODE=process.env.GEMINI_API_KEY?.trim()?'live':'recorded';
const server=await createServer({configFile:path.join(root,'product/vite.config.ts')});
await server.listen();
console.log('WORLDWEAVER local studio: http://127.0.0.1:6190/product/studio.html');
console.log(process.env.GEMINI_API_KEY?.trim()?'Server-side Gemini key configured. Keep this terminal open.':'Local procedural mode. Gemini is not configured. Keep this terminal open.');
for(const signal of ['SIGINT','SIGTERM'])process.once(signal,async()=>{await server.close();process.exit(0);});
