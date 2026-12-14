/** Small pure helpers for media (unit-tested). */

/** Target size keeping the aspect ratio; null when no resize is needed. */
export function fitWithin(width: number, height: number, max: number): { width: number } | { height: number } | null {
  if (width <= max && height <= max) return null;
  return width >= height ? { width: max } : { height: max };
}

/** "uit.edu.vn/x" → "https://uit.edu.vn/x"; anything that is not http(s) → null. */
export function normalizeUrl(raw: string): string | null {
  const s = raw.trim();
  if (!s) return null;
  const withScheme = /^https?:\/\//i.test(s) ? s : /^[\w-]+(\.[\w-]+)+(:\d+)?(\/|$)/.test(s) ? `https://${s}` : null;
  if (!withScheme) return null;
  try {
    const u = new URL(withScheme);
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : null;
  } catch {
    return null;
  }
}

/** "data:image/jpeg;base64,AAAA" → { mimeType, base64 }; anything else → null. */
export function splitDataUrl(dataUrl: string): { mimeType: string; base64: string } | null {
  const m = /^data:([\w.+-]+\/[\w.+-]+);base64,([A-Za-z0-9+/]+={0,2})$/.exec(dataUrl);
  return m ? { mimeType: m[1]!, base64: m[2]! } : null;
}

/** Decoded size of a base64 string, in bytes. */
export function base64Bytes(base64: string): number {
  const pad = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((base64.length * 3) / 4) - pad);
}
