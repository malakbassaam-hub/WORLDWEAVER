// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { encodeImageForUpload, MAX_ENCODED_IMAGE_BYTES, MAX_UPLOAD_DIMENSION } from './imageUpload';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('encodeImageForUpload', () => {
  it('rejects a corrupt or non-image blob cleanly before any network call', async () => {
    vi.stubGlobal('createImageBitmap', vi.fn().mockRejectedValue(new Error('Invalid image')));
    const result = await encodeImageForUpload(new Blob(['not-an-image'], { type: 'text/plain' }));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.message).toMatch(/could not be read as an image/i);
  });

  it('downscales oversized images to at most MAX_UPLOAD_DIMENSION and strips the data: prefix', async () => {
    const close = vi.fn();
    vi.stubGlobal('createImageBitmap', vi.fn().mockResolvedValue({ width: 4096, height: 2048, close }));

    const drawImage = vi.fn();
    const fakeCanvas = {
      width: 0,
      height: 0,
      getContext: vi.fn().mockReturnValue({ drawImage }),
      toBlob: vi.fn((cb: (b: Blob | null) => void, type: string, quality: number) => {
        expect(type).toBe('image/jpeg');
        expect(quality).toBe(0.82);
        cb(new Blob(['abc'], { type: 'image/jpeg' }));
      }),
    };
    const origCreate = document.createElement.bind(document);
    vi.spyOn(document, 'createElement').mockImplementation(((tag: string) => {
      if (tag === 'canvas') return fakeCanvas as unknown as HTMLCanvasElement;
      return origCreate(tag);
    }) as typeof document.createElement);

    const result = await encodeImageForUpload(new Blob(['raw'], { type: 'image/png' }));
    expect(close).toHaveBeenCalledTimes(1);
    expect(fakeCanvas.width).toBe(MAX_UPLOAD_DIMENSION);
    expect(fakeCanvas.height).toBe(MAX_UPLOAD_DIMENSION / 2);
    expect(drawImage).toHaveBeenCalledTimes(1);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.mimeType).toBe('image/jpeg');
    expect(result.data).not.toContain('data:');
    expect(result.data.length).toBeGreaterThan(0);
  });

  it('rejects an encoded image that still exceeds MAX_ENCODED_IMAGE_BYTES', async () => {
    const close = vi.fn();
    vi.stubGlobal('createImageBitmap', vi.fn().mockResolvedValue({ width: 1024, height: 1024, close }));
    const fakeCanvas = {
      width: 0,
      height: 0,
      getContext: vi.fn().mockReturnValue({ drawImage: vi.fn() }),
      toBlob: vi.fn((cb: (b: Blob | null) => void) => {
        cb({ size: MAX_ENCODED_IMAGE_BYTES + 1 } as unknown as Blob);
      }),
    };
    const origCreate = document.createElement.bind(document);
    vi.spyOn(document, 'createElement').mockImplementation(((tag: string) => {
      if (tag === 'canvas') return fakeCanvas as unknown as HTMLCanvasElement;
      return origCreate(tag);
    }) as typeof document.createElement);

    const result = await encodeImageForUpload(new Blob(['big'], { type: 'image/png' }));
    expect(close).toHaveBeenCalledTimes(1);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.message).toMatch(/too large/i);
  });
});
