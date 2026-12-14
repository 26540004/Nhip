/**
 * Liquid Glass surface (Apple-like): a translucent fill over a blur of whatever is behind it
 * (web: backdrop-filter; iPhone: expo-blur), a bright inner rim, a soft diagonal sheen and, when it
 * floats, a shadow. Colours come from `theme.glass`, so Neow and Meiow each get their own glass.
 *
 *  - bar / control: floating bars, segmented controls, toasts (blurred)
 *  - sheet: bottom sheets and dialogs (blurred, more opaque so long content stays readable)
 *  - card: cards in a list (no live blur: over the soft screen background it looks the same)
 */
import { BlurView } from 'expo-blur';
import type { ReactNode } from 'react';
import { Platform, StyleSheet, View, type ViewProps, type ViewStyle } from 'react-native';
import { useTheme } from '../theme/ThemeProvider';
import type { GlassTokens } from '../theme/tokens';

export type GlassKind = 'bar' | 'control' | 'sheet' | 'card';

/** Web-only `backdrop-filter` (react-native-web passes it through; native ignores it). */
export function webBlur(glass: GlassTokens, px: number = glass.blur): ViewStyle {
  return Platform.OS === 'web' ? ({ backdropFilter: `blur(${px}px) saturate(${glass.saturate}%)` } as unknown as ViewStyle) : {};
}

export function glassFill(glass: GlassTokens, kind: GlassKind): string {
  return kind === 'sheet' ? glass.fillStrong : kind === 'card' ? glass.card : glass.fill;
}

export function Glass({
  kind = 'card',
  radius = 20,
  floating,
  style,
  children,
  ...rest
}: ViewProps & {
  kind?: GlassKind;
  radius?: number;
  /** Drop shadow (default: everything but cards). */
  floating?: boolean;
  children?: ReactNode;
}) {
  const { glass } = useTheme();
  const fill = glassFill(glass, kind);
  const blurred = kind !== 'card';
  const rim = `inset 0 1px 0 ${glass.highlight}`;
  const surface: ViewStyle = {
    borderRadius: radius,
    borderWidth: 1,
    borderColor: glass.border,
    boxShadow: (floating ?? kind !== 'card') ? `${rim}, ${glass.shadow}` : rim,
  };

  if (Platform.OS === 'web') {
    return (
      <View style={[surface, { backgroundColor: fill, backgroundImage: glass.sheen }, blurred && webBlur(glass), style]} {...rest}>
        {children}
      </View>
    );
  }
  const inner = Math.max(0, radius - 1);
  return (
    <View style={[surface, style]} {...rest}>
      {blurred && (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: inner, overflow: 'hidden' }]}>
          <BlurView intensity={glass.nativeIntensity} tint={glass.nativeTint} style={StyleSheet.absoluteFill} />
        </View>
      )}
      <View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { borderRadius: inner, backgroundColor: fill, backgroundImage: glass.sheen }]}
      />
      {children}
    </View>
  );
}
