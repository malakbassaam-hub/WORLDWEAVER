import fs from 'node:fs/promises';import path from 'node:path';import{spawnSync,execFileSync}from 'node:child_process';
const run=(args,options={})=>execFileSync('git',args,{encoding:'utf8',stdio:['pipe','pipe','pipe'],maxBuffer:64*1024*1024,...options});
const root=process.cwd(),target=path.resolve('release/private-lean-repo.git'),branch='release/competition-2026';if(!target.startsWith(root+path.sep))throw new Error('Release repository must remain in this workspace');
await fs.mkdir(target,{recursive:true});if(!await fs.stat(path.join(target,'HEAD')).catch(()=>null))run(['init','--bare',target]);
const common=path.resolve(run(['rev-parse','--git-common-dir']).trim());await fs.mkdir(path.join(target,'objects/info'),{recursive:true});await fs.writeFile(path.join(target,'objects/info/alternates'),path.join(common,'objects').replaceAll('\\','/')+'\n');
const exported=run(['fast-export','--no-data','--no-renames','--show-original-ids','HEAD'],{encoding:'buffer'}),chunks=[],originals=new Map(),removed=new Set();let pos=0,mark=null;
while(pos<exported.length){const end=exported.indexOf(10,pos);if(end<0)throw new Error('Truncated export');const raw=exported.subarray(pos,end+1),line=raw.toString('utf8').trimEnd();pos=end+1;
 if(line.startsWith('data ')){const n=Number(line.slice(5));if(!Number.isInteger(n)||n<0||pos+n>exported.length)throw new Error('Invalid export data block');chunks.push(raw,exported.subarray(pos,pos+n));pos+=n;continue;}
 if(line.startsWith('mark '))mark=line.slice(5);
 if(line.startsWith('original-oid ')){if(mark)originals.set(mark,line.slice(13));continue;}
 const mod=/^M \d+ [0-9a-f]+ (.+)$/.exec(line),del=/^D (.+)$/.exec(line),file=mod?.[1]??del?.[1];
 if(file&&(/^assets\/humanova\/(environments|furniture)\//.test(file)||/^rescue\/(experiments|public)\//.test(file)||/^rescue\/evidence\/.*\.(png|jpe?g|glb|zip|bin|rgb)$/i.test(file)&&file!=='rescue/evidence/quality/hdr-source.png'||file==='product/evidence/product-world.glb')){removed.add(file);continue;}
 if(line.startsWith('commit refs/')||line.startsWith('reset refs/')){chunks.push(Buffer.from(line.replace(/refs\/heads\/[^\s]+/,`refs/heads/${branch}`)+'\n'));continue;}
 chunks.push(raw);
}
const marks=path.resolve('release/private-audit/public-marks');const imported=spawnSync('git',['--git-dir='+target,'fast-import','--quiet','--export-marks='+marks],{input:Buffer.concat(chunks),encoding:'utf8',maxBuffer:4*1024*1024});if(imported.status!==0)throw new Error('Release import failed: '+imported.stderr);
const sha=run(['--git-dir='+target,'rev-parse','refs/heads/'+branch]).trim(),source=run(['rev-parse','HEAD']).trim(),mapped=new Map((await fs.readFile(marks,'utf8')).trim().split('\n').map(line=>line.split(' ')));
const kiro=['1e03dff6b7da8a58b5fcbd1ce8a1cfb86a888430','8db8771ea582adaa1341960c2274c1732926a286','9c4d0431cc5406d6ddcd69411572ffa92564480c'].map(original=>{const entry=[...originals].find(([,v])=>v===original);return{original,release:entry?mapped.get(entry[0]):null};});
const report={source,release:sha,branch,excludedLegacyModels:[...removed].sort(),reason:'Unverified legacy HUMANOVA models and redundant nonruntime engineering binary artifacts excluded. Original source branch and every artifact remain preserved locally; source history, final product screenshots, Kiro artifacts and all runtime assets are retained.',kiro,releaseCommits:Number(run(['--git-dir='+target,'rev-list','--count',branch]).trim())};
await fs.writeFile('release/evidence/publishable-history.json',JSON.stringify(report,null,2));console.log(report);
