import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { type ComponentProps, type ReactNode, useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useInsets } from '../hooks/useInsets';
import { useNow } from '../hooks/useNow';
import { useResponsive } from '../hooks/useResponsive';
import { vi } from '../i18n/vi';
import { formatClock, remainingMs } from '../features/pomodoro/logic';
import { usePomodoroStore } from '../features/pomodoro/store';
import { useUiStore } from '../stores/ui';
import { useTheme } from '../theme/ThemeProvider';
import { radius, spacing, touchTarget } from '../theme/tokens';
import { AppText } from './AppText';

type IconName = ComponentProps<typeof Ionicons>['name'];

const TABS: Record<string, { label: string; icon: IconName; iconActive: IconName }> = {
  index: { label: vi.tabs.today, icon: 'sunny-outline', iconActive: 'sunny' },
  tasks: { label: vi.tabs.tasks, icon: 'checkbox-outline', iconActive: 'checkbox' },
  notes: { label: vi.tabs.notes, icon: 'document-text-outline', iconActive: 'document-text' },
  calendar: { label: vi.tabs.calendar, icon: 'calendar-outline', iconActive: 'calendar' },
  focus: { label: vi.tabs.focus, icon: 'timer-outline', iconActive: 'timer' },
};

/**
 * Phone: bottom bar (Hôm nay · Việc · ＋ · Ghi chú · Lịch · Pomodoro); ＋ opens Quick Add (not a route).
 * While a Pomodoro runs, its tab shows the time left. Desktop (≥ 1024): left sidebar + Cài đặt.
 */
export function AppTabBar({ state, navigateToTab }: BottomTabBarProps) {
  const { colors, effects, fonts } = useTheme();
  const insets = useInsets();
  const { mode } = useResponsive();
  const openQuickAdd = useUiStore((s) => s.setQuickAddOpen);
  const pomodoro = usePomodoroStore((s) => s.timer);
  const narrow = useWindowDimensions().width < 380;
  const pomodoroRunning = pomodoro.running && pomodoro.endsAt != null;
  const tick = useNow(pomodoroRunning ? 1000 : 60_000);
  const pomodoroLabel = pomodoroRunning ? formatClock(remainingMs(pomodoro, tick)) : null;

  const items = state.routes
    .filter((r) => TABS[r.name])
    .map((route) => {
      const index = state.routes.findIndex((r) => r.key === route.key);
      const focused = state.index === index;
      const meta = TABS[route.name]!;
      const onPress = () => {
        if (!focused) navigateToTab(route.key);
      };
      const live = route.name === 'focus' && pomodoroLabel ? pomodoroLabel : null;
      return { key: route.key, focused, meta, onPress, live };
    });

  if (mode === 'desktop') {
    return (
      <View
        style={[styles.sidebar, { backgroundColor: colors.surface, borderRightColor: colors.border, paddingTop: insets.top + spacing.xl }]}
      >
        <AppText variant="screenTitle" style={styles.brand}>
          {vi.appName}
        </AppText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${vi.tabs.add} (N)`}
          onPress={() => openQuickAdd(true)}
          style={({ pressed }) => [styles.sideAdd, { backgroundColor: colors.primary, opacity: pressed ? 0.85 : 1 }, effects.primaryButton]}
        >
          <Ionicons name="add" size={20} color={colors.onPrimary} />
          <AppText variant="body" style={{ color: colors.onPrimary, fontFamily: fonts.semibold }}>
            {vi.tabs.add}
          </AppText>
        </Pressable>
        {items.map((it) => (
          <SideItem key={it.key} role="tab" selected={it.focused} label={it.meta.label} onPress={it.onPress}>
            <Ionicons
              name={it.focused ? it.meta.iconActive : it.meta.icon}
              size={20}
              color={it.focused ? colors.onPrimarySoft : colors.textMuted}
            />
            <AppText
              variant="body"
              weight={it.focused ? 'semibold' : undefined}
              style={[styles.flex, { color: it.focused ? colors.onPrimarySoft : colors.textBody }]}
            >
              {it.meta.label}
            </AppText>
            {it.live && (
              <AppText variant="secondary" numeric weight="semibold" style={{ color: colors.primaryText }}>
                {it.live}
              </AppText>
            )}
          </SideItem>
        ))}
        <View style={styles.flex} />
        <SideItem role="button" label={vi.tabs.settings} onPress={() => router.push('/settings')}>
          <Ionicons name="settings-outline" size={20} color={colors.textMuted} />
          <AppText variant="body" tone="muted">
            {vi.tabs.settings}
          </AppText>
        </SideItem>
      </View>
    );
  }

  const left = items.slice(0, 2);
  const right = items.slice(2);
  const renderTab = (it: (typeof items)[number]) => (
    <Pressable
      key={it.key}
      accessibilityRole="tab"
      accessibilityState={{ selected: it.focused }}
      accessibilityLabel={it.live ? vi.pomodoro.tabRunning(it.live) : it.meta.label}
      onPress={it.onPress}
      style={styles.tab}
    >
      <Ionicons
        name={it.focused ? it.meta.iconActive : it.meta.icon}
        size={22}
        color={it.focused || it.live ? colors.primaryText : colors.textMuted}
      />
      <AppText
        variant="meta"
        numeric={!!it.live}
        numberOfLines={1}
        weight={it.focused || it.live ? 'semibold' : undefined}
        style={[styles.tabLabel, narrow && styles.tabLabelNarrow, { color: it.focused || it.live ? colors.primaryText : colors.textMuted }]}
        maxFontSizeMultiplier={1.2}
      >
        {it.live ?? it.meta.label}
      </AppText>
    </Pressable>
  );

  return (
    <View
      style={[styles.bar, { backgroundColor: colors.surface, borderTopColor: colors.border, paddingBottom: Math.max(insets.bottom, 12) }]}
    >
      {left.map(renderTab)}
      <View style={styles.tab}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={vi.tabs.add}
          onPress={() => openQuickAdd(true)}
          style={({ pressed }) => [styles.plus, { backgroundColor: colors.primary, opacity: pressed ? 0.85 : 1 }, effects.primaryButton]}
        >
          <Ionicons name="add" size={28} color={colors.onPrimary} />
        </Pressable>
      </View>
      {right.map(renderTab)}
    </View>
  );
}

/** Sidebar row with web hover state. */
function SideItem({
  children,
  role,
  selected = false,
  label,
  onPress,
}: {
  children: ReactNode;
  role: 'tab' | 'button';
  selected?: boolean;
  label: string;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const [hovered, setHovered] = useState(false);
  return (
    <Pressable
      accessibilityRole={role}
      accessibilityState={{ selected }}
      accessibilityLabel={label}
      onPress={onPress}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      style={[styles.sideItem, (selected || hovered) && { backgroundColor: selected ? colors.primarySoft : colors.surface2 }]}
    >
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bar: { flexDirection: 'row', alignItems: 'center', borderTopWidth: 1, paddingTop: 6, paddingHorizontal: 6 },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: touchTarget, gap: 2, minWidth: 0 },
  // Labels may be a little wider than a 6-slot column on small phones: centred, never wrapped.
  // maxWidth overrides react-native-web's one-line maxWidth: 100%: a label may spill a little past a
  // narrow slot (320 px) instead of being cut to "Pomod…".
  tabLabel: { width: 72, maxWidth: 72, textAlign: 'center' },
  tabLabelNarrow: { fontSize: 11 },
  plus: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  sidebar: { width: 240, borderRightWidth: 1, paddingHorizontal: spacing.md, paddingBottom: spacing.xl, gap: spacing.xs },
  brand: { paddingHorizontal: spacing.md, marginBottom: spacing.lg },
  sideAdd: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: touchTarget,
    borderRadius: radius.button,
    paddingHorizontal: spacing.md,
    marginBottom: spacing.md,
  },
  sideItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: touchTarget,
    borderRadius: radius.button,
    paddingHorizontal: spacing.md,
  },
});
