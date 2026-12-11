/**
 * Mascot overlay above every screen (never takes touches): a quick hop with hearts when a task
 * is checked off, and now and then a short walk along the bottom of Today. It keeps out of the
 * bottom-right corner (the hosting badge lives there) and away from buttons.
 */
import { usePathname } from 'expo-router';
import { useEffect, useState } from 'react';
import { Animated, AppState, Easing, Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useInsets } from '../../hooks/useInsets';
import { useResponsive } from '../../hooks/useResponsive';
import { usePrefsStore } from '../../stores/prefs';
import { markActive, useMascotEvents } from './events';
import { PixelCat, useReducedMotion } from './PixelCat';

const nativeDriver = Platform.OS !== 'web';
const PX = 3;
/** Height of the phone tab bar above the safe area (see AppTabBar). */
const TAB_BAR = 72;
const SIDEBAR = 240;

export function MascotHost() {
  const enabled = usePrefsStore((s) => s.mascot.enabled);
  const insets = useInsets();
  const { mode } = useResponsive();
  const { width } = useWindowDimensions();
  const pathname = usePathname();
  const reduced = useReducedMotion();
  const [celebrating, setCelebrating] = useState(false);
  const [walking, setWalking] = useState(false);
  const [pop] = useState(() => new Animated.Value(0));
  const [walk] = useState(() => new Animated.Value(0));

  // Record visits (for the "lâu chưa mở" greeting) at start and whenever the app comes back.
  useEffect(() => {
    markActive();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') markActive();
    });
    const id = setInterval(() => AppState.currentState === 'active' && markActive(), 10 * 60_000);
    return () => {
      sub.remove();
      clearInterval(id);
    };
  }, []);

  // Celebrate each completion (the store is bumped by celebrateDone()).
  useEffect(() => {
    let anim: Animated.CompositeAnimation | null = null;
    const unsub = useMascotEvents.subscribe((s, prev) => {
      if (s.doneTick === prev.doneTick) return;
      anim?.stop();
      setCelebrating(true);
      pop.setValue(0);
      anim = Animated.sequence([
        Animated.timing(pop, { toValue: 1, duration: 220, easing: Easing.out(Easing.back(1.5)), useNativeDriver: nativeDriver }),
        Animated.delay(1500),
        Animated.timing(pop, { toValue: 0, duration: 260, easing: Easing.in(Easing.quad), useNativeDriver: nativeDriver }),
      ]);
      anim.start(({ finished }) => finished && setCelebrating(false));
    });
    return () => {
      unsub();
      anim?.stop();
    };
  }, [pop]);

  // An occasional stroll across Today (every 6–12 minutes while the app is open there).
  const onToday = pathname === '/';
  useEffect(() => {
    if (!enabled || reduced || !onToday) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      timer = setTimeout(
        () => {
          if (!alive) return;
          if (AppState.currentState !== 'active') return schedule();
          setWalking(true);
          walk.setValue(0);
          Animated.timing(walk, { toValue: 1, duration: 9000, easing: Easing.linear, useNativeDriver: nativeDriver }).start(() => {
            setWalking(false);
            if (alive) schedule();
          });
        },
        (6 + Math.random() * 6) * 60_000,
      );
    };
    schedule();
    return () => {
      alive = false;
      clearTimeout(timer);
      walk.stopAnimation();
    };
  }, [enabled, reduced, onToday, walk]);

  const strolling = walking && onToday && !reduced;
  if (!enabled || (!celebrating && !strolling)) return null;

  const left = mode === 'desktop' ? SIDEBAR + 24 : 20;
  const bottom = (mode === 'desktop' ? 16 : TAB_BAR) + insets.bottom + 8;
  // Walk from the left edge to just before the right corner, then out of sight.
  const span = Math.max(0, width - left - 16 * PX - 180);
  const translateX = walk.interpolate({ inputRange: [0, 0.9, 1], outputRange: [-16 * PX, span, span + 40] });
  const walkOpacity = walk.interpolate({ inputRange: [0, 0.05, 0.9, 1], outputRange: [0, 1, 1, 0] });
  const popScale = pop.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] });

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {celebrating && (
        <Animated.View style={[styles.abs, { left, bottom, opacity: pop, transform: [{ scale: popScale }] }]}>
          <PixelCat pose="happy" px={PX + 1} />
        </Animated.View>
      )}
      {strolling && !celebrating && (
        <Animated.View style={[styles.abs, { left, bottom, opacity: walkOpacity, transform: [{ translateX }] }]}>
          <PixelCat pose="walk" px={PX} />
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  abs: { position: 'absolute' },
});
