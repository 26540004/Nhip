import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { type ComponentProps, type ReactNode, useState } from 'react';
import { type LayoutChangeEvent, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useInsets } from '../hooks/useInsets';
import { useNow } from '../hooks/useNow';
import { useResponsive } from '../hooks/useResponsive';
import { vi } from '../i18n/vi';
import { bubbleSupported, openBubble } from '../features/bubble/bubble';
import { formatClock, remainingMs } from '../features/pomodoro/logic';
import { usePomodoroStore } from '../features/pomodoro/store';
import { useUiStore } from '../stores/ui';
import { useTheme } from '../theme/ThemeProvider';
import { fade, radius, spacing, touchTarget } from '../theme/tokens';
import { AppText } from './AppText';
import { Droplet, type DropletRect } from './Droplet';
import { Glass } from './Glass';
import { SpringPressable } from './SpringPressable';
import { showToast } from './Toast';

type IconName = ComponentProps<typeof Ionicons>['name'];

const TABS: Record<string, { label: string; icon: IconName; iconActive: IconName }> = {
  index: { label: vi.tabs.today, icon: 'sunny-outline', iconActive: 'sunny' },
  tasks: { label: vi.tabs.tasks, icon: 'checkbox-outline', iconActive: 'checkbox' },
  notes: { label: vi.tabs.notes, icon: 'document-text-outline', iconActive: 'document-text' },
  calendar: { label: vi.tabs.calendar, icon: 'calendar-outline', iconActive: 'calendar' },
  focus: { label: vi.tabs.focus, icon: 'timer-outline', iconActive: 'timer' },
};

/** Bar height on phones (screens keep ≥ 120 px of bottom padding, so content can scroll under it). */
export const TAB_BAR_HEIGHT = 64;

/** Layout of each item, for the droplet (positions are relative to the glass, inside its 1 px rim). */
function useRects() {
  const [rects, setRects] = useState<Record<string, DropletRect>>({});
  const measure = (key: string) => (e: LayoutChangeEvent) => {
    const { x, y, width, height } = e.nativeEvent.layout;
    setRects((r) => {
      const o = r[key];
      return o && o.x === x && o.y === y && o.width === width && o.height === height ? r : { ...r, [key]: { x, y, width, height } };
    });
  };
  return { rects, measure };
}

/**
 * Phone: a floating Liquid Glass bar (Hôm nay · Việc · ＋ · Ghi chú · Lịch · Pomodoro) that content
 * scrolls under; a glass droplet glides to the selected tab. ＋ opens Quick Add (not a route).
 * While a Pomodoro runs, its tab shows the time left. Desktop (≥ 1024): a floating glass sidebar.
 */
export function AppTabBar({ state, navigateToTab }: BottomTabBarProps) {
  const { colors, effects, fonts, glass } = useTheme();
  const insets = useInsets();
  const { mode } = useResponsive();
  const openQuickAdd = useUiStore((s) => s.setQuickAddOpen);
  const pomodoro = usePomodoroStore((s) => s.timer);
  const narrow = useWindowDimensions().width < 380;
  const pomodoroRunning = pomodoro.running && pomodoro.endsAt != null;
  const tick = useNow(pomodoroRunning ? 1000 : 60_000);
  const pomodoroLabel = pomodoroRunning ? formatClock(remainingMs(pomodoro, tick)) : null;
  const { rects, measure } = useRects();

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
  const active = items.find((it) => it.focused);
  const at = active ? rects[active.key] : undefined;

  const plusStyle = [
    styles.plus,
    { backgroundColor: colors.primary, backgroundImage: glass.gloss, boxShadow: `inset 0 1px 0 rgba(255, 255, 255, 0.35)` },
    effects.primaryButton,
  ];

  if (mode === 'desktop') {
    return (
      <View style={[styles.sidebar, { paddingTop: insets.top + spacing.md }]}>
        <Glass kind="bar" radius={26} style={styles.sidePanel}>
          <AppText variant="screenTitle" style={styles.brand}>
            {vi.appName}
          </AppText>
          <SpringPressable
            accessibilityRole="button"
            accessibilityLabel={`${vi.tabs.add} (N)`}
            onPress={() => openQuickAdd(true)}
            scaleTo={0.97}
            style={[styles.sideAdd, plusStyle.slice(1)]}
          >
            <Ionicons name="add" size={20} color={colors.onPrimary} />
            <AppText variant="body" style={{ color: colors.onPrimary, fontFamily: fonts.semibold }}>
              {vi.tabs.add}
            </AppText>
          </SpringPressable>
          <View style={styles.sideList}>
            <Droplet axis="y" radius={radius.button} rect={at ?? null} />
            {items.map((it) => (
              <SideItem key={it.key} role="tab" selected={it.focused} label={it.meta.label} onPress={it.onPress} onLayout={measure(it.key)}>
                <Ionicons
                  name={it.focused ? it.meta.iconActive : it.meta.icon}
                  size={20}
                  color={it.focused ? colors.primaryText : colors.textMuted}
                />
                <AppText
                  variant="body"
                  weight={it.focused ? 'semibold' : undefined}
                  style={[styles.flex, { color: it.focused ? colors.textHeading : colors.textBody }]}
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
          </View>
          <View style={styles.flex} />
          {bubbleSupported && (
            <SideItem
              role="button"
              label={vi.bubble.open}
              onPress={() =>
                void openBubble()
                  .catch(() => false)
                  .then((ok) => {
                    if (!ok) showToast(vi.bubble.failed, { tone: 'error' });
                  })
              }
            >
              <Ionicons name="chatbubble-ellipses-outline" size={20} color={colors.textMuted} />
              <AppText variant="body" tone="muted">
                {vi.bubble.open}
              </AppText>
            </SideItem>
          )}
          <SideItem role="button" label={vi.tabs.settings} onPress={() => router.push('/settings')}>
            <Ionicons name="settings-outline" size={20} color={colors.textMuted} />
            <AppText variant="body" tone="muted">
              {vi.tabs.settings}
            </AppText>
          </SideItem>
        </Glass>
      </View>
    );
  }

  const left = items.slice(0, 2);
  const right = items.slice(2);
  const renderTab = (it: (typeof items)[number]) => {
    const lit = it.focused || !!it.live;
    return (
      <SpringPressable
        key={it.key}
        accessibilityRole="tab"
        accessibilityState={{ selected: it.focused }}
        accessibilityLabel={it.live ? vi.pomodoro.tabRunning(it.live) : it.meta.label}
        onPress={it.onPress}
        onLayout={measure(it.key)}
        scaleTo={0.9}
        style={styles.tab}
      >
        <Ionicons name={it.focused ? it.meta.iconActive : it.meta.icon} size={22} color={lit ? colors.primaryText : colors.textMuted} />
        <AppText
          variant="meta"
          numeric={!!it.live}
          numberOfLines={1}
          weight={lit ? 'semibold' : undefined}
          style={[styles.tabLabel, narrow && styles.tabLabelNarrow, { color: lit ? colors.primaryText : colors.textMuted }]}
          maxFontSizeMultiplier={1.2}
        >
          {it.live ?? it.meta.label}
        </AppText>
      </SpringPressable>
    );
  };

  return (
    <View pointerEvents="box-none" style={[styles.floatWrap, { paddingBottom: Math.max(insets.bottom, 10) }]}>
      <Glass kind="bar" radius={TAB_BAR_HEIGHT / 2} style={styles.bar}>
        <Droplet radius={22} rect={at ? { x: at.x - 1 + 3, y: at.y - 1 + 2, width: at.width - 6, height: at.height - 4 } : null} />
        {left.map(renderTab)}
        <View style={styles.tab}>
          <SpringPressable
            accessibilityRole="button"
            accessibilityLabel={vi.tabs.add}
            onPress={() => openQuickAdd(true)}
            scaleTo={0.88}
            style={plusStyle}
          >
            <Ionicons name="add" size={28} color={colors.onPrimary} />
          </SpringPressable>
        </View>
        {right.map(renderTab)}
      </Glass>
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
  onLayout,
}: {
  children: ReactNode;
  role: 'tab' | 'button';
  selected?: boolean;
  label: string;
  onPress: () => void;
  onLayout?: (e: LayoutChangeEvent) => void;
}) {
  const { colors } = useTheme();
  const [hovered, setHovered] = useState(false);
  return (
    <SpringPressable
      accessibilityRole={role}
      accessibilityState={{ selected }}
      accessibilityLabel={label}
      onPress={onPress}
      onLayout={onLayout}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      scaleTo={0.97}
      style={[styles.sideItem, hovered && !selected && { backgroundColor: fade(colors.textHeading, 0.06) }]}
    >
      {children}
    </SpringPressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  floatWrap: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: spacing.md },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    height: TAB_BAR_HEIGHT,
    paddingHorizontal: 5,
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
  },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', height: TAB_BAR_HEIGHT - 12, gap: 2, minWidth: 0 },
  // Labels may be a little wider than a 6-slot column on small phones: centred, never wrapped.
  // maxWidth overrides react-native-web's one-line maxWidth: 100%: a label may spill a little past a
  // narrow slot (320 px) instead of being cut to "Pomod…".
  tabLabel: { width: 72, maxWidth: 72, textAlign: 'center' },
  tabLabelNarrow: { fontSize: 11 },
  plus: { width: 50, height: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center' },
  sidebar: { width: 256, paddingLeft: spacing.md, paddingBottom: spacing.md },
  sidePanel: { flex: 1, paddingHorizontal: spacing.md, paddingTop: spacing.lg, paddingBottom: spacing.md, gap: spacing.xs },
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
  sideList: { gap: spacing.xs },
  sideItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: touchTarget,
    borderRadius: radius.button,
    paddingHorizontal: spacing.md,
  },
});
