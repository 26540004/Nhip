/**
 * Maths for the clock time picker (TimeField › ClockPicker). One ring sets the minutes
 * (1 turn = 60) or, after tapping the hour digits, the hours (1 turn = 24). Minutes wrap inside
 * the hour (59 → 00 keeps the hour) and hours wrap inside the day. Pure functions, unit-tested.
 */
import { type TickKind, wrapDay } from './dial';

export type ClockUnit = 'minute' | 'hour';

export const STEPS_PER_TURN: Record<ClockUnit, number> = { minute: 60, hour: 24 };

/** A mouse-wheel notch (or this much trackpad scrolling) moves one step. */
export const WHEEL_STEP_PX = 40;
/** Vertical finger travel on the digits for one step. */
export const SWIPE_STEP_PX = 16;

const TAU = Math.PI * 2;

/** Angle of a point relative to the centre: 0 at 12 o'clock, growing clockwise, in [0, 2π). */
export function angleAt(dx: number, dy: number): number {
  const a = Math.atan2(dx, -dy);
  return a < 0 ? a + TAU : a;
}

/** Shortest signed turn from angle `a` to angle `b`, in (−π, π]. */
export function angleDelta(a: number, b: number): number {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d <= -Math.PI) d += TAU;
  return d;
}

/** Whole steps inside an accumulated turn (radians), and the rest to keep for the next move. */
export function takeSteps(accum: number, unit: ClockUnit): { steps: number; rest: number } {
  const size = TAU / STEPS_PER_TURN[unit];
  const steps = Math.trunc(accum / size) || 0; // never -0
  return { steps, rest: accum - steps * size };
}

/** Moves one unit of a minute-of-day by `delta` steps, wrapping without carrying into the other. */
export function stepTime(total: number, unit: ClockUnit, delta: number): number {
  const t = wrapDay(total);
  const h = Math.floor(t / 60);
  const m = t % 60;
  if (unit === 'minute') return h * 60 + ((((m + delta) % 60) + 60) % 60);
  return ((((h + delta) % 24) + 24) % 24) * 60 + m;
}

/** The unit's value (minute 0–59 or hour 0–23): its position on the ring, in steps from 12 o'clock. */
export function stepIndex(total: number, unit: ClockUnit): number {
  const t = wrapDay(total);
  return unit === 'minute' ? t % 60 : Math.floor(t / 60);
}

/** Sets the unit to the step under an angle (a tap on the ring), keeping the other unit. */
export function setFromAngle(total: number, unit: ClockUnit, angle: number): number {
  const n = STEPS_PER_TURN[unit];
  const index = Math.round((angle / TAU) * n) % n;
  return stepTime(total, unit, index - stepIndex(total, unit));
}

/** Short-way step difference between two values of a unit (for the direction of the glint). */
export function shortSteps(from: number, to: number, unit: ClockUnit): number {
  const n = STEPS_PER_TURN[unit];
  let d = (stepIndex(to, unit) - stepIndex(from, unit)) % n;
  if (d > n / 2) d -= n;
  if (d < -n / 2) d += n;
  return d;
}

/** Wheel delta in pixels (deltaMode 1 counts lines, 2 counts pages). */
export function wheelPixels(deltaY: number, deltaMode: number): number {
  return deltaMode === 1 ? deltaY * 16 : deltaMode === 2 ? deltaY * 400 : deltaY;
}

/**
 * One wheel event: scrolling up adds, down subtracts. A mouse notch gives one step however big
 * its delta; small trackpad deltas add up to WHEEL_STEP_PX first.
 */
export function wheelStep(accum: number, px: number): { step: -1 | 0 | 1; rest: number } {
  const total = accum + px;
  if (Math.abs(total) < WHEEL_STEP_PX) return { step: 0, rest: total };
  return { step: total < 0 ? 1 : -1, rest: 0 };
}

/** Steps for a vertical swipe on the digits since the last step (finger up = more). */
export function swipeSteps(dy: number): number {
  return 0 - Math.trunc(dy / SWIPE_STEP_PX); // 0 - x: never -0
}

/** Sound/haptic for a step: an hour step clicks harder, every fifth minute a little. */
export function clockTick(unit: ClockUnit, total: number): TickKind {
  if (unit === 'hour') return 'hour';
  return wrapDay(total) % 5 === 0 ? 'five' : 'one';
}
