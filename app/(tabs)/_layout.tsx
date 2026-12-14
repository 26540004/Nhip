import { Tabs } from 'expo-router/js-tabs';
import { useEffect, useState } from 'react';
import { AppTabBar } from '../../src/components/AppTabBar';
import { useResponsive } from '../../src/hooks/useResponsive';
import { vi } from '../../src/i18n/vi';

/** After the first screen has settled, the other tabs render in the background (see below). */
const WARM_UP_MS = 1500;

export default function TabsLayout() {
  const { mode } = useResponsive();
  // Tabs start lazy (fast first screen), then the rest are preloaded: the first visit to a tab is
  // instant and the glass animations don't stutter while a heavy screen renders for the first time.
  const [warm, setWarm] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setWarm(true), WARM_UP_MS);
    return () => clearTimeout(t);
  }, []);
  return (
    <Tabs
      tabBar={(props) => <AppTabBar {...props} />}
      screenOptions={{ headerShown: false, tabBarPosition: mode === 'desktop' ? 'left' : 'bottom', lazy: !warm }}
    >
      <Tabs.Screen name="index" options={{ title: vi.tabs.today }} />
      <Tabs.Screen name="tasks" options={{ title: vi.tabs.tasks }} />
      <Tabs.Screen name="notes" options={{ title: vi.tabs.notes }} />
      <Tabs.Screen name="calendar" options={{ title: vi.tabs.calendar }} />
      <Tabs.Screen name="focus" options={{ title: vi.tabs.focus }} />
    </Tabs>
  );
}
