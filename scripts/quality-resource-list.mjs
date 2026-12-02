const url='https://api.github.com/repos/parrisdigital/repo-magical-kingdom/git/trees/main?recursive=1';
const r=await fetch(url,{headers:{'User-Agent':'WORLDWEAVER-resource-review'},signal:AbortSignal.timeout(30000)});if(!r.ok)throw new Error(`HTTP ${r.status}`);
const j=await r.json();for(const e of j.tree??[])if(/public\/assets\/world\/quaternius\//.test(e.path)&&/\.(glb|gltf|png|txt)$/.test(e.path))console.log(e.path,e.size);
