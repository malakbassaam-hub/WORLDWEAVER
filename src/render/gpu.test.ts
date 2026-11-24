import { describe, expect, it } from 'vitest';
import { classifyGpu } from './gpu';

describe('classifyGpu', () => {
  it.each([
    ['ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)', 'software'],
    ['llvmpipe (LLVM 15.0.7, 256 bits)', 'software'],
    ['ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11 vs_5_0 ps_5_0, D3D11)', 'software'],
    ['ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0, D3D11)', 'hardware'],
    ['ANGLE (Intel, Intel(R) Iris(R) Xe Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)', 'hardware'],
    ['Apple M2', 'hardware'],
  ])('%s -> %s', (renderer, expected) => {
    expect(classifyGpu(renderer).class).toBe(expected);
  });

  it('is unknown when the renderer string is unavailable', () => {
    expect(classifyGpu(null)).toEqual({ class: 'unknown', renderer: null });
    expect(classifyGpu('  ')).toEqual({ class: 'unknown', renderer: null });
  });
});
