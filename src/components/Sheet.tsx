import { type ReactNode, useEffect, useRef, useState } from 'react';
import {
  type GestureResponderEvent,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useInsets } from '../hooks/useInsets';
import { useResponsive } from '../hooks/useResponsive';
import { vi } from '../i18n/vi';
import { useTheme } from '../theme/ThemeProvider';
import { motion, spacing } from '../theme/tokens';
import { Glass, webBlur } from './Glass';

/** Extra glass under the sheet, so its springy overshoot never shows a gap at the bottom. */
const OVERSHOOT = 48;
const EXIT_MS = motion.sheetExitMs;

/**
 * Bottom sheet (phone) / centred dialog (desktop) made of Liquid Glass. It rises on a spring
 * with a small bounce, can be dragged down by its top edge to close (rubber-band when pulled up),
 * and dims + slightly blurs the page behind. Keyboard-aware; Esc closes on web (global shortcut
 * hook); reduced motion: a plain fade.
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
  const { colors, glass } = useTheme();
  const insets = useInsets();
  const { mode } = useResponsive();
  const { height } = useWindowDimensions();
  const reduced = useReducedMotion();
  const centered = mode !== 'phone';
  const [mounted, setMounted] = useState(visible);
  const progress = useSharedValue(0);
  const drag = useSharedValue(0);
  const grab = useRef<{ y0: number; y: number; t: number; v: number } | null>(null);

  // Keep the modal mounted while the exit animation runs.
  if (visible && !mounted) setMounted(true);

  useEffect(() => {
    if (!mounted) return;
    if (visible) {
      drag.set(0);
      progress.set(reduced ? withTiming(1, { duration: 140 }) : withSpring(1, motion.sheetSpring));
      return;
    }
    progress.set(withTiming(0, { duration: EXIT_MS, easing: Easing.in(Easing.cubic) }));
    const t = setTimeout(() => setMounted(false), EXIT_MS + 20);
    return () => clearTimeout(t);
  }, [visible, mounted, reduced, progress, drag]);

  const backdropStyle = useAnimatedStyle(() => ({ opacity: Math.min(1, Math.max(0, progress.value)) }));
  const sheetStyle = useAnimatedStyle(() => {
    if (centered || reduced) {
      const p = Math.min(1, Math.max(0, progress.value));
      return { opacity: p, transform: [{ scale: reduced ? 1 : 0.94 + 0.06 * progress.value }] };
    }
    return { transform: [{ translateY: (1 - progress.value) * height + drag.value }] };
  });

  // Drag the top edge down to close (phone only).
  const grabber = centered
    ? null
    : {
        onStartShouldSetResponder: () => true,
        onMoveShouldSetResponder: () => true,
        onResponderTerminationRequest: () => false,
        onResponderGrant: (e: GestureResponderEvent) => {
          grab.current = { y0: e.nativeEvent.pageY, y: e.nativeEvent.pageY, t: Date.now(), v: 0 };
        },
        onResponderMove: (e: GestureResponderEvent) => {
          const g = grab.current;
          if (!g) return;
          const now = Date.now();
          const y = e.nativeEvent.pageY;
          g.v = (y - g.y) / Math.max(1, now - g.t);
          g.y = y;
          g.t = now;
          const dy = y - g.y0;
          drag.set(dy > 0 ? dy : dy * 0.25); // rubber band upwards
        },
        onResponderRelease: () => {
          const g = grab.current;
          grab.current = null;
          if (!g) return;
          if (g.y - g.y0 > 110 || g.v > 0.8) onClose();
          else drag.set(withSpring(0, motion.sheetSpring));
        },
      };

  return (
    <Modal visible={mounted} transparent animationType="none" onRequestClose={onClose} accessibilityViewIsModal>
      <Animated.View style={[styles.backdrop, { backgroundColor: colors.overlay }, webBlur(glass, glass.backdropBlur), backdropStyle]}>
        <Pressable accessibilityLabel={vi.common.close} style={StyleSheet.absoluteFill} onPress={onClose} />
      </Animated.View>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={[styles.container, centered && styles.centeredContainer]}
        pointerEvents="box-none"
      >
        <Animated.View style={[centered ? styles.dialogWrap : styles.sheetWrap, sheetStyle]}>
          <Glass
            kind="sheet"
            radius={28}
            accessibilityLabel={label}
            style={[
              styles.sheet,
              centered
                ? [styles.dialog, { paddingBottom: spacing.xl + insets.bottom / 2 }]
                : {
                    borderBottomLeftRadius: 0,
                    borderBottomRightRadius: 0,
                    marginBottom: -OVERSHOOT,
                    paddingBottom: Math.max(insets.bottom + spacing.sm, spacing.xl) + OVERSHOOT,
                  },
            ]}
          >
            {!centered && (
              <View {...grabber} style={styles.grabZone} accessible={false}>
                <View style={[styles.grabber, { backgroundColor: colors.grabber }]} />
              </View>
            )}
            {children}
          </Glass>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFill },
  container: { flex: 1, justifyContent: 'flex-end' },
  centeredContainer: { justifyContent: 'center', alignItems: 'center' },
  sheetWrap: { width: '100%' },
  dialogWrap: { width: 560, maxWidth: '92%' },
  sheet: {
    paddingHorizontal: spacing.xl - 4,
    paddingTop: spacing.xs,
    gap: spacing.md + 2,
  },
  dialog: { paddingTop: spacing.xl },
  grabZone: { alignSelf: 'stretch', alignItems: 'center', paddingTop: 6, paddingBottom: spacing.xs, marginHorizontal: -spacing.lg },
  grabber: { width: 40, height: 5, borderRadius: 3 },
});
