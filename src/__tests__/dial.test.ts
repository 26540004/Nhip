/** Rotary time dial maths and the "Gõ giờ" parser. */
import {
  dayPart,
  formatHHmm,
  knobDelta,
  minuteFromPoint,
  parseTypedTime,
  pointForMinute,
  tickKind,
  withMinute,
  wrapDay,
} from '../lib/time/dial';

describe('parseTypedTime', () => {
  it.each([
    ['9:07', 9 * 60 + 7],
    ['09:07', 9 * 60 + 7],
    ['9h07', 9 * 60 + 7],
    ['9g30', 9 * 60 + 30],
    ['9.07', 9 * 60 + 7],
    ['21h', 21 * 60],
    ['21h30', 21 * 60 + 30],
    ['21 h 30', 21 * 60 + 30],
    ['907', 9 * 60 + 7],
    ['0907', 9 * 60 + 7],
    ['2359', 23 * 60 + 59],
    ['9', 9 * 60],
    ['0', 0],
    ['9:7', 9 * 60 + 7],
  ])('%s', (input, expected) => {
    expect(parseTypedTime(input)).toBe(expected);
  });

  it.each(['', '  ', '24:00', '9:60', '2460', 'abc', '9:07pm', '12345', '-1'])('rejects %p', (input) => {
    expect(parseTypedTime(input)).toBeNull();
  });
});

describe('dial geometry', () => {
  it('reads the minute under a point (12 o’clock = 0, clockwise)', () => {
    expect(minuteFromPoint(0, -100)).toBe(0);
    expect(minuteFromPoint(100, 0)).toBe(15);
    expect(minuteFromPoint(0, 100)).toBe(30);
    expect(minuteFromPoint(-100, 0)).toBe(45);
    expect(minuteFromPoint(-1, -100)).toBe(0); // just left of 12 rounds to 0, not 60
  });

  it('puts minutes back where they came from', () => {
    for (const m of [0, 7, 15, 33, 59]) {
      const p = pointForMinute(m, 112);
      expect(minuteFromPoint(p.x, p.y)).toBe(m);
    }
  });

  it('turning past 12 carries into the next/previous hour', () => {
    expect(knobDelta(58, 2)).toBe(4);
    expect(knobDelta(2, 58)).toBe(-4);
    expect(knobDelta(10, 20)).toBe(10);
    expect(wrapDay(9 * 60 + 58 + knobDelta(58, 2))).toBe(10 * 60 + 2);
    expect(wrapDay(-1)).toBe(1439);
    expect(wrapDay(1440)).toBe(0);
  });

  it('a tap keeps the hour and sets the minute', () => {
    expect(withMinute(9 * 60 + 7, 45)).toBe(9 * 60 + 45);
    expect(withMinute(23 * 60 + 59, 0)).toBe(23 * 60);
  });
});

describe('tick sounds', () => {
  it('a louder tick on the hour, a medium one every 5 minutes', () => {
    expect(tickKind(9 * 60 + 59, 10 * 60)).toBe('hour');
    expect(tickKind(9 * 60 + 4, 9 * 60 + 5)).toBe('five');
    expect(tickKind(9 * 60 + 5, 9 * 60 + 6)).toBe('one');
    expect(tickKind(0, 1439)).toBe('hour');
  });
});

it('labels the part of the day and formats HH:mm', () => {
  expect([dayPart(7), dayPart(11), dayPart(14), dayPart(20)]).toEqual(['sáng', 'trưa', 'chiều', 'tối']);
  expect(formatHHmm(9 * 60 + 7)).toBe('09:07');
  expect(formatHHmm(-1)).toBe('23:59');
});
