import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildChalet, buildChurch } from '../../src/photoreal/buildings';
import { pbr, metricBox } from '../../src/photoreal/pbr';
import { HeightField, baseHeight, overlaps, random, roadZ, riverZ, WATER_Y, type Pad } from './terrain-core';
import { validateSpec, type SceneSpec } from './spec';
import {catalogBuilding} from './architecture';
import{buildCastle}from './castle';
const isLandmark=(kind:string)=>kind==='church'||kind==='castle';
import {addWaterDepth,waterMaterial} from './water';

export interface PlacedBuilding { id: string; kind: string; object: THREE.Group; pad: Pad; bounds: THREE.Box3; }
export interface World {
  root: THREE.Group; field: HeightField; buildings: PlacedBuilding[]; spec: SceneSpec;
  terrain: THREE.Mesh; paths: THREE.Vector3[][]; dispose(): void;
  walkHeight(x:number,z:number):number;
}
const props = {planter:null,flower:null};
const materials = new Map<string,THREE.MeshStandardMaterial>();
function material(name: string,color: number) {
  let m=materials.get(name); if(!m){m=new THREE.MeshStandardMaterial({name,color,roughness:0.9});materials.set(name,m);}return m;
}
function part(root: THREE.Object3D,w: number,h: number,d: number,x: number,y: number,z: number,mat: THREE.Material) {
  const m=new THREE.Mesh(metricBox(w,h,d),mat);m.position.set(x,y,z);m.castShadow=m.receiveShadow=true;root.add(m);return m;
}
/** Courtyard architecture: portico, open terrace, tiled hip roof, shutters and colonnade.
 * Distinct massing from the approved timber chalet, using the same metric PBR assets. */
function courtyard(seed: number): THREE.Group {
  const g=new THREE.Group();g.userData.kind='courtyard';const r=random(seed);
  const plaster=surface('villa-plaster','white_plaster_02',2.4,0xf9e8ce),stone=surface('villa-stone','rustic_stone_wall',2,0xcbbba3),roof=surface('villa-roof','clay_roof_tiles_02',1.5,0xc08061),wood=surface('villa-shutter','brown_planks_05',1,0x477e7b);
  const w=9+r()*2,d=8+r()*2;
  part(g,w+0.6,2.7,d+0.6,0,-0.65,0,stone);
  part(g,w,6,d,0,3.6,0,plaster);
  // Four-sided tiled roof with real overhang and ridge.
  const roofGeo=new THREE.CylinderGeometry(0.15,1,1,4,1,false);roofGeo.rotateY(Math.PI/4);roofGeo.scale((w+2)/Math.SQRT2,2.6,(d+2)/Math.SQRT2);
  const roofPos=roofGeo.getAttribute('position'),roofUv=roofGeo.getAttribute('uv');for(let i=0;i<roofPos.count;i++)roofUv.setXY(i,roofPos.getX(i),roofPos.getZ(i));
  const cap=new THREE.Mesh(roofGeo,roof);cap.position.y=7.9;cap.castShadow=true;g.add(cap);
  part(g,w+0.7,0.25,2.9,0,3.5,d/2+1.3,stone);
  part(g,w+0.7,0.18,3,0,6.2,d/2+1.3,roof);
  for(const x of [-w/2+0.3,0,w/2-0.3]) {
    const c=new THREE.Mesh(new THREE.CylinderGeometry(0.16,0.22,5.7,10),plaster);c.position.set(x,3.1,d/2+2.5);c.castShadow=true;g.add(c);
    part(g,0.65,0.2,0.65,x,0.45,d/2+2.5,stone);
  }
  const glass=material('villa-glass',0x25424a);
  for(const side of [-1,1]) for(const x of [-w*0.29,w*0.29]) for(const y of [2,5]) {
    const z=side*(d/2+0.025);
    part(g,1.2,1.7,0.09,x,y,z,glass);
    for(const s of [-1,1]) part(g,0.6,1.85,0.1,x+s*0.92,y,z+side*0.08,wood);
    part(g,1.6,0.13,0.25,x,y-0.94,z,plaster);
  }
  part(g,1.6,2.5,0.15,0,1.8,d/2+0.08,wood);
  part(g,w+0.5,0.22,d+0.5,0,6.55,0,plaster);
  for(const sx of [-1,1])for(const sz of [-1,1])for(let y=1;y<6;y+=0.5)part(g,0.38,0.23,0.38,sx*(w/2-0.08),y,sz*(d/2-0.08),stone);
  for(let i=0;i<3;i++)part(g,2.5+i*0.5,0.18,0.5,0,0.25-i*0.18,d/2+3+i*0.5,stone);
  return g;
}
function surface(key: string,id: string,tile: number,color: number) {
  let m=materials.get(key);if(!m){m=pbr(id,{tile,color,roughness:0.92});materials.set(key,m);}return m;
}

/** Merge owned static geometry, then dispose inputs. Shared PBR materials survive regeneration. */
export function batch(root: THREE.Group) {
  root.updateMatrixWorld(true);const inverse=root.matrixWorld.clone().invert();
  const lists=new Map<THREE.Material,THREE.BufferGeometry[]>(), originals=new Set<THREE.BufferGeometry>();
  root.traverse(o=>{const m=o as THREE.Mesh;if(!m.isMesh)return;if(Array.isArray(m.material))throw new Error('Unexpected architecture material array.');
    originals.add(m.geometry);let g=m.geometry.clone();g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverse,m.matrixWorld));
    if(g.index){const non=g.toNonIndexed();g.dispose();g=non;}
    for(const key of Object.keys(g.attributes))if(!['position','normal','uv','waterDepth'].includes(key))g.deleteAttribute(key);
    if(!g.getAttribute('normal'))g.computeVertexNormals();
    const list=lists.get(m.material)??[];list.push(g);lists.set(m.material,list);
  });root.clear();
  for(const [mat,geos]of lists){const geo=mergeGeometries(geos,false);geos.forEach(g=>g.dispose());if(!geo)throw new Error('Architecture geometry merge failed.');geo.computeBoundingSphere();const m=new THREE.Mesh(geo,mat);m.castShadow=m.receiveShadow=true;m.name=mat.name||mat.type;root.add(m);}
  originals.forEach(g=>g.dispose());
}

function footprint(root: THREE.Group) {
  root.updateMatrixWorld(true);let box=new THREE.Box3().setFromObject(root);const c=box.getCenter(new THREE.Vector3());
  // Church origin is at its tower, rather than at the footprint centre.
  for(const child of root.children){child.position.x-=c.x;child.position.z-=c.z;}
  root.updateMatrixWorld(true);box=new THREE.Box3().setFromObject(root);
  return {halfX:(box.max.x-box.min.x)/2,halfZ:(box.max.z-box.min.z)/2};
}
export function buildWorld(input: SceneSpec): World {
  const spec=validateSpec(input),root=new THREE.Group();root.name='WORLDWEAVER';root.userData.spec=spec;
  const buildings: PlacedBuilding[]=[],pads: Pad[]=[],r=random(spec.seed);
  // Slot spacing is derived from the actual architecture bounds, not guessed house sizes.
  const kinds:string[]=Array.from({length:spec.buildings},()=>spec.architecture);
  if(spec.landmark)kinds.push(spec.landmarkStyle);
  const pending=kinds.map((kind,i)=>{
    const object=kind==='castle'?buildCastle(spec):kind==='church'?buildChurch():catalogBuilding(spec,i,courtyard)??buildChalet({width:7+r()*3,depth:6+r()*3,floors:r()>0.88?3:2,roof:r()>0.5?'roofRed':'roofGrey',shutter:r()>0.5?'shutterRed':'shutterGreen',balconies:r()>0.35,seed:spec.seed+i},props);
    if(kind!=='castle')batch(object);return {object,kind,measure:footprint(object),id:`building-${i}`};
  });
  // Two streets along the river; coastal settlement faces its waterfront.
  const rowCounts=[0,0],rowWidths=[0,0];pending.forEach((b,i)=>{if(!isLandmark(b.kind)){rowCounts[i%2]!++;rowWidths[i%2]!+=b.measure.halfX*2;}});
  const spacing=spec.layout==='estate'?Math.max(12,Math.min(24,...rowCounts.map((count,i)=>count?(290-rowWidths[i]!)/count:24))):16;
  const rowSizes=[0,0];pending.forEach((b,i)=>{if(!isLandmark(b.kind))rowSizes[i%2]!+=b.measure.halfX*2+spacing;});
  const cursors=rowSizes.map(w=>-w/2);
  const rejections:{id:string;reason:string}[]=[];
  for(let i=0;i<pending.length;i++) {
    const b=pending[i]!,sideIndex=i%2,side=sideIndex===0?1:-1;
    let chosen: Pad|null=null;
    for(let attempt=0;attempt<40;attempt++) {
      const coastal=spec.terrain==='coast',row=Math.floor(i/4),column=i%4;
      const x=isLandmark(b.kind)?(b.kind==='castle'?0:-112):coastal?(column-1.5)*36:cursors[sideIndex]!+b.measure.halfX+spacing/2;
      const z=isLandmark(b.kind)?(b.kind==='castle'?110:coastal?105:-57):coastal?12+row*36+3*Math.sin(x/50):roadZ(x,side,spec.seed)+side*(b.measure.halfZ+7+(spec.layout==='woodland'?4+4*Math.sin(x/31):spec.layout==='estate'?7:0));
      const pad:Pad={id:b.id,x,z,halfX:b.measure.halfX+5,halfZ:b.measure.halfZ+5,y:baseHeight(x,z,spec)};
      if(!isLandmark(b.kind)&&!coastal)cursors[sideIndex]=x+b.measure.halfX+spacing/2;
      if(x+pad.halfX>160){rejections.push({id:b.id,reason:'world bounds'});break;}
      if(pad.y<1.2 || pads.some(p=>overlaps(p,pad,2))){rejections.push({id:b.id,reason:pad.y<1.2?'water':'pad overlap'});if(coastal)break;continue;}
      chosen=pad;break;
    }
    if(!chosen){disposeGeometry(b.object);throw new Error('The requested settlement does not fit safely. Reduce the building count.');}
    pads.push(chosen);b.object.position.set(chosen.x,chosen.y,chosen.z);
    if(spec.terrain==='coast'||!isLandmark(b.kind)&&side>0)b.object.rotation.y=Math.PI;
    b.object.name=b.id;b.object.userData.kind=b.kind;b.object.updateMatrixWorld(true);
    const bounds=new THREE.Box3().setFromObject(b.object);root.add(b.object);
    buildings.push({id:b.id,kind:b.kind,object:b.object,pad:chosen,bounds});
  }
  const field=new HeightField(spec,pads),terrain=terrainMesh(field);root.add(terrain);
  root.userData.fulfillment={requestedHomes:spec.buildings,instantiatedHomes:buildings.filter(b=>!isLandmark(b.kind)).length,rejectedAttempts:rejections,archetypes:buildings.map(b=>b.object.userData.archetype??b.kind)};
  const paths:THREE.Vector3[][]=[],walkSurfaces:THREE.Box3[]=[];
  if(spec.water==='river') {
    root.add(riverMesh(field));
    for(const side of [-1,1]) {
      const line=Array.from({length:111},(_,i)=>{const x=-112+i*2;const z=roadZ(x,side,spec.seed);return new THREE.Vector3(x,field.height(x,z)+0.055,z);});
      paths.push(line);root.add(pathMesh(line,2.4,field));
    }
    // A low timber bridge on measured abutments, with deck above the entire span.
    if(spec.bridge){
    const x=54,z=riverZ(x,spec.seed),bridge=new THREE.Group();bridge.name='village-footbridge';
    const deckY=Math.max(field.height(x,z-14),field.height(x,z+14))+0.15;
    const wood=surface('bridge-wood','brown_planks_05',2,0xc2aa87);
    const deck=part(bridge,3.2,0.3,28,x,deckY,z,wood);bridge.updateMatrixWorld(true);walkSurfaces.push(new THREE.Box3().setFromObject(deck));
    for(const s of [-1,1])for(let j=-13;j<=13;j+=2){part(bridge,0.14,1.15,0.14,x+s*1.5,deckY+0.65,z+j,wood);}
    for(const s of [-1,1])part(bridge,0.16,0.12,28,x+s*1.5,deckY+1.2,z,wood);
    batch(bridge);root.add(bridge);
    }
  } else {
    const streets=spec.terrain==='coast'?Array.from({length:Math.max(1,Math.ceil(spec.buildings/4))},(_,i)=>-2+i*36):[0];
    const extent=spec.terrain==='coast'?90:Math.max(90,...buildings.map(b=>Math.abs(b.pad.x)+8)),steps=Math.ceil(extent);
    for(const street of streets){const line=Array.from({length:steps+1},(_,i)=>{const x=-extent+i*extent*2/steps,zz=street+3*Math.sin(x/(spec.terrain==='coast'?50:55));return new THREE.Vector3(x,field.height(x,zz)+.06,zz);});paths.push(line);root.add(pathMesh(line,spec.gardens==='landscaped'?4.2:street===streets[0]?3.1:2.4,field));}
    if(spec.terrain==='coast'&&streets.length>1)for(const x of [-86,86]){const line=Array.from({length:45},(_,i)=>{const zz=-2+3*Math.sin(x/50)+i*(streets[streets.length-1]!+2)/44;return new THREE.Vector3(x,field.height(x,zz)+.07,zz);});paths.push(line);root.add(pathMesh(line,2,field));}
    if(spec.terrain==='coast'&&spec.buildings>0){
      const shore=(x:number)=>-23-7*Math.sin(x/65),line=Array.from({length:91},(_,i)=>{const x=-90+i*2,z=shore(x);return new THREE.Vector3(x,field.height(x,z)+.08,z);});paths.push(line);root.add(pathMesh(line,2.4,field,true));
      for(const x of [-86,86]){const start=-2+3*Math.sin(x/50),line=Array.from({length:25},(_,i)=>{const z=start+(shore(x)-start)*i/24;return new THREE.Vector3(x,field.height(x,z)+.08,z);});paths.push(line);root.add(pathMesh(line,1.5,field));}
    }
    if(spec.water==='sea'){const g=new THREE.PlaneGeometry(1800,1800,144,144);g.rotateX(-Math.PI/2);g.translate(0,0,-750);addWaterDepth(g,field);const sea=new THREE.Mesh(g,waterMaterial(true));sea.name='sea';sea.receiveShadow=true;root.add(sea);}
  }
  // Front doors connect to the street rather than being scattered across terrain.
  for(const b of buildings){const dir=spec.terrain==='coast'?-1:b.pad.z>riverZ(b.pad.x,spec.seed)?-1:1;
    const row=Number(b.id.split('-')[1])/4;
    const startZ=b.pad.z+dir*(b.pad.halfZ-4),endZ=spec.terrain==='coast'?-2+Math.min(Math.floor(row),Math.max(0,Math.ceil(spec.buildings/4)-1))*36+3*Math.sin(b.pad.x/50):spec.water==='river'?roadZ(b.pad.x,-dir,spec.seed):3*Math.sin(b.pad.x/55);
    const line=Array.from({length:20},(_,i)=>{const t=i/19,z=startZ+(endZ-startZ)*t,x=b.pad.x+(spec.gardens==='landscaped'?Math.sin(t*Math.PI)*3:0);return new THREE.Vector3(x,field.height(x,z)+0.07,z);});
    if(spec.terrain==='coast'&&isLandmark(b.kind))for(let i=1;i<=14;i++){const x=b.pad.x+(-86-b.pad.x)*i/14,z=-2+(Math.max(1,Math.ceil(spec.buildings/4))-1)*36+3*Math.sin(x/50);line.push(new THREE.Vector3(x,field.height(x,z)+.07,z));}
    paths.push(line);root.add(pathMesh(line,spec.gardens==='landscaped'?1.8:1.1,field));
  }
  if(spec.gardens==='landscaped'){
    const gardens=new THREE.Group();gardens.name='landscaped-gardens';const border=surface('garden-border','rustic_stone_wall',1,0xd8cdb9),soil=material('garden-soil',0x433d28);
    for(const b of buildings)if(!isLandmark(b.kind))for(const side of [-1,1]){
      const x=b.pad.x+side*(b.pad.halfX-2),z=b.pad.z,y=field.height(x,z);
      part(gardens,2.2,.08,7,x,y+.08,z,soil);
      for(const s of [-1,1]){part(gardens,.13,.18,7.3,x+s*1.15,y+.13,z,border);part(gardens,2.4,.18,.13,x,y+.13,z+s*3.55,border);}
    }
    batch(gardens);root.add(gardens);root.userData.gardens={style:'landscaped',plantedBorders:buildings.filter(b=>!isLandmark(b.kind)).length*2,curvedEntrances:true};
  }
  root.updateMatrixWorld(true);
  return {root,field,buildings,spec,terrain,paths,walkHeight(x,z){let h=field.height(x,z);for(const b of walkSurfaces)if(x>=b.min.x&&x<=b.max.x&&z>=b.min.z&&z<=b.max.z)h=Math.max(h,b.max.y);return h;},dispose(){disposeGeometry(root);root.removeFromParent();}};
}
function terrainMesh(field: HeightField): THREE.Mesh {
  const n=field.segments,w=n+1,pos=new Float32Array(w*w*3),colors=new Float32Array(w*w*3),uv=new Float32Array(w*w*2),idx:number[]=[];
  const green=new THREE.Color(field.spec.biome==='coastal'?0xb2bc91:0x92a775),rock=new THREE.Color(0xc2c0b4),snow=new THREE.Color(0xe9eef1),sand=new THREE.Color(0xffefc9);
  const c=new THREE.Color(),groups:number[][]=[[],[]];
  for(let j=0;j<w;j++)for(let i=0;i<w;i++){
    const k=j*w+i,x=-field.radius+i*field.step,z=-field.radius+j*field.step,y=field.data[k]!;
    pos.set([x,y,z],k*3);uv.set([x/10,z/10],k*2);
    const slope=Math.abs((field.data[j*w+Math.min(i+1,n)]!-y)/field.step);
    c.copy(green).lerp(rock,Math.min(0.85,Math.max(0,slope-0.35)));
    if(y>70)c.lerp(snow,smooth(70,120,y));
    if((field.spec.terrain==='coast'||field.spec.water==='river')&&y<(field.spec.terrain==='coast'?3.2:2))c.lerp(sand,1-smooth(-.2,field.spec.terrain==='coast'?3.2:2,y));
    c.multiplyScalar(0.88+noiseColor(x,z,field.spec.seed)*0.23);c.toArray(colors,k*3);
    if(i<n&&j<n){const a=k,b=a+1,cc=a+w,d=cc+1;const type=field.spec.terrain==='coast'&&y<3.2||field.spec.water==='river'&&y<1.25?1:0;groups[type]!.push(a,cc,b,b,cc,d);}
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(pos,3));g.setAttribute('color',new THREE.BufferAttribute(colors,3));g.setAttribute('uv',new THREE.BufferAttribute(uv,2));
  groups.forEach((list,i)=>{if(list.length)g.addGroup(idx.length,list.length,i);for(const value of list)idx.push(value);});g.setIndex(idx);g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();
  let beach=materials.get('terrain-beach');if(!beach){const loader=new THREE.TextureLoader(),maps=['diff','nor','rough'].map(name=>{const t=loader.load(`/rescue/assets/sand_01/${name}.jpg`);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(2,2);return t;});maps[0]!.colorSpace=THREE.SRGBColorSpace;beach=new THREE.MeshStandardMaterial({name:'sand-01-CC0',map:maps[0],normalMap:maps[1],roughnessMap:maps[2],roughness:1,normalScale:new THREE.Vector2(.45,.45)});materials.set('terrain-beach',beach);}
  const mats=[surface('terrain-base','aerial_grass_rock',1,0xffffff),beach];mats.forEach(m=>m.vertexColors=true);
  const mesh=new THREE.Mesh(g,mats);mesh.name='authoritative-terrain';mesh.receiveShadow=true;return mesh;
}
const smooth=(a:number,b:number,x:number)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
function noiseColor(x:number,z:number,seed:number){return 0.5+0.25*Math.sin(x/13+seed%11)*Math.cos(z/17)+0.25*Math.sin(z/5+x/9);}
function riverMesh(field:HeightField){
  const pos:number[]=[],idx:number[]=[],uv:number[]=[];
  // Span beneath the real banks and sample depth across the channel, including
  // its centre. A two-vertex strip only sampled the shallow edges.
  const across=22,row=across+1;
  for(let i=0;i<=320;i++){const x=-320+i*2,z=riverZ(x,field.spec.seed);
    for(let j=0;j<=across;j++){pos.push(x,WATER_Y,z-11+j);uv.push(x/6,j/across);
      if(i<320&&j<across){const a=i*row+j,b=a+1,c=a+row,d=c+1;idx.push(a,b,c,b,d,c);}
    }
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();
  addWaterDepth(g,field);const mesh=new THREE.Mesh(g,waterMaterial(false));mesh.name='river';return mesh;
}
function pathMesh(line:THREE.Vector3[],width:number,field:HeightField,boardwalk=false) {
  const pos:number[]=[],uv:number[]=[],idx:number[]=[];
  for(let i=0;i<line.length;i++){const p=line[i]!,prev=line[Math.max(0,i-1)]!,next=line[Math.min(line.length-1,i+1)]!;const dx=next.x-prev.x,dz=next.z-prev.z,len=Math.hypot(dx,dz)||1;
    for(const s of [-1,1]){const x=p.x+s*(-dz/len)*width/2,z=p.z+s*(dx/len)*width/2;pos.push(x,field.height(x,z)+0.08,z);uv.push(x/3,z/3);}
    if(i<line.length-1)idx.push(i*2,i*2+1,i*2+2,i*2+1,i*2+3,i*2+2);
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();
  const mesh=new THREE.Mesh(g,boardwalk?surface('shore-boardwalk','brown_planks_05',1.5,0xc8b795):surface('path','cobblestone_floor_01',1,0xd2c3aa));mesh.name=boardwalk?'waterfront-boardwalk':'path';mesh.receiveShadow=true;return mesh;
}
export function disposeGeometry(root:THREE.Object3D){const seen=new Set<THREE.BufferGeometry>(),owned=new Set<THREE.Material>();root.traverse(o=>{const m=o as THREE.Mesh&{isLine?:boolean;isPoints?:boolean};if(m.isMesh||m.isLine||m.isPoints){seen.add(m.geometry);for(const mat of Array.isArray(m.material)?m.material:[m.material])if(mat.userData.rescueOwned)owned.add(mat);if((m as THREE.InstancedMesh).isInstancedMesh)(m as THREE.InstancedMesh).dispose();}});seen.forEach(g=>g.dispose());owned.forEach(m=>m.dispose());}

export function auditWorld(world:World) {
  const errors:string[]=[],{field,buildings}=world;
  for(const [i,v]of field.data.entries())if(!Number.isFinite(v))errors.push(`Invalid height ${i}`);
  for(const b of buildings){const p=b.pad;
    // Check the full bounding footprint, including eaves and balconies, against actual triangles.
    for(let iz=0;iz<=6;iz++)for(let ix=0;ix<=6;ix++){
      const x=b.bounds.min.x+(b.bounds.max.x-b.bounds.min.x)*ix/6,z=b.bounds.min.z+(b.bounds.max.z-b.bounds.min.z)*iz/6;
      if(Math.abs(field.height(x,z)-p.y)>0.025)errors.push(`${b.id}: support plane differs from rendered surface`);
      if(field.height(x,z)<=WATER_Y+0.5)errors.push(`${b.id}: submerged support`);
    }
    if(Math.max(Math.abs(p.x)+p.halfX,Math.abs(p.z)+p.halfZ)>field.radius-10)errors.push(`${b.id}: out of bounds`);
  }
  for(let i=0;i<buildings.length;i++)for(let j=i+1;j<buildings.length;j++)if(buildings[i]!.bounds.intersectsBox(buildings[j]!.bounds))errors.push(`Building overlap ${i}/${j}`);
  world.root.traverse(o=>{const m=o as THREE.Mesh;if(!m.isMesh)return;const a=m.geometry.getAttribute('position');for(let i=0;i<a.count;i++)if(!Number.isFinite(a.getX(i)+a.getY(i)+a.getZ(i))){errors.push(`${m.name}: non-finite geometry`);break;}});
  world.root.traverse(o=>{const mesh=o as THREE.InstancedMesh;if(!mesh.isInstancedMesh)return;for(let i=0;i<mesh.count*16;i++)if(!Number.isFinite(mesh.instanceMatrix.array[i]!)){errors.push(`${mesh.name}: non-finite instance transform`);break;}});
  return {ok:errors.length===0,errors,seed:world.spec.seed,buildings:buildings.length,terrainVertices:field.data.length};
}
