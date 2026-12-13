import {
  advance,
  clampSetting,
  DEFAULT_POMODORO,
  formatClock,
  initialTimer,
  isDue,
  LIMITS,
  matchPreset,
  nextPhase,
  POMODORO_PRESETS,
  pause,
  progress,
  remainingMs,
  reset,
  start,
} from '../features/pomodoro/logic';

const MIN = 60_000;
const s = DEFAULT_POMODORO;
const T0 = Date.UTC(2026, 11, 11, 2, 0);

describe('pomodoro timer', () => {
  it('starts as a paused 25-minute focus session', () => {
    const t = initialTimer(s);
    expect(t).toEqual({ phase: 'focus', round: 1, running: false, endsAt: null, remainingMs: 25 * MIN });
    expect(formatClock(remainingMs(t, T0))).toBe('25:00');
  });

  it('counts down from timestamps, pauses and resumes where it was', () => {
    const run = start(initialTimer(s), T0);
    expect(run.endsAt).toBe(T0 + 25 * MIN);
    expect(remainingMs(run, T0 + 10 * MIN)).toBe(15 * MIN);
    expect(progress(run, s, T0 + 10 * MIN)).toBeCloseTo(0.4);
    const held = pause(run, T0 + 10 * MIN);
    expect(held.running).toBe(false);
    expect(remainingMs(held, T0 + 60 * MIN)).toBe(15 * MIN); // time stands still while paused
    const again = start(held, T0 + 60 * MIN);
    expect(again.endsAt).toBe(T0 + 75 * MIN);
    expect(isDue(again, T0 + 75 * MIN - 1)).toBe(false);
    expect(isDue(again, T0 + 75 * MIN)).toBe(true);
    expect(remainingMs(again, T0 + 99 * MIN)).toBe(0); // never negative
  });

  it('start/pause are idempotent and reset restores the phase length', () => {
    const run = start(initialTimer(s), T0);
    expect(start(run, T0 + MIN)).toBe(run);
    const held = pause(run, T0 + 5 * MIN);
    expect(pause(held, T0 + 6 * MIN)).toBe(held);
    expect(reset(held, s)).toEqual({ ...held, running: false, endsAt: null, remainingMs: 25 * MIN });
  });

  it('short breaks between sessions, a long one after the set, then a new set', () => {
    const seq: string[] = [];
    let t: { phase: 'focus' | 'short' | 'long'; round: number } = { phase: 'focus', round: 1 };
    for (let i = 0; i < 9; i++) {
      seq.push(`${t.phase}${t.round}`);
      t = nextPhase(t, s);
    }
    expect(seq).toEqual(['focus1', 'short1', 'focus2', 'short2', 'focus3', 'short3', 'focus4', 'long4', 'focus1']);
  });

  it('a finished focus session starts the break by itself only with autoBreak', () => {
    const due = { ...start(initialTimer(s), T0), endsAt: T0 + 25 * MIN };
    const auto = advance(due, s, T0 + 25 * MIN, { auto: true });
    expect(auto).toEqual({ phase: 'short', round: 1, running: true, endsAt: T0 + 30 * MIN, remainingMs: 5 * MIN });
    const manual = advance(due, { ...s, autoBreak: false }, T0 + 25 * MIN, { auto: true });
    expect(manual.running).toBe(false);
    // "Sang phiên kế" (skip) never starts the next phase by itself.
    expect(advance(due, s, T0, { auto: false }).running).toBe(false);
  });

  it('the next focus session always waits for the user', () => {
    const brk = { phase: 'short' as const, round: 1, running: true, endsAt: T0, remainingMs: 0 };
    expect(advance(brk, s, T0, { auto: true })).toEqual({ phase: 'focus', round: 2, running: false, endsAt: null, remainingMs: 25 * MIN });
  });

  it('settings stay in their limits', () => {
    expect(clampSetting('focusMin', 1)).toBe(5);
    expect(clampSetting('focusMin', 500)).toBe(90);
    expect(clampSetting('shortMin', 4.6)).toBe(5);
    expect(clampSetting('rounds', 1)).toBe(2);
  });

  it('formats the clock, rounding up partial seconds', () => {
    expect(formatClock(0)).toBe('00:00');
    expect(formatClock(59_001)).toBe('01:00');
    expect(formatClock(61_000)).toBe('01:01');
    expect(formatClock(90 * MIN)).toBe('90:00');
  });
});

describe('pomodoro presets', () => {
  it('every preset fits the limits of the steppers', () => {
    for (const { lengths } of POMODORO_PRESETS) {
      for (const key of Object.keys(LIMITS) as (keyof typeof LIMITS)[]) {
        expect(clampSetting(key, lengths[key])).toBe(lengths[key]);
      }
    }
  });

  it('knows which preset the current lengths are, and none after a manual change', () => {
    expect(matchPreset(DEFAULT_POMODORO)).toBe('classic');
    expect(matchPreset({ focusMin: 52, shortMin: 17, longMin: 30, rounds: 3 })).toBe('desktime');
    expect(matchPreset({ ...DEFAULT_POMODORO, focusMin: 30 })).toBeNull();
  });
});
