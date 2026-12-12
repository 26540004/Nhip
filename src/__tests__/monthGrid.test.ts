import { addMonths, firstOfMonth, inMonth, monthGrid, monthOf } from '../lib/time/monthGrid';
import { weekdayOfKey } from '../lib/time/tz';

describe('date picker month grid', () => {
  it('six Monday-first weeks covering the month', () => {
    const g = monthGrid({ year: 2026, month: 12 }); // 1/12/2026 is a Tuesday
    expect(g).toHaveLength(42);
    expect(g[0]).toBe('2026-11-30');
    expect(g[1]).toBe('2026-12-01');
    expect(g[41]).toBe('2027-01-10');
    for (let w = 0; w < 6; w++) expect(weekdayOfKey(g[w * 7]!)).toBe(1);
  });

  it('a month that starts on Monday or Sunday', () => {
    expect(monthGrid({ year: 2026, month: 6 })[0]).toBe('2026-06-01'); // Monday
    expect(monthGrid({ year: 2026, month: 11 })[0]).toBe('2026-10-26'); // 1/11/2026 is a Sunday
  });

  it('leap February fits', () => {
    const g = monthGrid({ year: 2028, month: 2 });
    expect(g).toContain('2028-02-29');
    expect(g.filter((k) => inMonth(k, { year: 2028, month: 2 }))).toHaveLength(29);
  });

  it('moves across years', () => {
    expect(addMonths({ year: 2026, month: 12 }, 1)).toEqual({ year: 2027, month: 1 });
    expect(addMonths({ year: 2027, month: 1 }, -1)).toEqual({ year: 2026, month: 12 });
    expect(addMonths({ year: 2026, month: 3 }, -15)).toEqual({ year: 2024, month: 12 });
    expect(monthOf('2026-12-11')).toEqual({ year: 2026, month: 12 });
    expect(firstOfMonth({ year: 2027, month: 2 })).toBe('2027-02-01');
  });
});
