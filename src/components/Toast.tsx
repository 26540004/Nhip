import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown, ReduceMotion } from 'react-native-reanimated';
import { create } from 'zustand';
import { useInsets } from '../hooks/useInsets';
import { useTheme } from '../theme/ThemeProvider';
import { radius, spacing } from '../theme/tokens';
import { AppText } from './AppText';
import { Glass } from './Glass';

interface ToastState {
  message: string | null;
  tone: 'info' | 'error';
  action?: { label: string; onPress: () => void };
  durationMs: number;
  id: number;
}

const useToastStore = create<ToastState>(() => ({ message: null, tone: 'info', durationMs: 3000, id: 0 }));

export function showToast(message: string, opts: { tone?: 'info' | 'error'; action?: ToastState['action']; durationMs?: number } = {}) {
  useToastStore.setState((s) => ({
    message,
    tone: opts.tone ?? 'info',
    action: opts.action,
    durationMs: opts.durationMs ?? 3000,
    id: s.id + 1,
  }));
}

const ENTER = FadeInDown.springify().damping(16).stiffness(220).reduceMotion(ReduceMotion.System);
const EXIT = FadeOutDown.duration(180).reduceMotion(ReduceMotion.System);

/** A glass pill that springs up above the tab bar and slips away again. */
export function ToastHost() {
  const { colors } = useTheme();
  const insets = useInsets();
  const { message, tone, action, durationMs, id } = useToastStore();

  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => useToastStore.setState({ message: null }), durationMs);
    return () => clearTimeout(t);
  }, [id, message, durationMs]);

  // The wrapper stays mounted so the toast can animate out.
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: insets.bottom + 88 }]}>
      {message && (
        <Animated.View key={id} entering={ENTER} exiting={EXIT} style={styles.slot}>
          <Glass
            kind="control"
            radius={radius.card}
            accessibilityRole="alert"
            accessibilityLiveRegion="polite"
            style={[styles.toast, tone === 'error' && { borderColor: colors.danger }]}
          >
            <AppText variant="secondary" tone={tone === 'error' ? 'danger' : 'heading'} style={styles.flex}>
              {message}
            </AppText>
            {action && (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  action.onPress();
                  useToastStore.setState({ message: null });
                }}
                hitSlop={8}
              >
                <AppText variant="secondary" tone="primary" weight="semibold">
                  {action.label}
                </AppText>
              </Pressable>
            )}
          </Glass>
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center', paddingHorizontal: spacing.lg },
  slot: { width: '100%', maxWidth: 520 },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
});
