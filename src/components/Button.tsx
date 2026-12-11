import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import type { ReactNode } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, View, type PressableProps } from 'react-native';
import { useTheme } from '../theme/ThemeProvider';
import { spacing, touchTarget } from '../theme/tokens';
import { AppText } from './AppText';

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

export function Button({
  label,
  variant = 'primary',
  icon,
  loading,
  disabled,
  haptic = true,
  large,
  onPress,
  style,
  ...rest
}: ButtonProps) {
  const { colors, effects, fonts, radius } = useTheme();
  const filled = variant === 'primary' || variant === 'ai';
  const bg: Record<ButtonVariant, string> = {
    primary: colors.primary,
    ai: colors.primary,
    secondary: colors.surface,
    ghost: 'transparent',
    danger: colors.danger,
  };
  const fg = filled ? colors.onPrimary : variant === 'danger' ? colors.onDanger : colors.textBody;
  const isDisabled = disabled || loading;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!isDisabled, busy: !!loading }}
      disabled={isDisabled}
      onPress={(e) => {
        if (haptic && Platform.OS === 'ios') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        onPress?.(e);
      }}
      style={(state) => [
        styles.base,
        { backgroundColor: bg[variant], borderRadius: radius.button, opacity: isDisabled ? 0.5 : state.pressed ? 0.85 : 1 },
        large && styles.large,
        variant === 'secondary' && { borderWidth: 1, borderColor: colors.inputBorder },
        // Depth only on the filled main action (neon glow in Neow, pressed edge in Meiow).
        filled && !isDisabled && effects.primaryButton,
        typeof style === 'function' ? style(state) : style,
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
    </Pressable>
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
