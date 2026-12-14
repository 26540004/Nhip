import type { ReactNode } from 'react';
import { StyleSheet, View, type ViewProps } from 'react-native';
import { useTheme } from '../theme/ThemeProvider';
import { fade, spacing } from '../theme/tokens';

/** Glass card: translucent over the soft screen background, with a bright top rim and a sheen. */
export function Card({ children, style, ai, ...rest }: ViewProps & { children: ReactNode; ai?: boolean }) {
  const { colors, glass, radius } = useTheme();
  return (
    <View
      style={[
        styles.card,
        {
          borderRadius: radius.card,
          backgroundColor: ai ? fade(colors.primarySoft, 0.78) : glass.card,
          borderColor: ai ? glass.tintBorder : glass.border,
          backgroundImage: glass.sheen,
          boxShadow: `inset 0 1px 0 ${glass.highlight}`,
        },
        style,
      ]}
      {...rest}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, padding: spacing.lg, gap: spacing.md },
});
