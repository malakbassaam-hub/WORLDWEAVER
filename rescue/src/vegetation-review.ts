import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
const renderer=new THREE.WebGLRenderer({canvas:document.querySelector('#view')!,antialias:true,preserveDrawingBuffer:true});renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(1);renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1;
const scene=new THREE.Scene();scene.background=new THREE.Color(0xb9cccf);
const pmrem=new THREE.PMREMGenerator(renderer);scene.environment=pmrem.fromScene(new RoomEnvironment(),.04).texture;pmrem.dispose();
const sun=new THREE.DirectionalLight(0xffe9ce,3);sun.position.set(-30,60,30);scene.add(sun,new THREE.HemisphereLight(0xdceeff,0x8a826b,.8));
const ground=new THREE.Mesh(new THREE.PlaneGeometry(130,100),new THREE.MeshStandardMaterial({color:0xa7ad8a,roughness:1}));ground.rotation.x=-Math.PI/2;ground.position.y=-.05;scene.add(ground);
const camera=new THREE.PerspectiveCamera(45,innerWidth/innerHeight,.2,1000);camera.position.set(37,27,55);const controls=new OrbitControls(camera,renderer.domElement);controls.target.set(0,4,6);controls.update();
const loader=new GLTFLoader();loader.setMeshoptDecoder(MeshoptDecoder);
const files=['Pine_1','Pine_2','CommonTree_1','CommonTree_2','Bush_Common','Fern_1','Rock_Medium_1','Flower_3_Group'];const labels:{position:THREE.Vector3;node:HTMLElement}[]=[],measurements:unknown[]=[];
const ready=(async()=>{
for(let i=0;i<files.length;i++){
 const name=files[i]!,gltf=await loader.loadAsync(`/rescue/assets/quaternius/nature/${name}.glb`),g=new THREE.Group();g.add(gltf.scene);
 const box=new THREE.Box3().setFromObject(g),c=box.getCenter(new THREE.Vector3()),h=box.max.y-box.min.y;
 gltf.scene.position.sub(new THREE.Vector3(c.x,box.min.y,c.z));g.scale.setScalar((i<4?12:i===4?3:i===5?1.5:2)/h);g.position.set(-24+(i%4)*16,0,Math.floor(i/4)*20);g.updateMatrixWorld(true);
 let triangles=0;g.traverse(o=>{const m=o as THREE.Mesh;if(m.isMesh){triangles+=(m.geometry.index?.count??m.geometry.getAttribute('position').count)/3;for(const mat of Array.isArray(m.material)?m.material:[m.material]){const s=mat as THREE.MeshStandardMaterial;if(s.transparent){s.transparent=false;s.alphaTest=.25;s.alphaToCoverage=true;s.side=THREE.DoubleSide;}}}});scene.add(g);
 const node=document.createElement('div');node.className='label';node.textContent=name;document.body.append(node);labels.push({position:g.position.clone(),node});measurements.push({name,triangles,nativeHeight:h});
}
const frame=()=>{renderer.render(scene,camera);for(const l of labels){const p=l.position.clone().project(camera);l.node.style.left=`${(p.x*.5+.5)*innerWidth}px`;l.node.style.top=`${(-p.y*.5+.5)*innerHeight+8}px`;}};controls.addEventListener('change',frame);frame();document.querySelector('#status')!.textContent=`Quaternius CC0 · ${renderer.info.render.calls} calls · ${renderer.info.render.triangles} triangles`;
return measurements;
})();
(window as unknown as {__assetReview:unknown}).__assetReview={ready,renderer,scene,camera};
