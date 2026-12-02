import * as THREE from 'three';
import{GLTFLoader}from 'three/addons/loaders/GLTFLoader.js';
import{HDRLoader}from 'three/addons/loaders/HDRLoader.js';
import{MeshoptDecoder}from 'three/addons/libs/meshopt_decoder.module.js';
const renderer=new THREE.WebGLRenderer({canvas:document.querySelector('#view')!,alpha:true,antialias:true,preserveDrawingBuffer:true});renderer.setSize(256,512);renderer.setPixelRatio(1);renderer.setClearColor(0,0);renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=.95;
const scene=new THREE.Scene(),camera=new THREE.OrthographicCamera(-.33,.33,.66,-.66,.01,10);camera.position.set(0,.5,2);camera.lookAt(0,.5,0);
const sun=new THREE.DirectionalLight(0xfff1dc,3.2);sun.position.set(-120,180,100);scene.add(sun,new THREE.HemisphereLight(0xd9ecff,0xa89773,.65));
const ready=(async()=>{
 const hdr=await new HDRLoader().loadAsync('/assets/photoreal/hdri/alps_field_2k.hdr'),pm=new THREE.PMREMGenerator(renderer),env=pm.fromEquirectangular(hdr);scene.environment=env.texture;scene.environmentIntensity=.85;pm.dispose();
 const loader=new GLTFLoader();loader.setMeshoptDecoder(MeshoptDecoder);const result=[];
 for(const name of ['Pine_1','Pine_2','CommonTree_1','CommonTree_2']){
  const gltf=await loader.loadAsync(`/rescue/assets/quaternius/nature/${name}.glb`),g=new THREE.Group();g.add(gltf.scene);const bounds=new THREE.Box3().setFromObject(g),center=bounds.getCenter(new THREE.Vector3()),height=bounds.max.y-bounds.min.y;
  gltf.scene.position.sub(new THREE.Vector3(center.x,bounds.min.y,center.z));g.scale.setScalar(1/height);
  g.traverse(o=>{const m=o as THREE.Mesh;if(!m.isMesh)return;for(const mat of Array.isArray(m.material)?m.material:[m.material]){const material=mat as THREE.MeshStandardMaterial;material.color.multiply(new THREE.Color(.84,.88,.80));material.roughness=.94;material.metalness=0;if(material.transparent||material.alphaTest>0){material.transparent=false;material.alphaTest=.28;material.alphaToCoverage=true;material.side=THREE.DoubleSide;}}});
  const halfWidth=Math.max(.33,(bounds.max.x-bounds.min.x)/height*.56);camera.left=-halfWidth;camera.right=halfWidth;camera.top=halfWidth*2;camera.bottom=-halfWidth*2;camera.updateProjectionMatrix();
  scene.add(g);renderer.render(scene,camera);result.push({name,snapshot:renderer.domElement.toDataURL('image/png'),nativeHeight:height,quadWidth:halfWidth*2,quadHeight:halfWidth*4,centerY:.5,triangles:renderer.info.render.triangles,calls:renderer.info.render.calls});g.removeFromParent();
 }
 return result;
})();
(window as unknown as {__vegetationBake:unknown}).__vegetationBake={ready};
