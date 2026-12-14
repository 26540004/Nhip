/**
 * Clock time picker (TimeField's sheet): a face with tick lines only and a digital clock in the
 * middle. The ring changes the minutes (1 turn = 60) or, after tapping the hour digits, the hours
 * (1 turn = 24); 59 → 00 keeps the hour. While it turns, a glint trails the current tick in the
 * direction of the turn and the rim glows softly.
 *
 * Input: drag round the ring (a tap jumps there) · mouse wheel on the face · wheel or vertical
 * swipe on the hour / minute digits · arrow keys on the digits · VoiceOver swipe up/down.
 * Every visual layer ignores touches, so touch coordinates are always relative to the face.
 */
import { type ComponentRef, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { type GestureResponderEvent, Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { vi } from '../i18n/vi';
import {
  angleAt,
  angleDelta,
  type ClockUnit,
  clockTick,
  setFromAngle,
  shortSteps,
  STEPS_PER_TURN,
  stepIndex,
  stepTime,
  SWIPE_STEP_PX,
  swipeSteps,
  takeSteps,
  wheelPixels,
  wheelStep,
} from '../lib/time/clock';
import { dayPart, type TickKind } from '../lib/time/dial';
import { useTheme } from '../theme/ThemeProvider';
import { type ColorTokens, fade } from '../theme/tokens';
import { noOutline } from '../theme/web';
import { AppText } from './AppText';

const HEAD_SPRING = { damping: 26, stiffness: 900, mass: 0.5 };
const SWITCH_SPRING = { damping: 24, stiffness: 420, mass: 0.6 };
/** Comet tail: segments every 4°, fading out. */
const TAIL = Array.from({ length: 9 }, (_, i) => ({ angle: -(i + 1) * 4, opacity: 0.95 * Math.pow(1 - (i + 1) / 10, 1.3) }));

function polar(c: number, r: number, deg: number) {
  const a = (deg * Math.PI) / 180;
  return { x: c + r * Math.sin(a), y: c - r * Math.cos(a) };
}

/** Static tick lines of one unit (60 for minutes, 24 for hours). */
function Ticks({ size, unit, colors }: { size: number; unit: ClockUnit; colors: ColorTokens['clock'] }) {
  const c = size / 2;
  const r = c - 16;
  const n = STEPS_PER_TURN[unit];
  return (
    <>
      {Array.from({ length: n }, (_, i) => {
        const kind = unit === 'minute' ? (i % 15 === 0 ? 2 : i % 5 === 0 ? 1 : 0) : i % 6 === 0 ? 2 : i % 3 === 0 ? 1 : 0;
        const len = [6, 11, 15][kind]!;
        const w = [2, 2.5, 3][kind]!;
        const deg = (i / n) * 360;
        const p = polar(c, r, deg);
        return (
          <View
            key={i}
            style={{
              position: 'absolute',
              left: p.x - w / 2,
              top: p.y - len / 2,
              width: w,
              height: len,
              borderRadius: w / 2,
              backgroundColor: kind ? colors.tickMajor : colors.tick,
              transform: [{ rotate: `${deg}deg` }],
            }}
          />
        );
      })}
    </>
  );
}

type Drag = { mode: 'ring' | ClockUnit; lastAngle: number; accum: number; x0: number; y0: number; lastY: number; moved: boolean };

export function ClockPicker({
  value,
  onChange,
  onTick,
  size = 280,
}: {
  /** Minute of day (0–1439). */
  value: number;
  onChange: (total: number) => void;
  /** Once per step (sounds / haptics). */
  onTick?: (kind: TickKind) => void;
  size?: number;
}) {
  const { colors, glass } = useTheme();
  const { width } = useWindowDimensions();
  const clock = colors.clock;
  const reduced = useReducedMotion();
  const c = size / 2;
  const r = c - 16;
  const innerR = Math.round(c * 0.62);
  const h = Math.floor(value / 60);
  const m = value % 60;

  const [unit, setUnitState] = useState<ClockUnit>('minute');
  const [focus, setFocus] = useState<ClockUnit | null>(null);
  const unitRef = useRef<ClockUnit>('minute');
  const valueRef = useRef(value);
  const shownRef = useRef(value); // value the head and digits currently show
  const startAngle = (stepIndex(value, 'minute') / 60) * 360;
  const headTarget = useRef(startAngle);
  const drag = useRef<Drag | null>(null);
  const wheelAcc = useRef<Record<string, number>>({});
  const rootRef = useRef<ComponentRef<typeof View>>(null);

  const head = useSharedValue(startAngle);
  const dir = useSharedValue(1);
  const energy = useSharedValue(0);
  const pulse = useSharedValue(1);
  const hourShift = useSharedValue(0);
  const minuteShift = useSharedValue(0);
  const minuteFade = useSharedValue(1);

  // Handlers read the latest value: several moves can arrive before the next render.
  useLayoutEffect(() => {
    valueRef.current = value;
  }, [value]);

  const flash = (steps: number) => {
    dir.set(steps > 0 ? 1 : -1);
    if (reduced) return;
    energy.set(
      withSequence(withTiming(1, { duration: 70 }), withDelay(160, withTiming(0, { duration: 600, easing: Easing.out(Easing.quad) }))),
    );
    pulse.set(withSequence(withTiming(1.3, { duration: 60 }), withSpring(1, { damping: 14, stiffness: 520 })));
  };

  const moveHead = (u: ClockUnit, steps: number) => {
    if (u !== unitRef.current || steps === 0) return;
    headTarget.current += (steps * 360) / STEPS_PER_TURN[u];
    head.set(reduced ? headTarget.current : withSpring(headTarget.current, HEAD_SPRING));
    flash(steps);
  };

  const nudge = (u: ClockUnit, steps: number) => {
    if (reduced || steps === 0) return;
    const shift = u === 'hour' ? hourShift : minuteShift;
    // Odometer: going up, the new digits rise from below; going down, they drop from above.
    shift.set(withSequence(withTiming(steps > 0 ? 7 : -7, { duration: 0 }), withSpring(0, { damping: 20, stiffness: 700 })));
  };

  const apply = (next: number, u: ClockUnit, steps: number) => {
    const prev = valueRef.current;
    if (next === prev) return;
    valueRef.current = next;
    shownRef.current = next;
    onChange(next);
    onTick?.(clockTick(u, next));
    moveHead(u, steps);
    nudge(u, steps);
  };

  const step = (u: ClockUnit, steps: number) => apply(stepTime(valueRef.current, u, steps), u, steps);

  const jump = (next: number) => {
    const u = unitRef.current;
    apply(next, u, shortSteps(valueRef.current, next, u));
  };

  const setUnit = (u: ClockUnit) => {
    if (u === unitRef.current) return;
    unitRef.current = u;
    setUnitState(u);
    const want = (stepIndex(valueRef.current, u) / STEPS_PER_TURN[u]) * 360;
    const now = ((headTarget.current % 360) + 360) % 360;
    headTarget.current += (angleDelta((now * Math.PI) / 180, (want * Math.PI) / 180) * 180) / Math.PI;
    head.set(reduced ? headTarget.current : withSpring(headTarget.current, SWITCH_SPRING));
    minuteFade.set(withTiming(u === 'minute' ? 1 : 0, { duration: reduced ? 0 : 160 }));
  };

  // A value set from outside (typed "9:07", reopening the sheet) moves the head too.
  useEffect(() => {
    if (value === shownRef.current) return;
    const u = unitRef.current;
    const steps = shortSteps(shownRef.current, value, u);
    shownRef.current = value;
    moveHead(u, steps);
    nudge(u, steps);
    // moveHead/nudge only touch refs and shared values.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  // Mouse wheel (web): over the hour or minute digits it changes that unit, elsewhere the ring's.
  const wheelRef = useRef<(ev: WheelEvent) => void>(() => undefined);
  useEffect(() => {
    wheelRef.current = (ev: WheelEvent) => {
      const el = rootRef.current as unknown as HTMLElement | null;
      if (!el) return;
      ev.preventDefault();
      const rect = el.getBoundingClientRect();
      const dx = ev.clientX - rect.left - c;
      const dy = ev.clientY - rect.top - c;
      const zone: ClockUnit | 'ring' = Math.hypot(dx, dy) < innerR ? (dx < 0 ? 'hour' : 'minute') : 'ring';
      const { step: s, rest } = wheelStep(wheelAcc.current[zone] ?? 0, wheelPixels(ev.deltaY, ev.deltaMode));
      wheelAcc.current[zone] = rest;
      if (s) step(zone === 'ring' ? unitRef.current : zone, s);
    };
  });
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const el = rootRef.current as unknown as HTMLElement | null;
    if (!el?.addEventListener) return;
    const listener = (ev: WheelEvent) => wheelRef.current(ev);
    el.addEventListener('wheel', listener, { passive: false });
    return () => el.removeEventListener('wheel', listener);
  }, []);

  const at = (e: GestureResponderEvent) => ({ x: e.nativeEvent.locationX, y: e.nativeEvent.locationY });

  const responder = {
    onStartShouldSetResponder: () => true,
    onMoveShouldSetResponder: () => true,
    onResponderTerminationRequest: () => false,
    onResponderGrant: (e: GestureResponderEvent) => {
      const { x, y } = at(e);
      const dx = x - c;
      const dy = y - c;
      const mode = Math.hypot(dx, dy) < innerR ? (dx < 0 ? 'hour' : 'minute') : 'ring';
      drag.current = { mode, lastAngle: angleAt(dx, dy), accum: 0, x0: x, y0: y, lastY: y, moved: false };
    },
    onResponderMove: (e: GestureResponderEvent) => {
      const d = drag.current;
      if (!d) return;
      const { x, y } = at(e);
      if (!d.moved && Math.hypot(x - d.x0, y - d.y0) > 5) d.moved = true;
      if (d.mode === 'ring') {
        const dx = x - c;
        const dy = y - c;
        if (Math.hypot(dx, dy) < 18) return; // too close to the centre to tell the angle
        const a = angleAt(dx, dy);
        d.accum += angleDelta(d.lastAngle, a);
        d.lastAngle = a;
        const { steps, rest } = takeSteps(d.accum, unitRef.current);
        if (steps !== 0) {
          d.accum = rest;
          step(unitRef.current, steps);
        }
      } else {
        const steps = swipeSteps(y - d.lastY);
        if (steps !== 0) {
          d.lastY -= steps * SWIPE_STEP_PX;
          step(d.mode, steps);
        }
      }
    },
    onResponderRelease: () => {
      const d = drag.current;
      drag.current = null;
      if (!d || d.moved) return;
      if (d.mode === 'ring') jump(setFromAngle(valueRef.current, unitRef.current, d.lastAngle));
      else setUnit(d.mode);
    },
  };

  const keys = (u: ClockUnit) =>
    Platform.OS === 'web'
      ? {
          focusable: true,
          onFocus: () => setFocus(u),
          onBlur: () => setFocus(null),
          onKeyDown: (e: { nativeEvent: { key: string }; preventDefault: () => void }) => {
            const big = u === 'minute' ? 10 : 6;
            const k = e.nativeEvent.key;
            const steps = (
              { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: big, PageDown: -big } as Record<string, number>
            )[k];
            if (steps) {
              e.preventDefault();
              step(u, steps);
            } else if (k === 'Enter' || k === ' ') {
              e.preventDefault();
              setUnit(u);
            }
          },
        }
      : null;

  const headStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${head.value}deg` }] }));
  const tailStyle = useAnimatedStyle(() => ({ opacity: energy.value, transform: [{ rotate: `${head.value}deg` }, { scaleX: dir.value }] }));
  const glowStyle = useAnimatedStyle(() => ({ opacity: 0.45 + 0.55 * energy.value, transform: [{ scale: pulse.value }] }));
  const rimStyle = useAnimatedStyle(() => ({ opacity: 0.22 + 0.78 * energy.value }));
  const minuteTicks = useAnimatedStyle(() => ({ opacity: minuteFade.value }));
  const hourTicks = useAnimatedStyle(() => ({ opacity: 1 - minuteFade.value }));
  const hourDigits = useAnimatedStyle(() => ({
    opacity: 1 - Math.abs(hourShift.value) / 12,
    transform: [{ translateY: hourShift.value }],
  }));
  const minuteDigits = useAnimatedStyle(() => ({
    opacity: 1 - Math.abs(minuteShift.value) / 12,
    transform: [{ translateY: minuteShift.value }],
  }));

  const headTop = polar(c, r, 0);
  const digits = (u: ClockUnit, text: string, style: object) => {
    const active = unit === u;
    return (
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={u === 'hour' ? vi.timePicker.hour : vi.timePicker.minute}
        accessibilityValue={{ text: u === 'hour' ? vi.timePicker.hoursValue(h) : vi.timePicker.minutesValue(m) }}
        accessibilityHint={active ? vi.timePicker.ringOn : vi.timePicker.ringSwitch}
        accessibilityState={{ selected: active }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }, { name: 'activate' }]}
        onAccessibilityAction={(e) => {
          const name = e.nativeEvent.actionName;
          if (name === 'activate') setUnit(u);
          else step(u, name === 'increment' ? 1 : -1);
        }}
        {...keys(u)}
        style={[styles.group, active && { backgroundColor: clock.activeBg }, focus === u && { borderColor: colors.primaryText }, noOutline]}
      >
        <Animated.View style={style}>
          <AppText variant="clock" numeric style={{ color: active ? colors.primaryText : colors.textHeading }}>
            {text}
          </AppText>
        </Animated.View>
      </View>
    );
  };

  return (
    <View style={styles.wrap}>
      <View
        ref={rootRef}
        testID="clock-face"
        {...responder}
        style={[{ width: size, height: size, borderRadius: c }, Platform.OS === 'web' && styles.webGrab]}
      >
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          {/* Rim glow: faint at rest, brighter while turning. */}
          <Animated.View
            style={[
              styles.abs,
              { left: 0, top: 0, width: size, height: size, borderRadius: c, boxShadow: `0 0 30px ${clock.glow}` },
              rimStyle,
            ]}
          />
          <View
            style={[
              styles.abs,
              {
                left: 0,
                top: 0,
                width: size,
                height: size,
                borderRadius: c,
                backgroundColor: clock.face,
                borderColor: clock.faceBorder,
                borderWidth: 1,
                backgroundImage: glass.sheen,
                boxShadow: `inset 0 1px 0 ${glass.highlight}`,
              },
            ]}
          />
          <Animated.View style={[StyleSheet.absoluteFill, minuteTicks]}>
            <Ticks size={size} unit="minute" colors={clock} />
          </Animated.View>
          <Animated.View style={[StyleSheet.absoluteFill, hourTicks]}>
            <Ticks size={size} unit="hour" colors={clock} />
          </Animated.View>
          {/* Glint: a comet tail behind the current tick, mirrored when turning back. */}
          <Animated.View style={[StyleSheet.absoluteFill, tailStyle]}>
            {TAIL.map((s) => {
              const p = polar(c, r, s.angle);
              return (
                <View
                  key={s.angle}
                  style={[
                    styles.abs,
                    {
                      left: p.x - 1.5,
                      top: p.y - 7,
                      width: 3,
                      height: 14,
                      borderRadius: 1.5,
                      backgroundColor: clock.glint,
                      opacity: s.opacity,
                      transform: [{ rotate: `${s.angle}deg` }],
                    },
                  ]}
                />
              );
            })}
          </Animated.View>
          {/* Current value: a bright tick with a soft glow. */}
          <Animated.View style={[StyleSheet.absoluteFill, headStyle]}>
            <Animated.View
              style={[
                styles.abs,
                {
                  left: headTop.x - 24,
                  top: headTop.y - 24,
                  width: 48,
                  height: 48,
                  borderRadius: 24,
                  backgroundImage: `radial-gradient(circle, ${clock.glow} 0%, ${fade(clock.glow, 0)} 70%)`,
                },
                glowStyle,
              ]}
            />
            <View
              style={[
                styles.abs,
                {
                  left: headTop.x - 2,
                  top: headTop.y - 10,
                  width: 4,
                  height: 20,
                  borderRadius: 2,
                  backgroundColor: clock.head,
                  boxShadow: `0 0 10px ${clock.glow}`,
                },
              ]}
            />
          </Animated.View>
          {/* Centre: the digital clock. */}
          <View
            style={[
              styles.abs,
              styles.center,
              {
                left: c - innerR,
                top: c - innerR,
                width: innerR * 2,
                height: innerR * 2,
                borderRadius: innerR,
                backgroundColor: clock.inner,
                borderColor: clock.faceBorder,
                borderWidth: 1,
              },
            ]}
          >
            <View style={styles.digitsRow}>
              {digits('hour', String(h).padStart(2, '0'), hourDigits)}
              <AppText variant="clock" tone="muted" style={styles.colon}>
                :
              </AppText>
              {digits('minute', String(m).padStart(2, '0'), minuteDigits)}
            </View>
            <AppText variant="secondary" tone="muted">
              {vi.timePicker.dayPart(dayPart(h))}
            </AppText>
          </View>
        </View>
      </View>
      <AppText variant="meta" tone="muted" style={styles.hint}>
        {vi.timePicker.hint(unit, Platform.OS === 'web' && width >= 768)}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignSelf: 'center', alignItems: 'center', gap: 10 },
  webGrab: { cursor: 'grab', touchAction: 'none', userSelect: 'none' } as object,
  abs: { position: 'absolute' },
  center: { alignItems: 'center', justifyContent: 'center', gap: 2 },
  digitsRow: { flexDirection: 'row', alignItems: 'center' },
  group: { borderRadius: 14, paddingHorizontal: 6, borderWidth: 1.5, borderColor: 'transparent' },
  colon: { marginHorizontal: 1, marginTop: -4 },
  hint: { textAlign: 'center', maxWidth: 360 },
});
