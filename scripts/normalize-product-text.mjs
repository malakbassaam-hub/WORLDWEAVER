import fs from 'node:fs/promises';
// Recover the one UI file affected by Windows PowerShell's legacy code page.
// Correct UTF-8 text is left alone; all future reads/writes use explicit UTF-8.
const decoder=new TextDecoder('windows-1256'),reverse=new Map();for(let i=0;i<256;i++)reverse.set(decoder.decode(Uint8Array.of(i)),i);
const file='product/studio.ts',before=await fs.readFile(file,'utf8');let repaired=0;const after=before.replace(/[^\x00-\x7f]+/g,chunk=>{const bytes=[];for(const c of chunk){if(!reverse.has(c))return chunk;bytes.push(reverse.get(c));}try{const text=new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(bytes));if(text!==chunk)repaired++;return text;}catch{return chunk;}});await fs.writeFile(file,after);console.log(`Repaired ${repaired} UI text encoding sequences; source remains UTF-8.`);
