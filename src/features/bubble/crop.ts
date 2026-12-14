/** Crop maths for Ghi nhanh's screenshot preview (pure, unit-tested). */
export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * A selection drawn on the shown picture (CSS px) → whole pixels of the full-size picture.
 * The picture is shown `object-fit: contain` inside `shown`, so letterboxing is removed first.
 * Returns null when the selection is smaller than 8 × 8 source px.
 */
export function cropRect(sel: Rect, shown: { width: number; height: number }, source: { width: number; height: number }): Rect | null {
  if (!shown.width || !shown.height || !source.width || !source.height) return null;
  const scale = Math.min(shown.width / source.width, shown.height / source.height);
  const offX = (shown.width - source.width * scale) / 2;
  const offY = (shown.height - source.height * scale) / 2;
  const x0 = Math.max(0, Math.floor((sel.x - offX) / scale));
  const y0 = Math.max(0, Math.floor((sel.y - offY) / scale));
  const x1 = Math.min(source.width, Math.ceil((sel.x + sel.width - offX) / scale));
  const y1 = Math.min(source.height, Math.ceil((sel.y + sel.height - offY) / scale));
  if (x1 - x0 < 8 || y1 - y0 < 8) return null;
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}
