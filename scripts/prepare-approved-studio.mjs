import fs from 'node:fs/promises';import path from 'node:path';import{createHash}from 'node:crypto';
const source='C:/Users/user/WORLDWEAVER/WORLDWEAVER-URGENT-UX',records=[];
async function writeOnce(file,bytes){await fs.mkdir(path.dirname(file),{recursive:true});try{await fs.access(file);}catch{await fs.writeFile(file,bytes);}}
for(const name of ['main','buildings','pbr','batch','grass','terrain']){const bytes=await fs.readFile(path.join(source,'src/photoreal',name+'.ts'));await writeOnce(`product/approved-source/${name}.ts`,bytes);await writeOnce(`product/approved/${name}.ts`,bytes);records.push({file:name+'.ts',sha256:createHash('sha256').update(bytes).digest('hex'),source:`cd4a42d/src/photoreal/${name}.ts`});}
const html=await fs.readFile(path.join(source,'studio-product-preview.html'),'utf8');await writeOnce('product/approved-studio.html',html);await writeOnce('product/reference.html',html.replace('/src/photoreal/main.ts','/product/approved-source/main.ts'));
const start=html.indexOf('<script type="module" src="/src/photoreal/main.ts"'),end=html.lastIndexOf('</script>');if(start<0||end<start)throw new Error('Approved entry changed. Inspect before preparing.');
await writeOnce('product/studio.html',html.slice(0,start)+'<script type="module" src="/product/studio.ts"></script>'+html.slice(end+9));
await writeOnce('product/APPROVED_MANIFEST.json',JSON.stringify({checkpoint:'cd4a42d',htmlSHA256:createHash('sha256').update(html).digest('hex'),records},null,2));console.log('Approved studio preserved and copied into isolated product entry.');
