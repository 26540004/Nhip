/**
 * Rotary time dial: drag the knob round like an air-conditioner dial (each turn = 1 hour,
 * every minute selectable), tap a spot on the ring to jump to that minute, arrows/PageUp on a
 * keyboard, swipe up/down with VoiceOver. Drawn with plain Views (60 ticks, 60 arc segments).
 */
import { memo, useLayoutEffect, useMemo, useRef } from 'react';
import { type GestureResponderEvent, Platform, StyleSheet, View } from 'react-native';
import { vi } from '../i18n/vi';
import { dayPart, knobDelta, minuteFromPoint, pointForMinute, tickKind, type TickKind, withMinute, wrapDay } from '../lib/time/dial';
import { useTheme } from '../theme/ThemeProvider';
import type { ColorTokens } from '../theme/tokens';
import { AppText } from './AppText';

const TRACK = 22;

function Ticks({ size, colors }: { size: number; colors: ColorTokens['dial'] }) {
  const c = size / 2;
  return (
    <>
      {Array.from({ length: 60 }, (_, i) => {
        const major = i % 5 === 0;
        const len = major ? 12 : 6;
        const w = major ? 3 : 2;
        const r = c - 10; // both kinds centred on the same circle, like the design
        const p = pointForMinute(i, r);
        return (
          <View
            key={i}
            style={{
              position: 'absolute',
              left: c + p.x - w / 2,
              top: c + p.y - len / 2,
              width: w,
              height: len,
              borderRadius: w / 2,
              backgroundColor: major ? colors.tickMajor : colors.tickMinor,
              transform: [{ rotate: `${i * 6}deg` }],
            }}
          />
        );
      })}
    </>
  );
}

/** Arc from 12 o'clock to `minute`, as 60 overlapping segments (no SVG needed). */
const Arc = memo(function Arc({ size, minute, color, ring }: { size: number; minute: number; color: string; ring: number }) {
  const c = size / 2;
  const seg = (2 * Math.PI * (ring + TRACK / 2)) / 60 + 1.5;
  return (
    <>
      {minute > 0 && (
        <View
          style={{
            position: 'absolute',
            left: c - TRACK / 2,
            top: c - ring - TRACK / 2,
            width: TRACK,
            height: TRACK,
            borderRadius: TRACK / 2,
            backgroundColor: color,
          }}
        />
      )}
      {Array.from({ length: minute }, (_, i) => {
        const p = pointForMinute(i + 0.5, ring);
        return (
          <View
            key={i}
            style={{
              position: 'absolute',
              left: c + p.x - seg / 2,
              top: c + p.y - TRACK / 2,
              width: seg,
              height: TRACK,
              backgroundColor: color,
              transform: [{ rotate: `${(i + 0.5) * 6}deg` }],
            }}
          />
        );
      })}
    </>
  );
});

export function TimeDial({
  value,
  onChange,
  onTick,
  size: requested = 280,
}: {
  /** Minute of day (0–1439). */
  value: number;
  onChange: (total: number) => void;
  /** Called once per step (for sounds/haptics). */
  onTick?: (kind: TickKind) => void;
  size?: number;
}) {
  const { colors } = useTheme();
  const dial = colors.dial;
  const size = requested;
  const c = size / 2;
  const ring = c - 28; // centre line of the track
  const h = Math.floor(value / 60);
  const m = value % 60;
  const knob = pointForMinute(m, ring);
  const last = useRef<number | null>(null);
  const valueRef = useRef(value);
  // Handlers read the latest value: several moves can arrive before the next render.
  useLayoutEffect(() => {
    valueRef.current = value;
  }, [value]);

  const set = (next: number) => {
    const prev = valueRef.current;
    const t = wrapDay(next);
    if (t === prev) return;
    valueRef.current = t;
    onTick?.(tickKind(prev, t));
    onChange(t);
  };

  const at = (e: GestureResponderEvent) => ({ dx: e.nativeEvent.locationX - c, dy: e.nativeEvent.locationY - c });

  const responder = {
    onStartShouldSetResponder: () => true,
    onMoveShouldSetResponder: () => true,
    onResponderTerminationRequest: () => false,
    onResponderGrant: (e: GestureResponderEvent) => {
      const { dx, dy } = at(e);
      const dist = Math.hypot(dx, dy);
      const minute = minuteFromPoint(dx, dy);
      last.current = minute;
      // A tap on the ring jumps to that minute (same hour); the centre only starts a drag.
      if (dist > ring - TRACK && dist < c + 4) set(withMinute(valueRef.current, minute));
    },
    onResponderMove: (e: GestureResponderEvent) => {
      const { dx, dy } = at(e);
      if (Math.hypot(dx, dy) < 24) return; // too close to the centre to tell the angle
      const minute = minuteFromPoint(dx, dy);
      if (last.current == null) last.current = minute;
      const d = knobDelta(last.current, minute);
      if (d !== 0) {
        last.current = minute;
        set(valueRef.current + d);
      }
    },
    onResponderRelease: () => {
      last.current = null;
    },
  };

  const webKeys =
    Platform.OS === 'web'
      ? {
          focusable: true,
          onKeyDown: (e: { nativeEvent: { key: string }; preventDefault: () => void }) => {
            const step = ({ ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 60, PageDown: -60 } as Record<string, number>)[
              e.nativeEvent.key
            ];
            if (step) {
              e.preventDefault();
              set(valueRef.current + step);
            }
          },
        }
      : null;

  const ticks = useMemo(() => <Ticks size={size} colors={dial} />, [size, dial]);

  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={vi.timePicker.dialLabel}
      accessibilityValue={{ min: 0, max: 1439, now: value, text: vi.timePicker.valueText(h, m) }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => set(valueRef.current + (e.nativeEvent.actionName === 'increment' ? 1 : -1))}
      {...webKeys}
      {...responder}
      style={[styles.root, { width: size, height: size, borderRadius: c }, Platform.OS === 'web' && styles.webGrab]}
    >
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <View style={[styles.abs, { left: 1, top: 1, width: size - 2, height: size - 2, borderRadius: c, backgroundColor: dial.disc }]} />
        {ticks}
        <View
          style={[
            styles.abs,
            {
              left: c - ring - TRACK / 2,
              top: c - ring - TRACK / 2,
              width: (ring + TRACK / 2) * 2,
              height: (ring + TRACK / 2) * 2,
              borderRadius: ring + TRACK / 2,
              borderWidth: TRACK,
              borderColor: dial.track,
            },
          ]}
        />
        <Arc size={size} minute={m} color={dial.progress} ring={ring} />
        <View
          style={[
            styles.abs,
            { left: c - (ring - TRACK), top: c - (ring - TRACK), width: (ring - TRACK) * 2, height: (ring - TRACK) * 2 },
            { borderRadius: ring - TRACK, backgroundColor: dial.inner },
          ]}
        />
        <View
          style={[
            styles.abs,
            styles.knob,
            { left: c + knob.x - 17, top: c + knob.y - 17, backgroundColor: dial.knob, borderColor: dial.knobStroke },
            colors.scheme === 'dark' && { boxShadow: `0 0 8px ${dial.knobStroke}` },
          ]}
        >
          <View style={[styles.knobDot, { backgroundColor: dial.knobStroke }]} />
        </View>
        <View style={[StyleSheet.absoluteFill, styles.center]}>
          <AppText variant="clock" tone="heading" numeric>
            {String(h).padStart(2, '0')}:{String(m).padStart(2, '0')}
          </AppText>
          <AppText variant="secondary" tone="muted">
            {vi.timePicker.dayPart(dayPart(h))}
          </AppText>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { alignSelf: 'center' },
  webGrab: { cursor: 'grab', touchAction: 'none', userSelect: 'none' } as object,
  abs: { position: 'absolute' },
  knob: { width: 34, height: 34, borderRadius: 17, borderWidth: 3, alignItems: 'center', justifyContent: 'center' },
  knobDot: { width: 10, height: 10, borderRadius: 5 },
  center: { alignItems: 'center', justifyContent: 'center', gap: 4 },
});
