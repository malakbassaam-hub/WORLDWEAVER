/**
 * GLB export via the installed Three.js GLTFExporter.
 *
 * Walks a live `THREE.Scene` (or any `Object3D`/array of them) and returns the
 * binary glTF (`.glb`) buffer. The studio calls this through the renderer scene;
 * the exporter handles node flattening, material translation and buffer packing.
 *
 * The exporter's `parseAsync(input, { binary: true })` resolves with an
 * `ArrayBuffer` for the GLB container (magic `glTF`, version 2). Passing an
 * array of objects (rather than the live scene) lets the caller export exactly
 * the entity/terrain roots without reparenting them out of the render scene.
 */
import type * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';

export type GltfExportFailure = { readonly ok: false; readonly code: string; readonly message: string };
export type GltfExportSuccess = { readonly ok: true; readonly data: ArrayBuffer; readonly mime: 'model/gltf-binary' };

/** Minimal exporter surface: the real `GLTFExporter` satisfies this. */
export interface GltfExporterLike {
  parseAsync(input: unknown, options?: unknown): Promise<unknown>;
}

export interface GltfExportDeps {
  readonly exporter?: GltfExporterLike;
}

const defaultExporter: GltfExporterLike = new GLTFExporter();

const ok = (data: ArrayBuffer): GltfExportSuccess => ({ ok: true, data, mime: 'model/gltf-binary' });

/**
 * Exports `input` (a scene, a single object, or an array of objects) to a GLB
 * `ArrayBuffer`. Never throws: failures are returned as a typed result so the
 * UI can toast a reason instead of crashing the download action.
 */
export async function exportSceneToGltf(
  input: THREE.Scene | THREE.Object3D | readonly THREE.Object3D[],
  deps: GltfExportDeps = {},
): Promise<GltfExportSuccess | GltfExportFailure> {
  const exporter = deps.exporter ?? defaultExporter;
  try {
    const raw = (await exporter.parseAsync(input, { binary: true })) as unknown;
    const data = raw instanceof ArrayBuffer ? raw : undefined;
    if (!data || data.byteLength === 0) {
      return { ok: false, code: 'GLB_EMPTY', message: 'GLTFExporter returned an empty buffer.' };
    }
    return ok(data);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { ok: false, code: 'GLB_EXPORT_FAILED', message };
  }
}