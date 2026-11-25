#!/usr/bin/env node
/** Triangles per (mesh, material) in a .gltf or .glb, read from the JSON only. */
import { readFileSync } from 'node:fs';

function json(path) {
  const buf = readFileSync(path);
  if (path.endsWith('.gltf')) return JSON.parse(buf.toString('utf8'));
  const len = buf.readUInt32LE(12);
  return JSON.parse(buf.subarray(20, 20 + len).toString('utf8'));
}
for (const path of process.argv.slice(2)) {
  const g = json(path);
  console.log(`== ${path}`);
  g.meshes.forEach((m, mi) => {
    for (const p of m.primitives) {
      const count = p.indices !== undefined ? g.accessors[p.indices].count : g.accessors[p.attributes.POSITION].count;
      const mat = p.material !== undefined ? g.materials[p.material].name : '(none)';
      console.log(`  mesh ${mi} ${m.name}  ${mat.padEnd(28)} ${Math.round(count / 3)} tris`);
    }
  });
}
