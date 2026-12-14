/** The floating bubble (and Ghi nhanh inside it) exists in the web version on computers only. */
export const bubbleSupported = false;

export async function openBubble(_opts: { note?: boolean } = {}): Promise<boolean> {
  return false;
}
