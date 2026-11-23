/**
 * WebGL probe hygiene (Phase 3): the probe's throwaway context must be
 * released at once, so repeated session starts cannot pile up live contexts
 * and make the browser evict the studio's real viewport.
 */
import { describe, expect, it, vi } from 'vitest';
import { probeWebGL } from './SceneRenderer';

function fakeCanvas(supports: { webgl2: boolean; webgl1: boolean }) {
  const loseContext = vi.fn();
  const gl = { getExtension: (name: string) => (name === 'WEBGL_lose_context' ? { loseContext } : null) };
  const canvas = { getContext: (kind: string) => ((kind === 'webgl2' && supports.webgl2) || (kind === 'webgl' && supports.webgl1) ? gl : null) };
  return { canvas, loseContext };
}

describe('probeWebGL', () => {
  it('releases its own throwaway context (WebGL2 and WebGL1)', () => {
    for (const supports of [{ webgl2: true, webgl1: true }, { webgl2: false, webgl1: true }]) {
      const fake = fakeCanvas(supports);
      // Unit tests run in Node: provide just the document.createElement the probe uses.
      vi.stubGlobal('document', { createElement: () => fake.canvas });
      const probe = probeWebGL();
      vi.unstubAllGlobals();
      expect(probe.webgl1).toBe(true);
      expect(probe.webgl2).toBe(supports.webgl2);
      expect(fake.loseContext).toHaveBeenCalledTimes(1);
    }
  });

  it('never releases a context on a canvas the caller passed in', () => {
    const fake = fakeCanvas({ webgl2: true, webgl1: true });
    probeWebGL(fake.canvas as unknown as HTMLCanvasElement);
    expect(fake.loseContext).not.toHaveBeenCalled();
  });

  it('reports a device/browser limitation when no context can be created', () => {
    const fake = fakeCanvas({ webgl2: false, webgl1: false });
    const probe = probeWebGL(fake.canvas as unknown as HTMLCanvasElement);
    expect(probe).toMatchObject({ webgl1: false, webgl2: false });
    expect(probe.reason).toMatch(/hardware acceleration/);
  });
});
