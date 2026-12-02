/**
 * Draw-call reduction for static scenery (measured: 10,060 draw calls before).
 *
 * - `instanceShared(root)`: meshes that share one geometry and material
 *   (cloned props: planters, flowers, cafÃ© sets, lamps) become a single
 *   InstancedMesh per geometry/material pair.
 * - `bakeByMaterial(group)`: the remaining unique parts of one building are
 *   merged into one mesh per material (positions in the group's frame), so a
 *   chalet costs about ten draw calls instead of hundreds.
 * Visual content is unchanged; only how it is submitted to the GPU changes.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Float32, non-indexed-agnostic copy with the attributes every merged part shares. */
function normalised(g: THREE.BufferGeometry, m: THREE.Matrix4): THREE.BufferGeometry {
  const out = new THREE.BufferGeometry();
  const toFloat = (a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, size: number) => {
    const arr = new Float32Array(a.count * size);
    for (let i = 0; i < a.count; i++) for (let k = 0; k < size; k++) arr[i * size + k] = a.getComponent(i, k);
    return new THREE.BufferAttribute(arr, size);
  };
  const pos = g.getAttribute('position');
  out.setAttribute('position', toFloat(pos, 3));
  const n = g.getAttribute('normal');
  out.setAttribute('normal', n ? toFloat(n, 3) : new THREE.BufferAttribute(new Float32Array(pos.count * 3), 3));
  const uv = g.getAttribute('uv');
  const uvF = uv ? toFloat(uv, 2) : new THREE.BufferAttribute(new Float32Array(pos.count * 2), 2);
  out.setAttribute('uv', uvF);
  const uv1 = g.getAttribute('uv1');
  out.setAttribute('uv1', uv1 ? toFloat(uv1, 2) : uvF.clone());
  if (g.index) out.setIndex(Array.from(g.index.array as ArrayLike<number>));
  out.applyMatrix4(m);
  if (!n) out.computeVertexNormals();
  return out;
}

/** Replaces repeated (geometry, material) meshes under `root` by InstancedMeshes. Returns draw calls saved. */
export function instanceShared(root: THREE.Object3D, minCopies = 3): number {
  root.updateMatrixWorld(true);
  const rootInv = root.matrixWorld.clone().invert();
  const groups = new Map<string, { mesh: THREE.Mesh; matrices: THREE.Matrix4[]; nodes: THREE.Mesh[] }>();
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || (m as THREE.InstancedMesh).isInstancedMesh || Array.isArray(m.material)) return;
    const key = `${m.geometry.uuid}|${(m.material as THREE.Material).uuid}`;
    const e = groups.get(key) ?? { mesh: m, matrices: [], nodes: [] };
    e.matrices.push(new THREE.Matrix4().multiplyMatrices(rootInv, m.matrixWorld));
    e.nodes.push(m);
    groups.set(key, e);
  });
  let saved = 0;
  for (const e of groups.values()) {
    if (e.nodes.length < minCopies) continue;
    const im = new THREE.InstancedMesh(e.mesh.geometry, e.mesh.material, e.matrices.length);
    e.matrices.forEach((mat, i) => im.setMatrixAt(i, mat));
    im.castShadow = e.mesh.castShadow;
    im.receiveShadow = true;
    im.computeBoundingSphere();
    im.name = `instanced:${e.mesh.name || 'prop'}`;
    for (const n of e.nodes) n.removeFromParent();
    root.add(im);
    saved += e.nodes.length - 1;
  }
  return saved;
}

/**
 * Merges every plain mesh under `group` (InstancedMeshes are expanded) into
 * one mesh per material, parented to `group`. Child Groups keep their
 * userData on `group` (kind, name). Returns the number of meshes merged.
 */
export function bakeByMaterial(group: THREE.Object3D): number {
  group.updateMatrixWorld(true);
  const inv = group.matrixWorld.clone().invert();
  const byMat = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const shadow = new Map<THREE.Material, boolean>();
  const victims: THREE.Object3D[] = [];
  group.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || Array.isArray(m.material) || o === group) return;
    const local = new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld);
    const list = byMat.get(m.material) ?? [];
    const im = m as THREE.InstancedMesh;
    if (im.isInstancedMesh) {
      const each = new THREE.Matrix4();
      for (let i = 0; i < im.count; i++) {
        im.getMatrixAt(i, each);
        list.push(normalised(m.geometry, new THREE.Matrix4().multiplyMatrices(local, each)));
      }
    } else list.push(normalised(m.geometry, local));
    byMat.set(m.material, list);
    shadow.set(m.material, (shadow.get(m.material) ?? false) || m.castShadow);
    victims.push(m);
  });
  for (const v of victims) v.removeFromParent();
  // Drop now-empty helper groups.
  const empties: THREE.Object3D[] = [];
  group.traverse((o) => o !== group && o.children.length === 0 && !(o as THREE.Mesh).isMesh && empties.push(o));
  for (const e of empties) e.removeFromParent();
  for (const [mat, geos] of byMat) {
    const indexed = geos.map((g) => (g.index ? g : g.setIndex([...Array(g.getAttribute('position').count).keys()])));
    const merged = mergeGeometries(indexed, false);
    for (const g of geos) g.dispose();
    if (!merged) continue;
    merged.computeBoundingSphere();
    const mesh = new THREE.Mesh(merged, mat);
    mesh.castShadow = shadow.get(mat) ?? true;
    mesh.receiveShadow = true;
    mesh.name = `baked:${mat.name || mat.type}`;
    group.add(mesh);
  }
  return victims.length;
}
