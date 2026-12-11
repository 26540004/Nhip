import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useInsets } from '../hooks/useInsets';
import { useResponsive } from '../hooks/useResponsive';
import { vi } from '../i18n/vi';
import { useTheme } from '../theme/ThemeProvider';
import { spacing } from '../theme/tokens';

/**
 * Bottom sheet (phone) / centered dialog (desktop). Keyboard-aware. Esc closes on web
 * (handled by the global shortcut hook). Slide-up uses the native modal animation, which
 * respects the system reduced-motion setting.
 */
export function Sheet({
  visible,
  onClose,
  children,
  label,
}: {
  visible: boolean;
  onClose: () => void;
  children: ReactNode;
  label: string;
}) {
  const { colors, radius } = useTheme();
  const insets = useInsets();
  const { mode } = useResponsive();
  const centered = mode !== 'phone';

  return (
    <Modal visible={visible} transparent animationType={centered ? 'fade' : 'slide'} onRequestClose={onClose} accessibilityViewIsModal>
      <Pressable accessibilityLabel={vi.common.close} style={[styles.backdrop, { backgroundColor: colors.overlay }]} onPress={onClose} />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={[styles.container, centered && styles.centeredContainer]}
        pointerEvents="box-none"
      >
        <View
          accessibilityLabel={label}
          style={[
            styles.sheet,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              borderTopLeftRadius: radius.sheet,
              borderTopRightRadius: radius.sheet,
              paddingBottom: Math.max(insets.bottom + spacing.sm, spacing.xl),
            },
            centered && [styles.dialog, { borderRadius: radius.sheet, paddingBottom: spacing.xl + insets.bottom / 2 }],
          ]}
        >
          {!centered && <View style={[styles.grabber, { backgroundColor: colors.grabber }]} />}
          {children}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFill },
  container: { flex: 1, justifyContent: 'flex-end' },
  centeredContainer: { justifyContent: 'center', alignItems: 'center' },
  sheet: {
    borderWidth: 1,
    paddingHorizontal: spacing.xl - 4,
    paddingTop: spacing.sm + 2,
    gap: spacing.md + 2,
  },
  dialog: { width: 560, maxWidth: '92%', paddingTop: spacing.xl },
  grabber: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, marginBottom: spacing.xs },
});
