/** Clock time picker maths: one ring for minutes or hours, no carry, wheel and swipe steps. */
import {
  angleAt,
  angleDelta,
  clockTick,
  setFromAngle,
  shortSteps,
  stepIndex,
  stepTime,
  swipeSteps,
  takeSteps,
  wheelPixels,
  wheelStep,
} from '../lib/time/clock';

const at = (h: number, m: number) => h * 60 + m;
const deg = (d: number) => (d * Math.PI) / 180;

describe('clock picker maths', () => {
  it('angles start at 12 o’clock and grow clockwise', () => {
    expect(angleAt(0, -10)).toBeCloseTo(0);
    expect(angleAt(10, 0)).toBeCloseTo(deg(90));
    expect(angleAt(0, 10)).toBeCloseTo(deg(180));
    expect(angleAt(-10, 0)).toBeCloseTo(deg(270));
  });

  it('turning past 12 o’clock is a small step, not a full turn back', () => {
    expect(angleDelta(deg(355), deg(5))).toBeCloseTo(deg(10));
    expect(angleDelta(deg(5), deg(355))).toBeCloseTo(deg(-10));
  });

  it('a minute is 6°, an hour is 15°; the rest carries to the next move', () => {
    expect(takeSteps(deg(13), 'minute').steps).toBe(2);
    expect(takeSteps(deg(13), 'minute').rest).toBeCloseTo(deg(1));
    expect(takeSteps(deg(-13), 'minute').steps).toBe(-2);
    expect(takeSteps(deg(14), 'hour').steps).toBe(0);
    expect(takeSteps(deg(31), 'hour').steps).toBe(2);
  });

  it('minutes wrap inside the hour (59 → 00 keeps 8 o’clock); hours wrap inside the day', () => {
    expect(stepTime(at(8, 59), 'minute', 1)).toBe(at(8, 0));
    expect(stepTime(at(8, 0), 'minute', -1)).toBe(at(8, 59));
    expect(stepTime(at(23, 30), 'hour', 1)).toBe(at(0, 30));
    expect(stepTime(at(0, 30), 'hour', -2)).toBe(at(22, 30));
    expect(stepTime(at(8, 15), 'minute', 120)).toBe(at(8, 15));
  });

  it('a tap on the ring sets that unit only', () => {
    expect(setFromAngle(at(8, 10), 'minute', deg(90))).toBe(at(8, 15));
    expect(setFromAngle(at(8, 10), 'hour', deg(180))).toBe(at(12, 10));
    expect(setFromAngle(at(8, 10), 'minute', deg(359))).toBe(at(8, 0));
    expect(stepIndex(at(14, 45), 'minute')).toBe(45);
    expect(stepIndex(at(14, 45), 'hour')).toBe(14);
  });

  it('the glint goes the short way round', () => {
    expect(shortSteps(at(8, 55), at(8, 5), 'minute')).toBe(10);
    expect(shortSteps(at(8, 5), at(8, 55), 'minute')).toBe(-10);
    expect(shortSteps(at(23, 0), at(1, 0), 'hour')).toBe(2);
  });

  it('wheel: one notch = one step (up adds); trackpad deltas add up first', () => {
    expect(wheelStep(0, -100)).toEqual({ step: 1, rest: 0 });
    expect(wheelStep(0, 100)).toEqual({ step: -1, rest: 0 });
    expect(wheelStep(0, wheelPixels(3, 1))).toEqual({ step: -1, rest: 0 });
    const a = wheelStep(0, -15);
    expect(a.step).toBe(0);
    const b = wheelStep(a.rest, -15);
    expect(b.step).toBe(0);
    expect(wheelStep(b.rest, -15).step).toBe(1);
  });

  it('swipe on the digits: finger up adds, every 16 px', () => {
    expect(swipeSteps(-16)).toBe(1);
    expect(swipeSteps(-40)).toBe(2);
    expect(swipeSteps(20)).toBe(-1);
    expect(swipeSteps(10)).toBe(0);
  });

  it('ticks: hours click hard, every fifth minute softer', () => {
    expect(clockTick('hour', at(9, 0))).toBe('hour');
    expect(clockTick('minute', at(9, 10))).toBe('five');
    expect(clockTick('minute', at(9, 11))).toBe('one');
  });
});
