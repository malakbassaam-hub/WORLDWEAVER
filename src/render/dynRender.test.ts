import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { WORLDGEN_ARCHETYPES } from './worldgen-archetypes';
import { gatewaySpec, domeSpec } from '../worldgen/dynamicSpecs';
import type { Entity } from '../core/types';

const entityWith = (spec: unknown): Entity => ({ tags: ['worldgen', `dyn-spec:${JSON.stringify(spec)}`] }) as unknown as Entity;

function meshCount(root: THREE.Object3D): number {
  let n = 0;
  root.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) n++;
  });
  return n;
}

describe('dyn.dynamic renders real geometry in a world', () => {
  it('the registered archetype builds a gateway with meshes', () => {
    const factory = WORLDGEN_ARCHETYPES['dyn.dynamic'];
    expect(factory).toBeDefined();
    const inst = factory!(entityWith(gatewaySpec()));
    expect(meshCount(inst.body)).toBeGreaterThan(0);
    expect(typeof inst.applyVisual).toBe('function');
  });

  it('builds a glass dome with meshes', () => {
    const inst = WORLDGEN_ARCHETYPES['dyn.dynamic']!(entityWith(domeSpec()));
    expect(meshCount(inst.body)).toBeGreaterThan(0);
  });

  it('a malformed spec yields an empty group (no throw)', () => {
    const inst = WORLDGEN_ARCHETYPES['dyn.dynamic']!(entityWith({ nodes: 'nope' }));
    expect(inst.body.children.length).toBe(0);
  });
});