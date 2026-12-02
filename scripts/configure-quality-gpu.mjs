// One-time, idempotent addition of a native-GPU option to the existing checks.
import fs from 'node:fs/promises';
const files=['scripts/verify-rescue.mjs','scripts/quality-world-review.mjs','scripts/quality-image-review.mjs','scripts/quality-transform-review.mjs','scripts/quality-director-review.mjs','scripts/quality-forest-review.mjs','scripts/quality-water-review.mjs'];
const replacement="args:process.env.WW_BROWSER_GPU==='d3d11'?['--enable-gpu','--use-angle=d3d11']:['--use-angle=swiftshader','--enable-unsafe-swiftshader']";
for(const file of files){let source=await fs.readFile(file,'utf8');source=source.replace(/args:\['--use-angle=swiftshader','--enable-unsafe-swiftshader'(?:,'--ignore-gpu-blocklist')?\]/,replacement);if(!source.includes('WW_BROWSER_GPU'))throw new Error(`Missing launch arguments in ${file}`);await fs.writeFile(file,source);}
console.log('Checks support explicit Intel D3D11 or default software runs.');
