/**
 * Software vs hardware WebGL (sprint 2026-11-24 §10). Performance and visual
 * results from software rasterisers (SwiftShader, llvmpipe, Microsoft Basic
 * Render Driver) must never be reported as real-GPU results.
 */
export type GpuClass = 'software' | 'hardware' | 'unknown';

export interface GpuInfo {
  readonly class: GpuClass;
  /** Unmasked renderer string when the browser exposes it; otherwise null. */
  readonly renderer: string | null;
}

const SOFTWARE = /swiftshader|llvmpipe|softpipe|software|basic render driver|mesa offscreen/i;

export function classifyGpu(renderer: string | null | undefined): GpuInfo {
  if (typeof renderer !== 'string' || renderer.trim().length === 0) return { class: 'unknown', renderer: null };
  const clean = renderer.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 200);
  return { class: SOFTWARE.test(clean) ? 'software' : 'hardware', renderer: clean };
}

/** Reads the renderer string of a live context (WEBGL_debug_renderer_info when available). */
export function gpuInfoOf(gl: WebGLRenderingContext | WebGL2RenderingContext): GpuInfo {
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const value = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    return classifyGpu(typeof value === 'string' ? value : null);
  } catch {
    return { class: 'unknown', renderer: null };
  }
}
