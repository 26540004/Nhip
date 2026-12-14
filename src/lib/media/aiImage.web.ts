/**
 * Web version of aiImage.ts: draw the picture on a canvas (≤ 2048 px) and export a JPEG.
 * Also turns pasted / captured pictures (Blob, canvas) into the same shape.
 */
import { fitWithin, splitDataUrl } from './util';

export interface AiImage {
  /** data: URL, also used for the preview and for saving into a note. */
  uri: string;
  width: number;
  height: number;
  mimeType: 'image/jpeg';
  /** Base64 without the data: prefix. */
  base64: string;
}

export const AI_IMAGE_MAX_PX = 2048;
export const AI_IMAGE_MAX_BASE64 = 2_600_000;

function load(uri: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('image load failed'));
    img.src = uri;
  });
}

/** Any drawable (image, canvas, video frame) → JPEG within the size limits. */
export function encodeAiImage(source: CanvasImageSource, width: number, height: number): AiImage {
  for (const [max, quality] of [
    [AI_IMAGE_MAX_PX, 0.85],
    [1600, 0.75],
    [1200, 0.7],
  ] as const) {
    const size = fitWithin(width, height, max);
    const scale = size ? ('width' in size ? size.width / width : size.height / height) : 1;
    const w = Math.max(1, Math.round(width * scale));
    const h = Math.max(1, Math.round(height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('no canvas');
    // Screenshots with transparency would turn black in a JPEG.
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(source, 0, 0, w, h);
    const uri = canvas.toDataURL('image/jpeg', quality);
    const parts = splitDataUrl(uri);
    if (parts && parts.base64.length <= AI_IMAGE_MAX_BASE64)
      return { uri, width: w, height: h, mimeType: 'image/jpeg', base64: parts.base64 };
  }
  throw new Error('image too large');
}

export async function toAiImage(src: { uri: string; width?: number; height?: number }): Promise<AiImage> {
  const img = await load(src.uri);
  return encodeAiImage(img, img.naturalWidth || src.width || 1, img.naturalHeight || src.height || 1);
}

/** A pasted or copied picture (File / Blob from the clipboard). */
export async function blobToAiImage(blob: Blob): Promise<AiImage> {
  const url = URL.createObjectURL(blob);
  try {
    return await toAiImage({ uri: url });
  } finally {
    URL.revokeObjectURL(url);
  }
}
