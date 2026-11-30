// @vitest-environment jsdom
//
// Real (non-mocked) GLB round-trip: the installed Three.js GLTFExporter must
// produce a valid binary glTF container and GLTFLoader must reimport it. This
// needs a DOM (jsdom) because the exporter's binary path uses FileReader/Blob.
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { exportSceneToGltf } from './gltfExport';

const GLB_MAGIC = 0x46546c67; // 'glTF' little-endian

function buildScene(): THREE.Scene {
  const scene = new THREE.Scene();
  scene.name = 'roundtrip';
  const box = new THREE.Mesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ color: 0x40e0ff }),
  );
  box.name = 'box';
  box.position.set(2, 0, 0);
  const sphere = new THREE.Mesh(
    new THREE.SphereGeometry(0.5, 16, 16),
    new THREE.MeshStandardMaterial({ color: 0xff8844 }),
  );
  sphere.name = 'sphere';
  sphere.position.set(-2, 1, 0);
  scene.add(box, sphere);
  return scene;
}

describe('exportSceneToGltf (real GLB round-trip)', () => {
  it('produces a valid GLB that reimports with the same meshes', async () => {
    const result = await exportSceneToGltf(buildScene());
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const data = result.data;
    expect(result.mime).toBe('model/gltf-binary');
    expect(data.byteLength).toBeGreaterThan(20);

    // GLB header: magic 'glTF', version 2, total length matches the buffer.
    const view = new DataView(data);
    expect(view.getUint32(0, true)).toBe(GLB_MAGIC);
    expect(view.getUint32(4, true)).toBe(2);
    expect(view.getUint32(8, true)).toBe(data.byteLength);

    // Reimport through the real loader and confirm the hierarchy survived.
    const loader = new GLTFLoader();
    const gltf = await loader.parseAsync(data, '');
    const names = new Set<string>();
    let meshes = 0;
    gltf.scene.traverse((obj) => {
      if (obj.name) names.add(obj.name);
      if ((obj as THREE.Mesh).isMesh) meshes += 1;
    });
    expect(meshes).toBe(2);
    expect(names.has('box')).toBe(true);
    expect(names.has('sphere')).toBe(true);
  }, 15000);
});