import fs from 'node:fs/promises';import path from 'node:path';import{createHash}from 'node:crypto';import{execFileSync}from 'node:child_process';import{build}from 'vite';
const root=process.cwd(),out=path.resolve('dist-product/site');if(!out.startsWith(root+path.sep))throw new Error('Build output must remain in this workspace.');
const assets=JSON.parse(await fs.readFile('product/RUNTIME_ASSETS.json','utf8'));for(const item of assets){const bytes=await fs.readFile(item.source);if(createHash('sha256').update(bytes).digest('hex')!==item.sha256)throw new Error('Runtime asset hash mismatch: '+item.source);}
for(const config of ['product/tsconfig.json','server/tsconfig.json'])execFileSync(process.execPath,['--max-old-space-size=1024','node_modules/typescript/bin/tsc','--noEmit','-p',config],{stdio:'inherit'});
await build({configFile:'product/vite.config.ts'});
for(const item of assets){const target=path.resolve(out,item.file);if(!target.startsWith(out+path.sep))throw new Error('Invalid packaged asset path.');await fs.mkdir(path.dirname(target),{recursive:true});await fs.copyFile(item.source,target);}
await fs.copyFile('LICENSE',path.join(out,'LICENSE'));await fs.writeFile(path.join(out,'ASSET_MANIFEST.json'),JSON.stringify(assets.map(({source,...item})=>item),null,2));
await build({configFile:false,build:{ssr:'server/product.ts',outDir:'dist-product',emptyOutDir:false,target:'node24',sourcemap:false,rollupOptions:{output:{entryFileNames:'server.mjs'}}}});
console.log(`Production application and standalone Node server built. ${assets.length} licensed assets. Start: node dist-product/server.mjs`);
