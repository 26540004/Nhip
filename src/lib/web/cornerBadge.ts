/**
 * Free Netlify projects show a "Powered by Netlify" badge fixed in the bottom-right corner of
 * every page. We must not hide it, so instead we measure it and keep our own buttons (tab bar,
 * sheet actions, toasts) above it. When the visitor dismisses the badge, the space goes away.
 *
 * Pure part: given the fixed-position boxes found on the page, how much bottom space to keep.
 */
export interface Box {
  top: number;
  left: number;
  right: number;
  bottom: number;
}

/** Gap kept between the badge and our content. */
export const BADGE_GAP = 6;

/**
 * Bottom inset for small boxes anchored to the bottom-right corner. Full-screen layers
 * (our own modals, overlays) and anything not touching the corner are ignored.
 */
export function cornerInset(boxes: readonly Box[], viewport: { width: number; height: number }): number {
  let inset = 0;
  for (const b of boxes) {
    const w = b.right - b.left;
    const h = b.bottom - b.top;
    if (w <= 0 || h <= 0) continue;
    if (w > viewport.width * 0.6 || h > viewport.height * 0.4) continue; // a page layer, not a badge
    if (viewport.width - b.right > 48 || viewport.height - b.bottom > 48) continue; // not in the corner
    inset = Math.max(inset, Math.ceil(viewport.height - b.top + BADGE_GAP));
  }
  return inset;
}
