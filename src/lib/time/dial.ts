/**
 * Maths for the rotary time dial (TimeField). One turn of the knob = 60 minutes; going past
 * 12 o'clock carries into the next/previous hour, like turning an air-conditioner knob.
 * Pure functions, unit-tested.
 */
export const DAY_MINUTES = 1440;

export type TickKind = 'one' | 'five' | 'hour';
export type DayPart = 'sáng' | 'trưa' | 'chiều' | 'tối';

/** Keeps a minute-of-day inside 00:00–23:59 (wrapping around midnight). */
export function wrapDay(total: number): number {
  return ((Math.round(total) % DAY_MINUTES) + DAY_MINUTES) % DAY_MINUTES;
}

/** Minute (0–59) under a point given relative to the dial centre (y grows downwards). */
export function minuteFromPoint(dx: number, dy: number): number {
  let a = Math.atan2(dx, -dy);
  if (a < 0) a += Math.PI * 2;
  return Math.round((a / (Math.PI * 2)) * 60) % 60;
}

/** Signed change between two knob positions, taking the short way round (−30…30). */
export function knobDelta(prev: number, next: number): number {
  let d = next - prev;
  if (d > 30) d -= 60;
  if (d < -30) d += 60;
  return d;
}

/** What to sound when the value moves from `prev` to `next`. */
export function tickKind(prev: number, next: number): TickKind {
  if (Math.floor(wrapDay(prev) / 60) !== Math.floor(wrapDay(next) / 60)) return 'hour';
  return wrapDay(next) % 5 === 0 ? 'five' : 'one';
}

/** Sets the minute of `total` to `minute`, keeping its hour (a tap on the dial). */
export function withMinute(total: number, minute: number): number {
  return Math.floor(wrapDay(total) / 60) * 60 + (((minute % 60) + 60) % 60);
}

/** Point on the dial for a minute, relative to the centre. */
export function pointForMinute(minute: number, radius: number): { x: number; y: number } {
  const a = (minute * 6 * Math.PI) / 180;
  return { x: radius * Math.sin(a), y: -radius * Math.cos(a) };
}

export function dayPart(hour: number): DayPart {
  if (hour < 11) return 'sáng';
  if (hour < 13) return 'trưa';
  if (hour < 18) return 'chiều';
  return 'tối';
}

/**
 * Typed time → minute of day, or null. Accepts what people type in a hurry:
 * "9:07", "9h07", "9g30", "9.07", "21h", "907", "0907", "9", "21 h 30".
 */
export function parseTypedTime(input: string): number | null {
  const s = input.trim().toLowerCase().replace(/\s+/g, '');
  if (!s) return null;
  let h: number;
  let m: number;
  const sep = /^(\d{1,2})[:hg.](\d{1,2})?$/.exec(s);
  if (sep) {
    h = Number(sep[1]);
    m = sep[2] ? Number(sep[2]) : 0; // "9:7" → 09:07
  } else if (/^\d{3,4}$/.test(s)) {
    h = Number(s.slice(0, s.length - 2));
    m = Number(s.slice(-2));
  } else if (/^\d{1,2}$/.test(s)) {
    h = Number(s);
    m = 0;
  } else return null;
  return h < 24 && m < 60 ? h * 60 + m : null;
}

export function formatHHmm(total: number): string {
  const t = wrapDay(total);
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
}
