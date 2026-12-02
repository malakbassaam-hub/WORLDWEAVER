import type { SceneSpec } from './spec';

export interface Pad { id: string; x: number; z: number; halfX: number; halfZ: number; y: number; }
export function random(seed: number): () => number {
  let a = seed >>> 0;
  return () => { a += 0x6d2b79f5; let t = a; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
const smooth = (a: number,b: number,x: number) => {const t = Math.max(0,Math.min(1,(x-a)/(b-a))); return t*t*(3-2*t);};
export function noise(x: number,z: number,seed: number): number {
  const hash = (a: number,b: number) => {let h = Math.imul(a,374761393) ^ Math.imul(b,668265263) ^ seed; h = Math.imul(h ^ h >>> 13,1274126177); return ((h ^ h >>> 16) >>> 0)/4294967295;};
  const ix=Math.floor(x),iz=Math.floor(z),fx=smooth(0,1,x-ix),fz=smooth(0,1,z-iz);
  const a=hash(ix,iz),b=hash(ix+1,iz),c=hash(ix,iz+1),d=hash(ix+1,iz+1);
  return a+(b-a)*fx+(c-a)*fz+(a-b-c+d)*fx*fz;
}
export const riverZ = (x: number,seed: number) => 5*Math.sin(x/43+(seed%17)/9)+2*Math.sin(x/21);
export const roadZ = (x: number,side: number,seed: number) => riverZ(x,seed)+side*14;
export const WATER_Y = 0;
export function baseHeight(x: number,z: number,spec: SceneSpec): number {
  const n = (scale: number) => noise(x/scale,z/scale,spec.seed);
  const detail=(n(28)-0.5)*1.1+(n(9)-0.5)*0.25;
  if (spec.terrain==='coast') {
    const shore = z+37+7*Math.sin(x/65);
    return -3+smooth(-6,28,shore)*7+smooth(65,190,z)*28+detail;
  }
  const d=Math.abs(z-riverZ(x,spec.seed));
  const floor = spec.water==='river' ? -1.5+smooth(5.5,11,d)*4.1 : 2.6;
  // The approved HDRI provides the distant Alpine peaks. Keep local relief in
  // human scale so smooth procedural mounds do not conceal that horizon.
  const hills = smooth(65,240,Math.abs(z))*((spec.biome==='alpine'?26:18)+(n(75)-0.5)*16);
  const back = smooth(130,300,-x)*((n(62)*0.7+0.3)*(spec.biome==='alpine'?26:16));
  const rolling=spec.terrain==='hills'?(n(60)-0.5)*8*smooth(55,150,Math.hypot(x,z)):0;
  return floor+hills+back+rolling+detail;
}

/** Render vertices and all consumers use this same grid and triangle interpolation.
 * No GPU displacement and no second approximate analytic grounding function. */
export class HeightField {
  readonly radius = 320;
  readonly segments = 256;
  readonly step = this.radius*2/this.segments;
  readonly data = new Float32Array((this.segments+1)**2);
  constructor(readonly spec: SceneSpec, readonly pads: readonly Pad[]) {
    const n=this.segments;
    for(let j=0;j<=n;j++) for(let i=0;i<=n;i++) {
      const x=-this.radius+i*this.step,z=-this.radius+j*this.step;
      let y=baseHeight(x,z,spec);
      // Flatten broad paths too: coherent walkable streets beside the river.
      if (Math.abs(x)<115 && spec.terrain!=='coast') {
        for(const side of [-1,1]) {const w=1-smooth(2.1,5,Math.abs(z-roadZ(x,side,spec.seed)));y=y*(1-w)+baseHeight(x,roadZ(x,side,spec.seed),spec)*w;}
      }
      for(const p of pads) {
        const d=Math.hypot(Math.max(0,Math.abs(x-p.x)-p.halfX),Math.max(0,Math.abs(z-p.z)-p.halfZ));
        const w=1-smooth(0,7,d);y=y*(1-w)+p.y*w;
      }
      this.data[j*(n+1)+i]=y;
    }
  }
  height(x: number,z: number): number {
    if (!Number.isFinite(x)||!Number.isFinite(z)||Math.abs(x)>this.radius||Math.abs(z)>this.radius) throw new Error('Point lies outside world bounds.');
    const gx=(x+this.radius)/this.step,gz=(z+this.radius)/this.step,n=this.segments;
    const i=Math.min(n-1,Math.floor(gx)),j=Math.min(n-1,Math.floor(gz)),u=gx-i,v=gz-j;
    const a=this.data[j*(n+1)+i]!,b=this.data[j*(n+1)+i+1]!,c=this.data[(j+1)*(n+1)+i]!,d=this.data[(j+1)*(n+1)+i+1]!;
    // Grid triangles: a,c,b and b,c,d (same diagonal as buildTerrainMesh).
    return u+v<=1 ? a+(b-a)*u+(c-a)*v : d+(c-d)*(1-u)+(b-d)*(1-v);
  }
}
export function overlaps(a: Pad,b: Pad,gap=0): boolean {
  return Math.abs(a.x-b.x)<a.halfX+b.halfX+gap && Math.abs(a.z-b.z)<a.halfZ+b.halfZ+gap;
}
