import type { ReactNode } from 'react';
import { StyleSheet, View, type ViewProps } from 'react-native';
import { useTheme } from '../theme/ThemeProvider';
import { spacing } from '../theme/tokens';

export function Card({ children, style, ai, ...rest }: ViewProps & { children: ReactNode; ai?: boolean }) {
  const { colors, radius } = useTheme();
  return (
    <View
      style={[
        styles.card,
        {
          borderRadius: radius.card,
          backgroundColor: ai ? colors.primarySoft : colors.surface,
          borderColor: ai ? colors.primarySoft : colors.border,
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
