/**
 * Look & feel preferences, kept on this device (Cài đặt › Giao diện): theme, the pixel mascot
 * and the little sounds. Nothing here is personal data, so it never leaves the device.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { DEFAULT_POMODORO, type PomodoroSettings } from '../features/pomodoro/logic';
import { DEFAULT_THEME, type ThemeName } from '../theme/tokens';

export interface MascotPrefs {
  /** Show the cat at all (hero card corner, celebrations, walks). */
  enabled: boolean;
  /** One name per theme: the Neow cat and the Meiow cat are different cats. */
  names: Record<ThemeName, string>;
  /** Hop and hearts when a task is checked off. */
  onDone: boolean;
  /** Sleepy greeting after a few days away. */
  onReturn: boolean;
  /** Dozes next to the Pomodoro ring while you focus. */
  onPomodoro: boolean;
}

export interface PomodoroPrefs extends PomodoroSettings {
  /** "Dùng Pomodoro với lịch": Bắt đầu on Today / a calendar block starts a focus session. */
  withSchedule: boolean;
}

export interface SoundPrefs {
  /** Ticks while turning the time dial. */
  dialTicks: boolean;
  /** A soft meow when a task is checked off. */
  meow: boolean;
}

/** How the floating bubble opens Ghi nhanh ("chạm 2 lần" is the default: hard to trigger by accident). */
export type BubbleGesture = 'double' | 'hold' | 'single';
export const BUBBLE_GESTURES: readonly BubbleGesture[] = ['double', 'hold', 'single'];

export interface BubblePrefs {
  gesture: BubbleGesture;
}

export const DEFAULT_MASCOT_NAMES: Record<ThemeName, string> = { neow: 'Mực', meiow: 'Mochi' };
export const MASCOT_NAME_MAX = 20;

interface PrefsState {
  theme: ThemeName;
  mascot: MascotPrefs;
  sound: SoundPrefs;
  /** Last time the app was in the foreground (for the "lâu chưa mở" greeting). */
  lastActiveAt: number | null;
  pomodoro: PomodoroPrefs;
  bubble: BubblePrefs;
  setTheme: (theme: ThemeName) => void;
  setBubble: (patch: Partial<BubblePrefs>) => void;
  setPomodoro: (patch: Partial<PomodoroPrefs>) => void;
  setMascot: (patch: Partial<Omit<MascotPrefs, 'names'>>) => void;
  setMascotName: (theme: ThemeName, name: string) => void;
  setSound: (patch: Partial<SoundPrefs>) => void;
  setLastActiveAt: (at: number) => void;
}

export const usePrefsStore = create<PrefsState>()(
  persist(
    (set) => ({
      theme: DEFAULT_THEME,
      mascot: { enabled: true, names: { ...DEFAULT_MASCOT_NAMES }, onDone: true, onReturn: true, onPomodoro: true },
      pomodoro: { ...DEFAULT_POMODORO, withSchedule: true },
      setPomodoro: (patch) => set((s) => ({ pomodoro: { ...s.pomodoro, ...patch } })),
      sound: { dialTicks: true, meow: true },
      bubble: { gesture: 'double' },
      setBubble: (patch) => set((s) => ({ bubble: { ...s.bubble, ...patch } })),
      lastActiveAt: null,
      setTheme: (theme) => set({ theme }),
      setMascot: (patch) => set((s) => ({ mascot: { ...s.mascot, ...patch } })),
      setMascotName: (theme, name) =>
        set((s) => ({ mascot: { ...s.mascot, names: { ...s.mascot.names, [theme]: name.slice(0, MASCOT_NAME_MAX) } } })),
      setSound: (patch) => set((s) => ({ sound: { ...s.sound, ...patch } })),
      setLastActiveAt: (at) => set({ lastActiveAt: at }),
    }),
    {
      name: 'nhip-prefs-v1',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({
        theme: s.theme,
        mascot: s.mascot,
        sound: s.sound,
        lastActiveAt: s.lastActiveAt,
        pomodoro: s.pomodoro,
        bubble: s.bubble,
      }),
      // Older/partial saves keep the defaults for keys they don't have.
      merge: (saved, current) => {
        const p = (saved ?? {}) as Partial<PrefsState>;
        const theme = p.theme === 'neow' || p.theme === 'meiow' ? p.theme : current.theme;
        return {
          ...current,
          theme,
          mascot: { ...current.mascot, ...p.mascot, names: { ...current.mascot.names, ...p.mascot?.names } },
          sound: { ...current.sound, ...p.sound },
          lastActiveAt: typeof p.lastActiveAt === 'number' ? p.lastActiveAt : null,
          pomodoro: { ...current.pomodoro, ...p.pomodoro },
          bubble: { gesture: BUBBLE_GESTURES.includes(p.bubble?.gesture as BubbleGesture) ? p.bubble!.gesture : current.bubble.gesture },
        };
      },
    },
  ),
);

/** The cat's name for a theme (falls back to the default when the field was cleared). */
export function mascotName(names: Record<ThemeName, string>, theme: ThemeName): string {
  return names[theme]?.trim() || DEFAULT_MASCOT_NAMES[theme];
}

/** True once the saved preferences are loaded (the first frame waits for it: no theme flash). */
export function usePrefsHydrated(): boolean {
  return useSyncExternalStore(
    (onChange) => usePrefsStore.persist.onFinishHydration(onChange),
    () => usePrefsStore.persist.hasHydrated(),
    () => false,
  );
}
