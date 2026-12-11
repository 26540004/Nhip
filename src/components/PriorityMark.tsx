/**
 * Priority shown by colour *and* shape, so it reads at a glance and without colour:
 * Cao ▲ (san hô) · Vừa ● (mật ong) · Thấp ▼ (lá non).
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, View } from 'react-native';
import { vi } from '../i18n/vi';
import type { Priority } from '../lib/api/types';
import { useTheme } from '../theme/ThemeProvider';
import { AppText } from './AppText';

const SHAPE = { 1: 'triangle', 2: 'ellipse', 3: 'triangle' } as const;

export function PriorityMark({ priority, size = 12 }: { priority: Priority; size?: number }) {
  const { colors } = useTheme();
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={priority === 3 && styles.down}>
      <Ionicons name={SHAPE[priority]} size={priority === 2 ? size * 0.9 : size} color={colors.priority[priority].fg} />
    </View>
  );
}

/** Shape + word on the priority's tint (settings preview, pickers). */
export function PriorityPill({ priority }: { priority: Priority }) {
  const { colors } = useTheme();
  const c = colors.priority[priority];
  return (
    <View style={[styles.pill, { backgroundColor: c.bg }]}>
      <PriorityMark priority={priority} size={11} />
      <AppText variant="meta" weight="semibold" style={{ color: c.fg }}>
        {vi.priority[priority]}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  down: { transform: [{ rotate: '180deg' }] },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
});
