import type { ReactNode } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useInsets } from '../hooks/useInsets';
import { useResponsive } from '../hooks/useResponsive';
import { useTheme } from '../theme/ThemeProvider';
import { spacing } from '../theme/tokens';
import { AppText } from './AppText';

/** Standard screen: safe areas, gutters, title row, scrollable content. */
export function Screen({
  title,
  eyebrow,
  subtitle,
  right,
  children,
  scroll = true,
  onRefresh,
  refreshing = false,
  footer,
  narrow,
}: {
  title: string;
  /** Small line above the title (e.g. the date). */
  eyebrow?: ReactNode;
  /** Small line under the title (e.g. "Còn trống 3 giờ · đã đồng bộ"). */
  subtitle?: ReactNode;
  right?: ReactNode;
  children: ReactNode;
  scroll?: boolean;
  /** Pull-to-refresh. */
  onRefresh?: () => void;
  refreshing?: boolean;
  /** Floating content above the scroll view. */
  footer?: ReactNode;
  /** Keep a single reading column (≈ 640 px) on wide screens. */
  narrow?: boolean;
}) {
  const { colors } = useTheme();
  const insets = useInsets();
  const { mode } = useResponsive();
  const wide = mode === 'desktop' && (narrow ? styles.narrow : styles.wide);
  const body = <View style={styles.content}>{children}</View>;

  return (
    <View style={[styles.root, { backgroundColor: colors.bg, paddingTop: insets.top + spacing.md }]}>
      <View style={[styles.header, wide]}>
        <View style={styles.titleBlock}>
          {typeof eyebrow === 'string' ? (
            <AppText variant="secondary" tone="muted">
              {eyebrow}
            </AppText>
          ) : (
            eyebrow
          )}
          <AppText variant="screenTitle" accessibilityRole="header">
            {title}
          </AppText>
          {typeof subtitle === 'string' ? (
            <AppText variant="secondary" tone="muted">
              {subtitle}
            </AppText>
          ) : (
            subtitle
          )}
        </View>
        {right}
      </View>
      {scroll ? (
        <ScrollView
          contentContainerStyle={[styles.scroll, wide]}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primaryText} /> : undefined
          }
        >
          {body}
        </ScrollView>
      ) : (
        <View style={[styles.flex, wide]}>{body}</View>
      )}
      {footer}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  header: {
    paddingHorizontal: spacing.xl - 4,
    paddingBottom: spacing.md,
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  titleBlock: { flex: 1, gap: 2 },
  scroll: { paddingBottom: 120 },
  content: { paddingHorizontal: spacing.xl - 4, gap: spacing.lg },
  wide: { width: '100%', maxWidth: 960, alignSelf: 'center' },
  narrow: { width: '100%', maxWidth: 640, alignSelf: 'center' },
});
