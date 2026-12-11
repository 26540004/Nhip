import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { pruneSnoozes } from '../lib/today/focus';

export type SpaceFilter = 'all' | 'study' | 'work';
export type FilterScreen = 'today' | 'tasks' | 'notes' | 'calendar';

interface UiState {
  /** Last space filter per screen (spec §F: remembered per screen). */
  spaceFilter: Record<FilterScreen, SpaceFilter>;
  setSpaceFilter: (screen: FilterScreen, value: SpaceFilter) => void;
  demoBannerDismissed: boolean;
  briefDismissedDate: string | null;
  dismissBrief: (date: string) => void;
  notifPromptDismissed: boolean;
  dismissNotifPrompt: () => void;
  dismissDemoBanner: () => void;
  quickAddOpen: boolean;
  setQuickAddOpen: (open: boolean) => void;
  /** "Để sau" on Today: task id → hidden from the focus card until this time (ms). */
  snoozed: Record<string, number>;
  snooze: (taskId: string, until: number) => void;
  unsnooze: (taskId: string) => void;
}

export const useUiStore = create<UiState>()(
  persist(
    (set) => ({
      spaceFilter: { today: 'all', tasks: 'all', notes: 'all', calendar: 'all' },
      setSpaceFilter: (screen, value) => set((s) => ({ spaceFilter: { ...s.spaceFilter, [screen]: value } })),
      demoBannerDismissed: false,
      briefDismissedDate: null,
      dismissBrief: (date) => set({ briefDismissedDate: date }),
      notifPromptDismissed: false,
      dismissNotifPrompt: () => set({ notifPromptDismissed: true }),
      dismissDemoBanner: () => set({ demoBannerDismissed: true }),
      quickAddOpen: false,
      setQuickAddOpen: (open) => set({ quickAddOpen: open }),
      snoozed: {},
      snooze: (taskId, until) => set((s) => ({ snoozed: { ...pruneSnoozes(s.snoozed, Date.now()), [taskId]: until } })),
      unsnooze: (taskId) =>
        set((s) => {
          const next = { ...s.snoozed };
          delete next[taskId];
          return { snoozed: next };
        }),
    }),
    {
      name: 'nhip-ui-v1',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({
        spaceFilter: s.spaceFilter,
        demoBannerDismissed: s.demoBannerDismissed,
        briefDismissedDate: s.briefDismissedDate,
        notifPromptDismissed: s.notifPromptDismissed,
        snoozed: s.snoozed,
      }),
    },
  ),
);
