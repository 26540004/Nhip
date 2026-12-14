import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  Platform,
  StyleSheet,
  View,
  type PressableProps,
  type PressableStateCallbackType,
  type ViewStyle,
} from 'react-native';
import { useTheme } from '../theme/ThemeProvider';
import { spacing, touchTarget } from '../theme/tokens';
import { AppText } from './AppText';
import { webBlur } from './Glass';
import { AnimatedPressable, useSpringPress } from './SpringPressable';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'ai';

export interface ButtonProps extends Omit<PressableProps, 'children'> {
  label: string;
  variant?: ButtonVariant;
  /** An Ionicons name (tinted to match the label) or any element. */
  icon?: React.ComponentProps<typeof Ionicons>['name'] | ReactNode;
  loading?: boolean;
  /** Light haptic on press (iOS). */
  haptic?: boolean;
  /** 48 px tall instead of 44 (the main action of a card or sheet). */
  large?: boolean;
}

const RESTING = { pressed: false, hovered: false } as PressableStateCallbackType;

/**
 * Liquid Glass button: filled ones get a glossy top light, secondary ones are frosted glass;
 * every button squashes a little on press and bounces back.
 */
export function Button({
  label,
  variant = 'primary',
  icon,
  loading,
  disabled,
  haptic = true,
  large,
  onPress,
  onPressIn,
  onPressOut,
  style,
  ...rest
}: ButtonProps) {
  const { colors, effects, fonts, glass, radius } = useTheme();
  const press = useSpringPress(0.96);
  const filled = variant === 'primary' || variant === 'ai';
  const fg = filled ? colors.onPrimary : variant === 'danger' ? colors.onDanger : colors.textBody;
  const isDisabled = disabled || loading;
  const glow = typeof effects.primaryButton.boxShadow === 'string' ? `, ${effects.primaryButton.boxShadow}` : '';
  const look: Record<ButtonVariant, ViewStyle> = {
    primary: {
      backgroundColor: colors.primary,
      backgroundImage: glass.gloss,
      boxShadow: `inset 0 1px 0 rgba(255, 255, 255, 0.3)${isDisabled ? '' : glow}`,
    },
    ai: {
      backgroundColor: colors.primary,
      backgroundImage: glass.gloss,
      boxShadow: `inset 0 1px 0 rgba(255, 255, 255, 0.3)${isDisabled ? '' : glow}`,
    },
    secondary: {
      backgroundColor: glass.fill,
      backgroundImage: glass.sheen,
      borderWidth: 1,
      borderColor: glass.border,
      boxShadow: `inset 0 1px 0 ${glass.highlight}`,
      ...webBlur(glass, 14),
    },
    ghost: { backgroundColor: 'transparent' },
    danger: { backgroundColor: colors.danger, backgroundImage: glass.gloss, boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.25)' },
  };

  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!isDisabled, busy: !!loading }}
      disabled={isDisabled}
      onPress={(e) => {
        if (haptic && Platform.OS === 'ios') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        onPress?.(e);
      }}
      onPressIn={(e) => {
        press.onPressIn();
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        press.onPressOut();
        onPressOut?.(e);
      }}
      style={[
        styles.base,
        { borderRadius: radius.button, opacity: isDisabled ? 0.5 : 1 },
        look[variant],
        large && styles.large,
        typeof style === 'function' ? style(RESTING) : style,
        press.style,
      ]}
      {...rest}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <View style={styles.row}>
          {typeof icon === 'string' ? <Ionicons name={icon as React.ComponentProps<typeof Ionicons>['name']} size={18} color={fg} /> : icon}
          <AppText variant="body" style={{ color: fg, fontFamily: filled ? fonts.semibold : fonts.medium }}>
            {label}
          </AppText>
        </View>
      )}
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: touchTarget,
    paddingHorizontal: spacing.lg,
    justifyContent: 'center',
    alignItems: 'center',
  },
  large: { minHeight: 48, paddingHorizontal: spacing.xl },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
