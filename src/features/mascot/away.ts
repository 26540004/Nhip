/** "Lâu chưa mở": how long away counts as a while (pure, no app imports). */
export const RETURN_AFTER_MS = 3 * 24 * 60 * 60 * 1000;

/** True when the last visit was long enough ago to greet. */
export function isLongAway(lastActiveAt: number | null, now: number): boolean {
  return lastActiveAt != null && now - lastActiveAt >= RETURN_AFTER_MS;
}
