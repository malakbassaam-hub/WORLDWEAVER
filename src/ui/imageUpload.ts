/**
 * Image-guided generation (Master Engine Development Mission, P0, 2026-11-29): secure client-
 * side handling of an uploaded reference image before it is sent to the server.
 *
 * - Decodes through an `<img>`/canvas round-trip rather than trusting the file's declared type:
 *   a file that does not actually decode as an image is rejected here, before any network call.
 * - Downscales to a maximum dimension and re-encodes as JPEG, so a typical multi-megapixel phone
 *   photo becomes a small request body. This is ordinary image resizing for upload, not any kind
 *   of 3D reconstruction or analysis.
 * - Returns base64 (no `data:` prefix) ready for the `image-scene` endpoint's `image.data` field.
 */

export const MAX_UPLOAD_DIMENSION = 1024;
/** Matches server/director/imageScene.ts's IMAGE_SCENE_LIMITS.maxImageBytes decoded-size ceiling. */
export const MAX_ENCODED_IMAGE_BYTES = 2 * 1024 * 1024;

export type EncodeImageResult = { readonly ok: true; readonly mimeType: 'image/jpeg'; readonly data: string } | { readonly ok: false; readonly message: string };

/** Decodes `file` as an image, downscales it to at most `MAX_UPLOAD_DIMENSION` on its longest side, and re-encodes as JPEG. */
export async function encodeImageForUpload(file: Blob): Promise<EncodeImageResult> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return { ok: false, message: 'This file could not be read as an image. Choose a PNG or JPEG photo, sketch or drawing.' };
  }
  try {
    const scale = Math.min(1, MAX_UPLOAD_DIMENSION / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return { ok: false, message: 'The image could not be processed in this browser.' };
    ctx.drawImage(bitmap, 0, 0, width, height);
    // Quality 0.82 keeps enough visual detail for the model while staying well under the server's
    // decoded-size limit even for a full MAX_UPLOAD_DIMENSION-square image.
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.82));
    if (!blob) return { ok: false, message: 'The image could not be encoded in this browser.' };
    if (blob.size > MAX_ENCODED_IMAGE_BYTES) return { ok: false, message: 'The image is still too large after compression. Try a smaller or simpler image.' };
    const data = await blobToBase64(blob);
    return { ok: true, mimeType: 'image/jpeg', data };
  } finally {
    bitmap.close();
  }
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result;
      if (typeof result !== 'string') {
        reject(new Error('Unexpected FileReader result.'));
        return;
      }
      // result is "data:image/jpeg;base64,AAAA..."; strip the prefix.
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(reader.error ?? new Error('Could not read the image.'));
    reader.readAsDataURL(blob);
  });
}
