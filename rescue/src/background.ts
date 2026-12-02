import * as THREE from 'three';

/** Display the approved panorama directly. Three's generated cube background
 * loses its top/bottom faces in the software renderer at tilted camera poses.
 * Reuse the official equirect shader; retain the original HDR for PBR lighting. */
export function alpinePanorama(texture:THREE.Texture){
 const shader=THREE.ShaderLib.equirect;
 const material=new THREE.ShaderMaterial({name:'approved-alpine-panorama',uniforms:{...THREE.UniformsUtils.clone(shader.uniforms),backgroundIntensity:{value:1}},vertexShader:shader.vertexShader,
  fragmentShader:shader.fragmentShader.replace('uniform sampler2D tEquirect;','uniform sampler2D tEquirect;\nuniform float backgroundIntensity;').replace('gl_FragColor = texture2D( tEquirect, sampleUV );','gl_FragColor = texture2D( tEquirect, sampleUV );\ngl_FragColor.rgb *= backgroundIntensity;'),
  side:THREE.BackSide,depthWrite:false,fog:false});
 material.uniforms.tEquirect!.value=texture;
 const mesh=new THREE.Mesh(new THREE.SphereGeometry(1100,48,24),material);mesh.name='approved-alpine-panorama';mesh.renderOrder=-1000;mesh.frustumCulled=false;
 mesh.onBeforeRender=(_renderer,scene,camera)=>{mesh.position.copy(camera.position);mesh.updateMatrixWorld(true);material.uniforms.backgroundIntensity!.value=scene.backgroundIntensity;};
 return mesh;
}
