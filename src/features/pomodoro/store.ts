/**
 * The running Pomodoro, kept on this device (survives reloads and tab switches). Lengths and
 * "Dùng Pomodoro với lịch" live in prefs (Cài đặt › Pomodoro).
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { usePrefsStore } from '../../stores/prefs';
import { advance, DEFAULT_POMODORO, initialTimer, pause, phaseMs, reset, start, type TimerState } from './logic';

export type AmbientSound = 'off' | 'white' | 'rain' | 'leaves' | 'piano';
export const SOUND_ORDER: AmbientSound[] = ['off', 'white', 'rain', 'leaves', 'piano'];
/** Sound when a phase ends. */
export type BellSound = 'soft' | 'wind' | 'wood' | 'bird' | 'off';
export const BELL_ORDER: BellSound[] = ['soft', 'wind', 'wood', 'bird', 'off'];

interface PomodoroState {
  timer: TimerState;
  /** Task this session is for (optional). */
  taskId: string | null;
  sound: AmbientSound;
  /** 0–1 */
  volume: number;
  /** "Chặn thông báo của Nhịp" while focusing. */
  quiet: boolean;
  /** Bumped when a phase ends by itself (the host plays the chime). */
  finishedTick: number;
  startSession: (taskId?: string | null) => void;
  toggle: () => void;
  resetPhase: () => void;
  skip: () => void;
  /** Called by the host when the running phase is over. */
  finishPhase: () => void;
  setTask: (taskId: string | null) => void;
  setSound: (s: AmbientSound) => void;
  bell: BellSound;
  setBell: (b: BellSound) => void;
  setVolume: (v: number) => void;
  setQuiet: (q: boolean) => void;
}

const settings = () => usePrefsStore.getState().pomodoro;

export const usePomodoroStore = create<PomodoroState>()(
  persist(
    (set, get) => ({
      timer: initialTimer(DEFAULT_POMODORO),
      taskId: null,
      sound: 'off',
      bell: 'soft',
      volume: 0.5,
      quiet: true,
      finishedTick: 0,
      startSession: (taskId) => {
        const now = Date.now();
        const s = settings();
        const fresh = initialTimer(s);
        set({ timer: start(fresh, now), taskId: taskId === undefined ? get().taskId : taskId });
      },
      toggle: () => {
        const now = Date.now();
        const t = get().timer;
        set({ timer: t.running ? pause(t, now) : start(t, now) });
      },
      resetPhase: () => set({ timer: reset(get().timer, settings()) }),
      skip: () => set({ timer: advance(get().timer, settings(), Date.now(), { auto: false }) }),
      finishPhase: () =>
        set((st) => ({ timer: advance(st.timer, settings(), Date.now(), { auto: true }), finishedTick: st.finishedTick + 1 })),
      setTask: (taskId) => set({ taskId }),
      setSound: (sound) => set({ sound }),
      setBell: (bell) => set({ bell }),
      setVolume: (volume) => set({ volume: Math.min(1, Math.max(0, volume)) }),
      setQuiet: (quiet) => set({ quiet }),
    }),
    {
      name: 'nhip-pomodoro-v1',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({ timer: s.timer, taskId: s.taskId, sound: s.sound, bell: s.bell, volume: s.volume, quiet: s.quiet }),
    },
  ),
);

/** When lengths change in settings, a phase that has not started shows the new length. */
usePrefsStore.subscribe((s, prev) => {
  if (s.pomodoro === prev.pomodoro) return;
  const t = usePomodoroStore.getState().timer;
  if (!t.running && t.remainingMs === phaseMs(t.phase, prev.pomodoro)) usePomodoroStore.setState({ timer: reset(t, s.pomodoro) });
});
