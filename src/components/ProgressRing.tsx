/**
 * A ring that fills clockwise from 12 o'clock (Pomodoro). Plain Views: a track ring plus
 * short overlapping segments for the filled part, so no SVG module is needed.
 */
import { memo, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

const SEGMENTS = 120;

export const ProgressRing = memo(function ProgressRing({
  size,
  thickness,
  fraction,
  track,
  fill,
  inner,
  children,
}: {
  size: number;
  thickness: number;
  /** 0 → 1 */
  fraction: number;
  track: string;
  fill: string;
  /** Colour inside the ring. */
  inner: string;
  children?: ReactNode;
}) {
  const c = size / 2;
  const ring = c - thickness / 2; // centre line of the band
  const n = Math.round(Math.min(1, Math.max(0, fraction)) * SEGMENTS);
  const seg = (2 * Math.PI * (ring + thickness / 2)) / SEGMENTS + 1.2;
  return (
    <View style={{ width: size, height: size }}>
      <View
        pointerEvents="none"
        style={[
          styles.abs,
          {
            left: 0,
            top: 0,
            width: size,
            height: size,
            borderRadius: c,
            borderWidth: thickness,
            borderColor: track,
            backgroundColor: inner,
          },
        ]}
      />
      {n > 0 && (
        <View
          pointerEvents="none"
          style={[
            styles.abs,
            { left: c - thickness / 2, top: 0, width: thickness, height: thickness, borderRadius: thickness / 2, backgroundColor: fill },
          ]}
        />
      )}
      {Array.from({ length: n }, (_, i) => {
        const a = ((i + 0.5) / SEGMENTS) * 2 * Math.PI;
        const x = c + ring * Math.sin(a);
        const y = c - ring * Math.cos(a);
        return (
          <View
            key={i}
            pointerEvents="none"
            style={[
              styles.abs,
              {
                left: x - seg / 2,
                top: y - thickness / 2,
                width: seg,
                height: thickness,
                backgroundColor: fill,
                transform: [{ rotate: `${((i + 0.5) / SEGMENTS) * 360}deg` }],
              },
            ]}
          />
        );
      })}
      {n > 0 && n < SEGMENTS && (
        <View
          pointerEvents="none"
          style={[
            styles.abs,
            {
              left: c + ring * Math.sin((n / SEGMENTS) * 2 * Math.PI) - thickness / 2,
              top: c - ring * Math.cos((n / SEGMENTS) * 2 * Math.PI) - thickness / 2,
              width: thickness,
              height: thickness,
              borderRadius: thickness / 2,
              backgroundColor: fill,
            },
          ]}
        />
      )}
      <View style={[StyleSheet.absoluteFill, styles.center]}>{children}</View>
    </View>
  );
});

const styles = StyleSheet.create({
  abs: { position: 'absolute' },
  center: { alignItems: 'center', justifyContent: 'center' },
});
