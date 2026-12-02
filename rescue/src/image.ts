import {validateSpec,IMAGE_PROMPT,type SceneSpec} from './spec';
export interface ReferenceImage {mimeType:'image/png'|'image/jpeg';data:string;}
/** Decode and downsize locally. No upload happens until the user weaves. */
export async function prepareReference(file:File):Promise<{image:ReferenceImage;preview:Blob}>{
 if(!['image/png','image/jpeg'].includes(file.type))throw new Error('Choose a PNG or JPEG reference image.');
 if(file.size>10*1024*1024)throw new Error('Choose a reference image smaller than 10 MB.');
 let bitmap:ImageBitmap;
 try{bitmap=await createImageBitmap(file);}catch{throw new Error('That image could not be decoded. Choose a valid PNG or JPEG.');}
 try{
  if(!bitmap.width||!bitmap.height||bitmap.width*bitmap.height>40_000_000)throw new Error('Choose an image with fewer than 40 million pixels.');
  const scale=Math.min(1,1024/Math.max(bitmap.width,bitmap.height)),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
  const context=canvas.getContext('2d');if(!context)throw new Error('Image preparation is unavailable.');context.fillStyle='#ffffff';context.fillRect(0,0,canvas.width,canvas.height);context.drawImage(bitmap,0,0,canvas.width,canvas.height);
  const preview=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('Could not prepare the reference.')),'image/jpeg',.86));
  if(preview.size>2*1024*1024)throw new Error('Prepared reference exceeds 2 MB. Choose a smaller image.');
  const data=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]!);reader.onerror=()=>reject(new Error('Could not read the reference.'));reader.readAsDataURL(preview);});
  return {image:{mimeType:'image/jpeg',data},preview};
 }finally{bitmap.close();}
}
export async function interpretReference(promptInput:string,image:ReferenceImage,signal?:AbortSignal):Promise<SceneSpec>{
 const prompt=promptInput.normalize('NFC').trim();if(prompt.length>2000)throw new Error('Keep the image instruction within 2000 characters.');
 const response=await fetch('/api/studio/image-world',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({prompt,image}),signal});
 const result=await response.json();if(!response.ok||!result.ok)throw new Error(result.error?.message??'Image-to-World is unavailable. Your current world is preserved.');
 try{const spec=validateSpec(result.spec);if(spec.source!=='gemini'||!spec.reference||spec.prompt!==(prompt||IMAGE_PROMPT))throw new Error('metadata');return spec;}catch{throw new Error('Gemini returned an invalid image-inspired specification. Your current world is preserved.');}
}
