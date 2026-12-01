/**
 * Runtime construction for the declarative GeometrySpec (V3, Phase 2). Turns a
 * validated spec into real THREE geometry using parametric primitives —
 * extrusion (with arches), lathe, swept tubes along curves, and modular
 * hierarchical composition. No code is executed; the spec is pure data.
 */
import * as THREE from 'three';
import type { GeometrySpec, MaterialSpec, NodeSpec, PrimitiveSpec, ShapeSpec, Vec3 } from '../worldgen/geometrySpec';

function materialOf(m: MaterialSpec | undefined): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: m?.color ?? '#cccccc',
    roughness: m?.roughness ?? 0.8,
    metalness: m?.metalness ?? 0.05,
    ...(m?.emissive ? { emissive: m.emissive, emissiveIntensity: m.emissiveIntensity ?? 1 } : {}),
    ...(m?.opacity !== undefined ? { transparent: m.opacity < 1, opacity: m.opacity } : {}),
  });
  return mat;
}

function shapeOf(s: ShapeSpec): THREE.Shape {
  const shape = new THREE.Shape();
  switch (s.kind) {
    case 'rect':
      shape.moveTo(-s.width / 2, 0);
      shape.lineTo(s.width / 2, 0);
      shape.lineTo(s.width / 2, s.height);
      shape.lineTo(-s.width / 2, s.height);
      shape.closePath();
      return shape;
    case 'arch': {
      // Rectangle jambs with a semicircular arch of radius width/2 on top.
      const r = s.width / 2;
      shape.moveTo(-r, 0);
      shape.lineTo(r, 0);
      shape.lineTo(r, s.height);
      shape.absarc(0, s.height, r, 0, Math.PI, false);
      shape.lineTo(-r, 0);
      shape.closePath();
      return shape;
    }
    case 'circle':
      shape.absarc(0, 0, s.radius, 0, Math.PI * 2, false);
      return shape;
    case 'polygon':
      s.points.forEach(([x, y], i) => (i === 0 ? shape.moveTo(x, y) : shape.lineTo(x, y)));
      shape.closePath();
      return shape;
  }
}

function geometryOf(p: PrimitiveSpec): THREE.BufferGeometry {
  switch (p.kind) {
    case 'box':
      return new THREE.BoxGeometry(p.size[0], p.size[1], p.size[2]);
    case 'cylinder':
      return new THREE.CylinderGeometry(p.radiusTop, p.radiusBottom, p.height, p.segments ?? 24);
    case 'cone':
      return new THREE.ConeGeometry(p.radius, p.height, p.segments ?? 24);
    case 'sphere':
      return new THREE.SphereGeometry(p.radius, p.widthSegments ?? 24, p.heightSegments ?? 16);
    case 'torus':
      return new THREE.TorusGeometry(p.radius, p.tube, p.radialSegments ?? 16, p.tubularSegments ?? 32);
    case 'lathe':
      return new THREE.LatheGeometry(p.points.map(([x, y]) => new THREE.Vector2(x, y)), p.segments ?? 24);
    case 'extrude': {
      const bevel = p.bevel ?? 0;
      return new THREE.ExtrudeGeometry(shapeOf(p.shape), {
        depth: p.depth,
        bevelEnabled: bevel > 0,
        bevelThickness: bevel,
        bevelSize: bevel,
        bevelSegments: 2,
        steps: 1,
      });
    }
    case 'sweep': {
      const curve = new THREE.CatmullRomCurve3(p.path.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
      return new THREE.TubeGeometry(curve, p.tubularSegments ?? 32, p.radius, p.radialSegments ?? 16, false);
    }
  }
}

function applyTransform(obj: THREE.Object3D, node: NodeSpec): void {
  if (node.position) obj.position.set(node.position[0], node.position[1], node.position[2]);
  if (node.rotation) obj.rotation.set(node.rotation[0], node.rotation[1], node.rotation[2]);
  if (node.scale) obj.scale.set(node.scale[0], node.scale[1], node.scale[2]);
}

function buildNode(node: NodeSpec): THREE.Object3D {
  const group = new THREE.Group();
  const mesh = new THREE.Mesh(geometryOf(node.primitive), materialOf(node.material));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  for (const child of node.children ?? []) group.add(buildNode(child));
  applyTransform(group, node);
  return group;
}

/** Builds a THREE.Group from a validated GeometrySpec. */
export function buildDynamic(spec: GeometrySpec): THREE.Group {
  const root = new THREE.Group();
  for (const node of spec.nodes) root.add(buildNode(node));
  return root;
}

/** Convenience: build from a plain array of nodes (already validated). */
export function buildDynamicNodes(nodes: NodeSpec[]): THREE.Group {
  return buildDynamic({ nodes });
}

export type { Vec3 };