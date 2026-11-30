/**
 * GLB/GLTF export via the installed Three.js GLTFExporter.
 *
 * Walks a live `THREE.Scene` and returns the binary glTF JSON buffer. The
 * studio calls this through the renderer scene; the exporter handles node
 * flattening, material translation and buffer packing. Procedural archetypes
 * that have no real geometry are handled by the exporter's mesh flattening.
 */
import type * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';

export type GltfExportFailure = { readonly ok: false; readonly code: string; readonly message: string };
export type GltfExportSuccess = { readonly ok: true; readonly data: ArrayBuffer; readonly mime: 'model/gltf-binary' };

export interface GltfExportDeps {
  readonly exporter?: { parseAsync(input: unknown): Promise<unknown> };
}

const defaultExporter: { parseAsync(input: unknown): Promise<unknown> } = new GLTFExporter();

const ok = (data: ArrayBuffer): GltfExportSuccess => ({ ok: true, data, mime: 'model/gltf-binary' });

export async function exportSceneToGltf(scene: THREE.Scene, deps: GltfExportDeps = {}): Promise<GltfExportSuccess | GltfExportFailure> {
  const exporter = deps.exporter ?? defaultExporter;
  try {
    const raw = (await exporter.parseAsync({ scene })) as unknown;
    const data = (raw && typeof raw === 'object' && 'data' in (raw as Record<string, unknown>) ? (raw as { data?: ArrayBuffer }).data : undefined) as ArrayBuffer | undefined;
    const bytes = data ?? new ArrayBuffer(0);
    if (bytes.byteLength === 0) return { ok: false, code: 'GLB_EMPTY', message: 'GLTFExporter returned an empty buffer.' };
    return ok(bytes);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { ok: false, code: 'GLB_EXPORT_FAILED', message };
  }
}
