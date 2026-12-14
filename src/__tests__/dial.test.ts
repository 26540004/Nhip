/** Time helpers shared by the clock picker, and the "Gõ giờ" parser. */
import { dayPart, formatHHmm, parseTypedTime, tickKind, wrapDay } from '../lib/time/dial';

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

it('wraps around midnight', () => {
  expect(wrapDay(-1)).toBe(1439);
  expect(wrapDay(1440)).toBe(0);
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
