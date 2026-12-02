import{inflateSync}from 'node:zlib';
/** Decode the noninterlaced 8-bit RGB/RGBA PNGs produced by Chromium. This is
 * only a lossless acceptance comparator; it never changes product images. */
export function pngPixels(bytes){let width,height,channels;const compressed=[];for(let p=8;p<bytes.length;){const n=bytes.readUInt32BE(p),type=bytes.toString('ascii',p+4,p+8),data=bytes.subarray(p+8,p+8+n);if(type==='IHDR'){width=data.readUInt32BE(0);height=data.readUInt32BE(4);if(data[8]!==8||data[12]!==0)throw new Error('Unsupported PNG format');channels=data[9]===6?4:data[9]===2?3:0;if(!channels)throw new Error('Unsupported PNG color type');}if(type==='IDAT')compressed.push(data);p+=12+n;}
 const raw=inflateSync(Buffer.concat(compressed)),stride=width*channels,pixels=Buffer.alloc(height*stride);let source=0;
 const paeth=(a,b,c)=>{const p=a+b-c,pa=Math.abs(p-a),pb=Math.abs(p-b),pc=Math.abs(p-c);return pa<=pb&&pa<=pc?a:pb<=pc?b:c;};
 for(let y=0;y<height;y++){const filter=raw[source++];for(let x=0;x<stride;x++){const i=y*stride+x,a=x>=channels?pixels[i-channels]:0,b=y?pixels[i-stride]:0,c=y&&x>=channels?pixels[i-stride-channels]:0,v=raw[source++];pixels[i]=(v+(filter===0?0:filter===1?a:filter===2?b:filter===3?Math.floor((a+b)/2):filter===4?paeth(a,b,c):NaN))&255;}if(filter>4)throw new Error('Invalid PNG filter');}
 return{width,height,channels,pixels};
}
export function comparePNG(a,b){const x=pngPixels(a),y=pngPixels(b);if(x.width!==y.width||x.height!==y.height)throw new Error('PNG dimensions differ');let changedPixels=0,totalDelta=0,maxDelta=0;for(let p=0;p<x.width*x.height;p++){let changed=false;for(let c=0;c<3;c++){const d=Math.abs(x.pixels[p*x.channels+c]-y.pixels[p*y.channels+c]);if(d)changed=true;totalDelta+=d;maxDelta=Math.max(maxDelta,d);}if(changed)changedPixels++;}return{width:x.width,height:x.height,changedPixels,totalPixels:x.width*x.height,meanChannelDelta:totalDelta/(x.width*x.height*3),maxChannelDelta:maxDelta};}
