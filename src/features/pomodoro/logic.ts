/**
 * Pomodoro, pure: phases, lengths, what comes next, remaining time. The store keeps only
 * timestamps (`endsAt`), so the timer is right after a reload or a sleeping tab.
 */
export type Phase = 'focus' | 'short' | 'long';

export interface PomodoroSettings {
  focusMin: number;
  shortMin: number;
  longMin: number;
  /** Focus sessions before a long break. */
  rounds: number;
  /** Start the break by itself when a focus session ends. */
  autoBreak: boolean;
}

export const DEFAULT_POMODORO: PomodoroSettings = { focusMin: 25, shortMin: 5, longMin: 15, rounds: 4, autoBreak: true };

export const LIMITS = { focusMin: [5, 90], shortMin: [1, 30], longMin: [5, 60], rounds: [2, 8] } as const;

export type PresetId = 'classic' | 'study50' | 'desktime' | 'ultradian';
export type Lengths = Pick<PomodoroSettings, 'focusMin' | 'shortMin' | 'longMin' | 'rounds'>;

/** One-tap time sets with a known basis (names and reasons live in vi.pomodoroSettings.presets). */
export const POMODORO_PRESETS: readonly { id: PresetId; lengths: Lengths }[] = [
  { id: 'classic', lengths: { focusMin: 25, shortMin: 5, longMin: 15, rounds: 4 } },
  { id: 'study50', lengths: { focusMin: 50, shortMin: 10, longMin: 20, rounds: 3 } },
  { id: 'desktime', lengths: { focusMin: 52, shortMin: 17, longMin: 30, rounds: 3 } },
  { id: 'ultradian', lengths: { focusMin: 90, shortMin: 20, longMin: 30, rounds: 2 } },
];

/** The preset these settings match exactly, if any. */
export function matchPreset(s: Lengths): PresetId | null {
  return (
    POMODORO_PRESETS.find(
      (p) =>
        p.lengths.focusMin === s.focusMin &&
        p.lengths.shortMin === s.shortMin &&
        p.lengths.longMin === s.longMin &&
        p.lengths.rounds === s.rounds,
    )?.id ?? null
  );
}

export interface TimerState {
  phase: Phase;
  /** Number of the focus session in the current set (1…rounds). */
  round: number;
  running: boolean;
  /** When the running phase ends (ms). */
  endsAt: number | null;
  /** Time left while paused (ms). */
  remainingMs: number;
}

const MIN = 60_000;

export function clampSetting(key: keyof typeof LIMITS, value: number): number {
  const [lo, hi] = LIMITS[key];
  return Math.min(hi, Math.max(lo, Math.round(value)));
}

export function phaseMs(phase: Phase, s: PomodoroSettings): number {
  return (phase === 'focus' ? s.focusMin : phase === 'short' ? s.shortMin : s.longMin) * MIN;
}

export function initialTimer(s: PomodoroSettings): TimerState {
  return { phase: 'focus', round: 1, running: false, endsAt: null, remainingMs: phaseMs('focus', s) };
}

export function remainingMs(t: TimerState, now: number): number {
  return t.running && t.endsAt != null ? Math.max(0, t.endsAt - now) : t.remainingMs;
}

/** 0 → 1 over the phase. */
export function progress(t: TimerState, s: PomodoroSettings, now: number): number {
  const total = phaseMs(t.phase, s);
  return total > 0 ? Math.min(1, Math.max(0, 1 - remainingMs(t, now) / total)) : 0;
}

export function start(t: TimerState, now: number): TimerState {
  if (t.running) return t;
  return { ...t, running: true, endsAt: now + t.remainingMs };
}

export function pause(t: TimerState, now: number): TimerState {
  if (!t.running) return t;
  return { ...t, running: false, endsAt: null, remainingMs: remainingMs(t, now) };
}

export function reset(t: TimerState, s: PomodoroSettings): TimerState {
  return { ...t, running: false, endsAt: null, remainingMs: phaseMs(t.phase, s) };
}

/** The phase after this one: short breaks between focus sessions, a long one after the set. */
export function nextPhase(t: Pick<TimerState, 'phase' | 'round'>, s: PomodoroSettings): { phase: Phase; round: number } {
  if (t.phase === 'focus') return { phase: t.round >= s.rounds ? 'long' : 'short', round: t.round };
  return { phase: 'focus', round: t.phase === 'long' ? 1 : t.round + 1 };
}

/**
 * Move on (time is up, or "Sang phiên kế"). After focus the break starts by itself when
 * `autoBreak` (and the timer was running); a new focus session always waits for the user.
 */
export function advance(t: TimerState, s: PomodoroSettings, now: number, opts: { auto: boolean }): TimerState {
  const n = nextPhase(t, s);
  const ms = phaseMs(n.phase, s);
  const run = opts.auto && n.phase !== 'focus' && s.autoBreak;
  return { phase: n.phase, round: n.round, running: run, endsAt: run ? now + ms : null, remainingMs: ms };
}

/** True when a running phase has reached its end. */
/** A session is under way: running, paused part-way, or past the first focus phase. */
export function sessionActive(t: TimerState, s: PomodoroSettings, now: number): boolean {
  return t.running || t.round > 1 || t.phase !== 'focus' || remainingMs(t, now) < phaseMs(t.phase, s);
}

export function isDue(t: TimerState, now: number): boolean {
  return t.running && t.endsAt != null && now >= t.endsAt;
}

/** "24:59" */
export function formatClock(ms: number): string {
  const total = Math.ceil(ms / 1000);
  const m = Math.floor(total / 60);
  const sec = total % 60;
  return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}
