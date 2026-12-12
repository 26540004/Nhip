/** Month view for the date picker: 6 weeks × 7 days, weeks start on Monday (pure). */
import { addDaysToKey, type DateKey, weekdayOfKey } from './tz';

export interface YearMonth {
  year: number;
  /** 1–12 */
  month: number;
}

export function monthOf(key: DateKey): YearMonth {
  const [y, m] = key.split('-');
  return { year: Number(y), month: Number(m) };
}

export function addMonths(ym: YearMonth, delta: number): YearMonth {
  const i = ym.year * 12 + (ym.month - 1) + delta;
  return { year: Math.floor(i / 12), month: (i % 12) + 1 };
}

export function firstOfMonth(ym: YearMonth): DateKey {
  return `${ym.year}-${String(ym.month).padStart(2, '0')}-01`;
}

/** 42 days covering the month, starting on the Monday on or before the 1st. */
export function monthGrid(ym: YearMonth): DateKey[] {
  const first = firstOfMonth(ym);
  const back = (weekdayOfKey(first) + 6) % 7; // Monday = 0
  const start = addDaysToKey(first, -back);
  return Array.from({ length: 42 }, (_, i) => addDaysToKey(start, i));
}

export function inMonth(key: DateKey, ym: YearMonth): boolean {
  const k = monthOf(key);
  return k.year === ym.year && k.month === ym.month;
}
