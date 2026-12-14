/**
 * A picture for AI to read (Thêm nhanh / Ghi nhanh): ≤ 2048 px JPEG as base64, small enough for
 * the parse-task request (server cap ≈ 2 MB) yet sharp enough to read a screenshot's text.
 * iPhone: expo-image-manipulator. Web: aiImage.web.ts (canvas).
 */
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { fitWithin } from './util';

export interface AiImage {
  /** For previews (file: or data: URI). */
  uri: string;
  width: number;
  height: number;
  mimeType: 'image/jpeg';
  /** Base64 without the data: prefix. */
  base64: string;
}

export const AI_IMAGE_MAX_PX = 2048;
/** Stay under the server's limit with room to spare. */
export const AI_IMAGE_MAX_BASE64 = 2_600_000;

export async function toAiImage(src: { uri: string; width: number; height: number }): Promise<AiImage> {
  for (const [max, compress] of [
    [AI_IMAGE_MAX_PX, 0.85],
    [1600, 0.75],
    [1200, 0.7],
  ] as const) {
    const ctx = ImageManipulator.manipulate(src.uri);
    const size = fitWithin(src.width, src.height, max);
    if (size) ctx.resize(size);
    const ref = await ctx.renderAsync();
    const out = await ref.saveAsync({ compress, format: SaveFormat.JPEG, base64: true });
    if (out.base64 && out.base64.length <= AI_IMAGE_MAX_BASE64) {
      return { uri: out.uri, width: out.width, height: out.height, mimeType: 'image/jpeg', base64: out.base64 };
    }
  }
  throw new Error('image too large');
}

/** Pasted pictures exist on the web only (aiImage.web.ts); never called on iPhone. */
export async function blobToAiImage(_blob: Blob): Promise<AiImage> {
  throw new Error('web only');
}
