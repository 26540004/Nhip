/**
 * The bubble's "open Ghi nhanh" gesture (pure, unit-tested), chosen in Cài đặt › Bong bóng nổi:
 *  - double: two taps within 350 ms, close together (default — hard to trigger by accident)
 *  - hold:   pressed for 450 ms without moving
 *  - single: one tap
 * A tap is a press released within 350 ms that moved no more than 12 px.
 */
import type { BubbleGesture } from '../../stores/prefs';

export const TAP_MS = 350;
export const DOUBLE_TAP_MS = 350;
export const DOUBLE_TAP_PX = 28;
export const HOLD_MS = 450;
export const SLOP_PX = 12;

export interface PointerSample {
  x: number;
  y: number;
  /** ms */
  t: number;
}

export interface Timers {
  set: (fn: () => void, ms: number) => unknown;
  clear: (id: unknown) => void;
}

const realTimers: Timers = {
  set: (fn, ms) => setTimeout(fn, ms),
  clear: (id) => clearTimeout(id as ReturnType<typeof setTimeout>),
};

const far = (a: PointerSample, b: PointerSample, px: number) => Math.hypot(a.x - b.x, a.y - b.y) > px;

export function createGesture(mode: () => BubbleGesture, onTrigger: () => void, timers: Timers = realTimers) {
  let down: PointerSample | null = null;
  let lastTap: PointerSample | null = null;
  let holdTimer: unknown = null;
  let held = false;

  const clearHold = () => {
    if (holdTimer != null) timers.clear(holdTimer);
    holdTimer = null;
  };

  return {
    down(p: PointerSample) {
      down = p;
      held = false;
      clearHold();
      if (mode() === 'hold') {
        holdTimer = timers.set(() => {
          holdTimer = null;
          held = true;
          down = null;
          onTrigger();
        }, HOLD_MS);
      }
    },
    move(p: PointerSample) {
      if (down && far(p, down, SLOP_PX)) {
        down = null;
        clearHold();
      }
    },
    up(p: PointerSample) {
      clearHold();
      const start = down;
      down = null;
      if (!start || held) return;
      const tap = p.t - start.t <= TAP_MS && !far(p, start, SLOP_PX);
      if (!tap) {
        lastTap = null;
        return;
      }
      const m = mode();
      if (m === 'single') onTrigger();
      else if (m === 'double') {
        if (lastTap && p.t - lastTap.t <= DOUBLE_TAP_MS && !far(p, lastTap, DOUBLE_TAP_PX)) {
          lastTap = null;
          onTrigger();
        } else lastTap = p;
      }
    },
    cancel() {
      down = null;
      lastTap = null;
      clearHold();
    },
  };
}
