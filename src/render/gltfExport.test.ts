import { describe, expect, it } from 'vitest';
import { exportSceneToGltf } from './gltfExport';
import type * as THREE from 'three';

describe('exportSceneToGltf', () => {
  it('returns GLB bytes when the exporter succeeds', async () => {
    const fakeExporter = { parseAsync: async () => new ArrayBuffer(16) };
    const scene = {} as THREE.Scene;
    const r = await exportSceneToGltf(scene, { exporter: fakeExporter });
    expect(r).toEqual({ ok: true, data: expect.any(ArrayBuffer), mime: 'model/gltf-binary' });
    expect((r as { ok: true }).ok).toBe(true);
  });

  it('requests binary output from the exporter', async () => {
    let seenOptions: unknown;
    const fakeExporter = {
      parseAsync: async (_input: unknown, options?: unknown) => {
        seenOptions = options;
        return new ArrayBuffer(8);
      },
    };
    await exportSceneToGltf({} as THREE.Scene, { exporter: fakeExporter });
    expect(seenOptions).toEqual({ binary: true });
  });

  it('reports a typed failure when the exporter returns an empty buffer', async () => {
    const fakeExporter = { parseAsync: async () => new ArrayBuffer(0) };
    const r = await exportSceneToGltf({} as THREE.Scene, { exporter: fakeExporter });
    expect(r).toEqual({ ok: false, code: 'GLB_EMPTY', message: 'GLTFExporter returned an empty buffer.' });
  });

  it('reports a typed failure when the exporter returns a non-buffer', async () => {
    const fakeExporter = { parseAsync: async () => '{"asset":{}}' };
    const r = await exportSceneToGltf({} as THREE.Scene, { exporter: fakeExporter });
    expect(r).toEqual({ ok: false, code: 'GLB_EMPTY', message: 'GLTFExporter returned an empty buffer.' });
  });

  it('reports a typed failure when the exporter throws', async () => {
    const fakeExporter = { parseAsync: async () => { throw new Error('boom'); } };
    const r = await exportSceneToGltf({} as THREE.Scene, { exporter: fakeExporter });
    expect(r).toEqual({ ok: false, code: 'GLB_EXPORT_FAILED', message: 'boom' });
  });
});