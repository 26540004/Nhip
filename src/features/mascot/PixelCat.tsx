/**
 * The pixel mascot, drawn with plain Views (no SVG/native module): sits and blinks, sleeps
 * with floating "z", hops with hearts, or walks. Respects the system "reduce motion" setting.
 */
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import { AppText } from '../../components/AppText';
import { useTheme } from '../../theme/ThemeProvider';
import type { MascotPalette } from '../../theme/tokens';
import { HEART_RUNS, type Run, SIT_LAYERS, WALK_FRAMES } from './sprites';

export type CatPose = 'sit' | 'sleep' | 'happy' | 'walk';

const nativeDriver = Platform.OS !== 'web';

export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((v) => alive && setReduced(v))
      .catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);
  return reduced;
}

function Pixels({ runs, px, palette, dx = 0 }: { runs: readonly Run[]; px: number; palette: MascotPalette; dx?: number }) {
  // A hair of overlap hides seams on screens with fractional pixel ratios.
  const bleed = px >= 3 ? 0.5 : 0;
  return (
    <>
      {runs.map((r, i) => (
        <View
          key={i}
          style={{
            position: 'absolute',
            left: (r.x + dx) * px,
            top: r.y * px,
            width: r.w * px + bleed,
            height: px + bleed,
            backgroundColor: palette[r.k],
          }}
        />
      ))}
    </>
  );
}

/** Alternates between true/false every `ms` (false while `on` is false). */
function useToggle(on: boolean, ms: number): boolean {
  const [v, setV] = useState(false);
  useEffect(() => {
    if (!on) return;
    const id = setInterval(() => setV((x) => !x), ms);
    return () => clearInterval(id);
  }, [on, ms]);
  return on && v;
}

/** Short blink every ~4.5 s. */
function useBlink(on: boolean): boolean {
  const [shut, setShut] = useState(false);
  useEffect(() => {
    if (!on) return;
    let t2: ReturnType<typeof setTimeout> | undefined;
    const id = setInterval(() => {
      setShut(true);
      t2 = setTimeout(() => setShut(false), 220);
    }, 4500);
    return () => {
      clearInterval(id);
      if (t2) clearTimeout(t2);
    };
  }, [on]);
  return on && shut;
}

function Floating({ children, delay, still, style }: { children: React.ReactNode; delay: number; still: boolean; style: ViewStyle }) {
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (still) {
      v.setValue(0.4);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(delay),
        Animated.timing(v, { toValue: 1, duration: 1800, easing: Easing.out(Easing.quad), useNativeDriver: nativeDriver }),
        Animated.timing(v, { toValue: 0, duration: 0, useNativeDriver: nativeDriver }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [v, delay, still]);
  const opacity = v.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 1, 0] });
  const translateY = v.interpolate({ inputRange: [0, 1], outputRange: [6, -18] });
  return (
    <Animated.View pointerEvents="none" style={[styles.abs, style, { opacity, transform: [{ translateY }] }]}>
      {children}
    </Animated.View>
  );
}

export function PixelCat({
  pose = 'sit',
  px = 4,
  label,
  onPress,
  palette: paletteOverride,
}: {
  pose?: CatPose;
  /** Screen points per art pixel (4 → 64 × 64). */
  px?: number;
  /** Accessibility label; the cat is decorative when omitted. */
  label?: string;
  onPress?: () => void;
  palette?: MascotPalette;
}) {
  const theme = useTheme();
  const palette = paletteOverride ?? theme.mascot;
  const reduced = useReducedMotion();
  const animate = !reduced;
  const tailFlick = useToggle(animate && pose === 'sit', 700);
  const shut = useBlink(animate && pose === 'sit');
  const step = useToggle(animate && pose === 'walk', 260);
  const [hop] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (pose !== 'happy' || !animate) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(hop, { toValue: 1, duration: 300, easing: Easing.out(Easing.quad), useNativeDriver: nativeDriver }),
        Animated.timing(hop, { toValue: 0, duration: 380, easing: Easing.bounce, useNativeDriver: nativeDriver }),
        Animated.delay(320),
      ]),
    );
    loop.start();
    return () => {
      loop.stop();
      hop.setValue(0);
    };
  }, [pose, animate, hop]);

  const walking = pose === 'walk';
  const w = 16 * px;
  const h = (walking ? 12 : 16) * px;
  const glow: ViewStyle | null =
    palette.glow && Platform.OS === 'web'
      ? ({ filter: `drop-shadow(0 0 ${Math.max(2, px * 0.75)}px ${palette.glow})` } as ViewStyle)
      : null;
  const translateY = hop.interpolate({ inputRange: [0, 1], outputRange: [0, -3 * px] });

  const art = (
    <Animated.View style={[{ width: w, height: h }, glow, { transform: [{ translateY }] }]}>
      {walking ? (
        <Pixels runs={WALK_FRAMES[step ? 1 : 0]!} px={px} palette={palette} />
      ) : (
        <>
          <Pixels runs={SIT_LAYERS.body} px={px} palette={palette} />
          <Pixels runs={SIT_LAYERS.tail} px={px} palette={palette} dx={tailFlick ? -1 : 0} />
          <Pixels runs={pose === 'sleep' || shut ? SIT_LAYERS.eyesClosed : SIT_LAYERS.eyesOpen} px={px} palette={palette} />
        </>
      )}
    </Animated.View>
  );

  const extras = (
    <>
      {pose === 'happy' && (
        <>
          <Floating delay={0} still={reduced} style={{ left: w * 0.05, top: -px * 2 }}>
            <View style={{ width: 5 * (px / 2), height: 4 * (px / 2) }}>
              <Pixels runs={HEART_RUNS} px={px / 2} palette={palette} />
            </View>
          </Floating>
          <Floating delay={700} still={reduced} style={{ left: w * 0.62, top: -px * 3 }}>
            <View style={{ width: 5 * (px / 2), height: 4 * (px / 2) }}>
              <Pixels runs={HEART_RUNS} px={px / 2} palette={palette} />
            </View>
          </Floating>
        </>
      )}
      {pose === 'sleep' && (
        <>
          <Floating delay={0} still={reduced} style={{ left: w * 0.78, top: -px }}>
            <AppText variant="secondary" weight="bold" style={{ color: theme.colors.primaryText }}>
              z
            </AppText>
          </Floating>
          <Floating delay={900} still={reduced} style={{ left: w * 0.92, top: -px * 3 }}>
            <AppText variant="meta" weight="bold" style={{ color: theme.colors.primaryText }}>
              z
            </AppText>
          </Floating>
        </>
      )}
    </>
  );

  if (onPress) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={onPress}
        hitSlop={8}
        style={({ pressed }) => [styles.wrap, { width: w, height: h, opacity: pressed ? 0.85 : 1 }]}
      >
        {art}
        {extras}
      </Pressable>
    );
  }
  return (
    <View
      accessible={!!label}
      accessibilityRole={label ? 'image' : undefined}
      accessibilityLabel={label}
      importantForAccessibility={label ? 'yes' : 'no-hide-descendants'}
      pointerEvents="none"
      style={[styles.wrap, { width: w, height: h }]}
    >
      {art}
      {extras}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { overflow: 'visible' },
  abs: { position: 'absolute' },
});
