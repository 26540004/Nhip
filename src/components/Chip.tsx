import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps, ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '../theme/ThemeProvider';
import { radius, spacing } from '../theme/tokens';
import { AppText } from './AppText';
import { SpringPressable } from './SpringPressable';

type IconName = ComponentProps<typeof Ionicons>['name'];
export type ChipTone = 'neutral' | 'study' | 'work' | 'primary' | 'warning' | 'danger';

/**
 * Pill chip. Tappable when `onPress` is set (squashes and bounces back); a selected chip is a glass
 * droplet. `highlight` draws a warning outline (e.g. "check space").
 */
export function Chip({
  label,
  icon,
  leading,
  tint,
  tone = 'neutral',
  selected,
  highlight,
  onPress,
  accessibilityLabel,
}: {
  label: string;
  icon?: IconName;
  /** Custom element before the label (e.g. a priority mark). */
  leading?: ReactNode;
  /** Custom colours (e.g. a priority's tint). */
  tint?: { fg: string; bg: string };
  tone?: ChipTone;
  selected?: boolean;
  highlight?: boolean;
  onPress?: () => void;
  accessibilityLabel?: string;
}) {
  const { colors, glass } = useTheme();
  const map: Record<ChipTone, { fg: string; bg: string }> = {
    neutral: { fg: colors.textBody, bg: colors.surface2 },
    study: { fg: colors.studyText, bg: colors.studySoft },
    work: { fg: colors.workText, bg: colors.workSoft },
    primary: { fg: colors.onPrimarySoft, bg: colors.primarySoft },
    warning: { fg: colors.warning, bg: colors.warningSoft },
    danger: { fg: colors.danger, bg: colors.dangerSoft },
  };
  const c = tint ?? map[tone];
  const body = (
    <View
      style={[
        styles.chip,
        {
          backgroundColor: selected ? glass.tint : c.bg,
          borderColor: highlight ? colors.warning : selected ? glass.tintBorder : 'transparent',
        },
        selected && { backgroundImage: glass.sheen, boxShadow: `inset 0 1px 0 ${glass.highlight}` },
      ]}
    >
      {leading}
      {icon && <Ionicons name={icon} size={14} color={selected ? colors.primaryText : c.fg} />}
      <AppText variant="secondary" numeric style={{ color: selected ? colors.textHeading : c.fg }} numberOfLines={1}>
        {label}
      </AppText>
    </View>
  );
  if (!onPress) return body;
  return (
    <SpringPressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ selected: !!selected }}
      onPress={onPress}
      hitSlop={6}
      scaleTo={0.93}
    >
      {body}
    </SpringPressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    borderRadius: radius.chip,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    minHeight: 32,
  },
});
