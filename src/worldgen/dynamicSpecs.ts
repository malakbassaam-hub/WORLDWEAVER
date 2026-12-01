/**
 * Concept → GeometrySpec bridge (V3). Turns a requested concept (gateway, dome,
 * tunnel, ...) into a validated declarative GeometrySpec built from the reusable
 * primitives. This is a small parametric mapping, NOT a hardcoded archetype per
 * prompt: any concept the AI names is composed from the same primitive system.
 */
import type { GeometrySpec, NodeSpec, Vec3 } from './geometrySpec';

export type DynamicConcept = 'gateway' | 'dome' | 'tunnel';

const KEYWORDS: Readonly<Record<DynamicConcept, RegExp>> = {
  gateway: /\b(gateways?|gates?|archways?|portals?)\b/i,
  dome: /\b(domes?|geodesic|cupolas?)\b/i,
  tunnel: /\b(tunnels?|tubes?|conduits?|passages?)\b/i,
};

/** Detects which dynamic concepts a prompt names (deterministic, no AI). */
export function conceptsInPrompt(prompt: string): DynamicConcept[] {
  return (Object.keys(KEYWORDS) as DynamicConcept[]).filter((c) => KEYWORDS[c].test(prompt));
}

function node(primitive: NodeSpec['primitive'], position?: Vec3, material?: NodeSpec['material'], children?: NodeSpec[]): NodeSpec {
  return { primitive, ...(position ? { position } : {}), ...(material ? { material } : {}), ...(children ? { children } : {}) };
}

/** A Gothic arched gateway: an extruded arch + flanking towers + base. */
export function gatewaySpec(): GeometrySpec {
  return {
    nodes: [
      node({ kind: 'extrude', shape: { kind: 'arch', width: 6, height: 8, archHeight: 3 }, depth: 1.6, bevel: 0.08 }, undefined, { color: '#8a8f98', roughness: 0.9 }),
      node({ kind: 'box', size: [9, 0.5, 2.4] }, [0, 0.25, 0], { color: '#6b6f77' }),
      node({ kind: 'cylinder', radiusTop: 0.9, radiusBottom: 1.1, height: 10, segments: 16 }, [-3.4, 5, 0], { color: '#7d828a' }),
      node({ kind: 'cylinder', radiusTop: 0.9, radiusBottom: 1.1, height: 10, segments: 16 }, [3.4, 5, 0], { color: '#7d828a' }),
      node({ kind: 'cone', radius: 1.2, height: 2.4, segments: 16 }, [-3.4, 11.2, 0], { color: '#5a5f67' }),
      node({ kind: 'cone', radius: 1.2, height: 2.4, segments: 16 }, [3.4, 11.2, 0], { color: '#5a5f67' }),
    ],
  };
}

/** A transparent geodesic-style glass dome on a ring base. */
export function domeSpec(): GeometrySpec {
  return {
    nodes: [
      node({ kind: 'lathe', points: [[0, 0], [5, 0], [5, 0.6], [4.2, 2.6], [2.4, 4.6], [0, 5.8]], segments: 32 }, undefined, { color: '#a9d6e5', opacity: 0.35, roughness: 0.1 }),
      node({ kind: 'torus', radius: 5, tube: 0.25, radialSegments: 12, tubularSegments: 32 }, [0, 0.1, 0], { color: '#7f8790' }),
    ],
  };
}

/** A curved connecting tunnel swept along a spline. */
export function tunnelSpec(): GeometrySpec {
  return {
    nodes: [
      node({ kind: 'sweep', path: [[0, 0, 0], [4, 0, 2], [4, 1.2, 4], [0, 1.2, 6]], radius: 1.2, tubularSegments: 40, radialSegments: 16 }, undefined, { color: '#7f8790', roughness: 0.7 }),
    ],
  };
}

export function specForConcept(concept: DynamicConcept): GeometrySpec {
  switch (concept) {
    case 'gateway':
      return gatewaySpec();
    case 'dome':
      return domeSpec();
    case 'tunnel':
      return tunnelSpec();
  }
}