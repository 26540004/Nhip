import { useState } from 'react';
import { type LayoutChangeEvent, StyleSheet, View } from 'react-native';
import { vi } from '../i18n/vi';
import { type FilterScreen, type SpaceFilter, useUiStore } from '../stores/ui';
import { useTheme } from '../theme/ThemeProvider';
import { radius, spacing, touchTarget } from '../theme/tokens';
import { AppText } from './AppText';
import { Droplet, type DropletRect } from './Droplet';
import { Glass } from './Glass';
import { SpringPressable } from './SpringPressable';

const OPTIONS: SpaceFilter[] = ['all', 'study', 'work'];

/** "Tất cả | Học | Việc" — remembered per screen. A glass droplet glides to the chosen one. */
export function SpaceFilterControl({ screen }: { screen: FilterScreen }) {
  const { colors } = useTheme();
  const value = useUiStore((s) => s.spaceFilter[screen]);
  const set = useUiStore((s) => s.setSpaceFilter);
  const [rects, setRects] = useState<Partial<Record<SpaceFilter, DropletRect>>>({});
  const measure = (opt: SpaceFilter) => (e: LayoutChangeEvent) => {
    const { x, y, width, height } = e.nativeEvent.layout;
    setRects((r) => {
      const o = r[opt];
      return o && o.x === x && o.y === y && o.width === width && o.height === height ? r : { ...r, [opt]: { x, y, width, height } };
    });
  };
  const at = rects[value];

  return (
    <Glass kind="control" radius={radius.input} floating={false} accessibilityRole="tablist" style={styles.wrap}>
      {/* Item positions include the 1 px rim; the droplet sits inside it. */}
      <Droplet radius={radius.input - 3} rect={at ? { x: at.x - 1, y: at.y - 1, width: at.width, height: at.height } : null} />
      {OPTIONS.map((opt) => {
        const selected = opt === value;
        const dot = opt === 'study' ? colors.study : opt === 'work' ? colors.work : null;
        return (
          <SpringPressable
            key={opt}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={vi.spaceFilter[opt]}
            onPress={() => set(screen, opt)}
            onLayout={measure(opt)}
            scaleTo={0.94}
            style={styles.seg}
          >
            {dot && <View style={[styles.dot, { backgroundColor: dot }]} />}
            <AppText variant="secondary" tone={selected ? 'heading' : 'muted'} weight={selected ? 'semibold' : undefined}>
              {vi.spaceFilter[opt]}
            </AppText>
          </SpringPressable>
        );
      })}
    </Glass>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', padding: 2 },
  seg: {
    flex: 1,
    minHeight: touchTarget - 4,
    borderRadius: radius.input - 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs + 2,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
});
