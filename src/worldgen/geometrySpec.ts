/**
 * Declarative dynamic-geometry schema (V3, Phase 2). A validated, code-free
 * description of a structure built from parametric primitives and hierarchical
 * composition. The AI emits a GeometrySpec (JSON); the renderer's `dyn.dynamic`
 * archetype turns it into real THREE geometry. No arbitrary code is executed.
 *
 * Gothic gateways, glass domes and curved tunnels are SPECS built from these
 * primitives (extrude/lathe/sweep), not hardcoded archetypes.
 */
import type { Vec3 } from './types';

export type { Vec3 };

export interface MaterialSpec {
  readonly color?: string;
  readonly roughness?: number;
  readonly metalness?: number;
  readonly opacity?: number;
  readonly emissive?: string;
  readonly emissiveIntensity?: number;
}

export type ShapeSpec =
  | { readonly kind: 'rect'; readonly width: number; readonly height: number }
  | { readonly kind: 'arch'; readonly width: number; readonly height: number; readonly archHeight: number }
  | { readonly kind: 'circle'; readonly radius: number }
  | { readonly kind: 'polygon'; readonly points: readonly (readonly [number, number])[] };

export type PrimitiveSpec =
  | { readonly kind: 'box'; readonly size: Vec3 }
  | { readonly kind: 'cylinder'; readonly radiusTop: number; readonly radiusBottom: number; readonly height: number; readonly segments?: number }
  | { readonly kind: 'cone'; readonly radius: number; readonly height: number; readonly segments?: number }
  | { readonly kind: 'sphere'; readonly radius: number; readonly widthSegments?: number; readonly heightSegments?: number }
  | { readonly kind: 'torus'; readonly radius: number; readonly tube: number; readonly radialSegments?: number; readonly tubularSegments?: number }
  | { readonly kind: 'lathe'; readonly points: readonly (readonly [number, number])[]; readonly segments?: number }
  | { readonly kind: 'extrude'; readonly shape: ShapeSpec; readonly depth: number; readonly bevel?: number }
  | { readonly kind: 'sweep'; readonly path: readonly Vec3[]; readonly radius: number; readonly tubularSegments?: number; readonly radialSegments?: number };

export interface NodeSpec {
  readonly primitive: PrimitiveSpec;
  readonly position?: Vec3;
  readonly rotation?: Vec3;
  readonly scale?: Vec3;
  readonly material?: MaterialSpec;
  readonly children?: readonly NodeSpec[];
}

export interface GeometrySpec {
  readonly nodes: readonly NodeSpec[];
}

export interface SpecIssue {
  readonly path: string;
  readonly message: string;
}

const MAX_DEPTH = 6;
const MAX_NODES = 256;
const MAX_POINTS = 64;
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const num = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
const vec3 = (v: unknown): v is Vec3 => Array.isArray(v) && v.length === 3 && v.every((n) => num(n, -1e4, 1e4));
const hex = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v);

function validateMaterial(m: unknown, path: string, issues: SpecIssue[]): void {
  if (m === undefined) return;
  if (!isObj(m)) { issues.push({ path, message: 'material must be an object' }); return; }
  if (m.color !== undefined && !hex(m.color)) issues.push({ path: `${path}.color`, message: 'must be a hex colour' });
  if (m.emissive !== undefined && !hex(m.emissive)) issues.push({ path: `${path}.emissive`, message: 'must be a hex colour' });
  for (const k of ['roughness', 'metalness', 'opacity', 'emissiveIntensity'] as const) {
    if (m[k] !== undefined && !num(m[k], 0, 8)) issues.push({ path: `${path}.${k}`, message: 'must be a number in [0,8]' });
  }
}

function validateShape(s: unknown, path: string, issues: SpecIssue[]): void {
  if (!isObj(s)) { issues.push({ path, message: 'shape must be an object' }); return; }
  switch (s.kind) {
    case 'rect':
      if (!num(s.width, 0.01, 500) || !num(s.height, 0.01, 500)) issues.push({ path, message: 'rect needs positive width/height' });
      return;
    case 'arch':
      if (!num(s.width, 0.01, 500) || !num(s.height, 0.01, 500) || !num(s.archHeight, 0.01, 500)) issues.push({ path, message: 'arch needs positive width/height/archHeight' });
      return;
    case 'circle':
      if (!num(s.radius, 0.01, 500)) issues.push({ path, message: 'circle needs a positive radius' });
      return;
    case 'polygon':
      if (!Array.isArray(s.points) || s.points.length < 3 || s.points.length > MAX_POINTS || !s.points.every((p) => Array.isArray(p) && p.length === 2 && p.every((n) => num(n, -1e4, 1e4)))) {
        issues.push({ path, message: 'polygon needs 3..64 [x,y] points' });
      }
      return;
    default:
      issues.push({ path, message: `unknown shape kind` });
  }
}

function validatePrimitive(p: unknown, path: string, issues: SpecIssue[]): void {
  if (!isObj(p)) { issues.push({ path, message: 'primitive must be an object' }); return; }
  switch (p.kind) {
    case 'box':
      if (!vec3(p.size) || p.size.some((s) => s <= 0)) issues.push({ path, message: 'box needs a positive size [x,y,z]' });
      return;
    case 'cylinder':
      if (!num(p.radiusTop, 0, 500) || !num(p.radiusBottom, 0, 500) || !num(p.height, 0.01, 500)) issues.push({ path, message: 'cylinder needs radii/height' });
      return;
    case 'cone':
      if (!num(p.radius, 0.01, 500) || !num(p.height, 0.01, 500)) issues.push({ path, message: 'cone needs radius/height' });
      return;
    case 'sphere':
      if (!num(p.radius, 0.01, 500)) issues.push({ path, message: 'sphere needs a positive radius' });
      return;
    case 'torus':
      if (!num(p.radius, 0.01, 500) || !num(p.tube, 0.001, 500)) issues.push({ path, message: 'torus needs radius/tube' });
      return;
    case 'lathe':
      if (!Array.isArray(p.points) || p.points.length < 2 || p.points.length > MAX_POINTS || !p.points.every((q) => Array.isArray(q) && q.length === 2 && q.every((n) => num(n, -1e4, 1e4)))) {
        issues.push({ path, message: 'lathe needs 2..64 [x,y] points' });
      }
      return;
    case 'extrude':
      validateShape(p.shape, `${path}.shape`, issues);
      if (!num(p.depth, 0.01, 500)) issues.push({ path, message: 'extrude needs a positive depth' });
      return;
    case 'sweep':
      if (!Array.isArray(p.path) || p.path.length < 2 || p.path.length > MAX_POINTS || !p.path.every(vec3)) {
        issues.push({ path, message: 'sweep needs 2..64 [x,y,z] points' });
      }
      if (!num(p.radius, 0.001, 500)) issues.push({ path, message: 'sweep needs a positive radius' });
      return;
    default:
      issues.push({ path, message: `unknown primitive kind` });
  }
}

function validateNode(n: unknown, path: string, depth: number, count: { n: number }, issues: SpecIssue[]): void {
  if (count.n++ > MAX_NODES) { issues.push({ path, message: 'too many nodes' }); return; }
  if (!isObj(n)) { issues.push({ path, message: 'node must be an object' }); return; }
  validatePrimitive(n.primitive, `${path}.primitive`, issues);
  if (n.position !== undefined && !vec3(n.position)) issues.push({ path: `${path}.position`, message: 'must be [x,y,z]' });
  if (n.rotation !== undefined && !vec3(n.rotation)) issues.push({ path: `${path}.rotation`, message: 'must be [x,y,z]' });
  if (n.scale !== undefined && (!vec3(n.scale) || n.scale.some((s) => s <= 0))) issues.push({ path: `${path}.scale`, message: 'must be positive [x,y,z]' });
  validateMaterial(n.material, `${path}.material`, issues);
  if (n.children !== undefined) {
    if (!Array.isArray(n.children)) issues.push({ path: `${path}.children`, message: 'must be a list' });
    else if (depth >= MAX_DEPTH) issues.push({ path: `${path}.children`, message: 'too deep' });
    else n.children.forEach((c, i) => validateNode(c, `${path}.children[${i}]`, depth + 1, count, issues));
  }
}

/** Validates a GeometrySpec. Returns issues (empty = valid). Never throws. */
export function validateGeometrySpec(input: unknown): SpecIssue[] {
  const issues: SpecIssue[] = [];
  if (!isObj(input)) return [{ path: 'spec', message: 'must be an object' }];
  if (!Array.isArray(input.nodes) || input.nodes.length === 0 || input.nodes.length > MAX_NODES) {
    return [{ path: 'spec.nodes', message: 'must be a non-empty list (max 256)' }];
  }
  const count = { n: 0 };
  input.nodes.forEach((n, i) => validateNode(n, `nodes[${i}]`, 0, count, issues));
  if (count.n > MAX_NODES) issues.push({ path: 'spec.nodes', message: `too many nodes (max ${MAX_NODES})` });
  return issues;
}