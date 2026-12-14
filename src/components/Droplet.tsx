/**
 * The glass "droplet" behind the selected tab or segment. It glides to the new item on a spring
 * and stretches on the way (a quick leading edge, a lazier trailing edge), then settles back into
 * shape, like the selection in Apple's Liquid Glass tab bar.
 */
import { useEffect } from 'react';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated';
import { useTheme } from '../theme/ThemeProvider';
import { motion } from '../theme/tokens';

export interface DropletRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function Droplet({ rect, axis = 'x', radius }: { rect: DropletRect | null; axis?: 'x' | 'y'; radius: number }) {
  const { glass } = useTheme();
  const reduced = useReducedMotion();
  const lead = useSharedValue(0);
  const lag = useSharedValue(0);
  const size = useSharedValue(0);
  const cross = useSharedValue(0);
  const crossSize = useSharedValue(0);
  const shown = useSharedValue(0);

  const x = rect?.x;
  const y = rect?.y;
  const w = rect?.width;
  const h = rect?.height;
  useEffect(() => {
    if (x == null || y == null || w == null || h == null) return;
    const pos = axis === 'x' ? x : y;
    const len = axis === 'x' ? w : h;
    cross.set(axis === 'x' ? y : x);
    crossSize.set(axis === 'x' ? h : w);
    if (shown.get() === 0 || reduced) {
      // First placement (or reduced motion): appear in place, no glide.
      lead.set(pos);
      lag.set(pos);
      size.set(len);
      shown.set(1);
      return;
    }
    lead.set(withSpring(pos, motion.dropletHead));
    lag.set(withSpring(pos, motion.dropletTail));
    size.set(withSpring(len, motion.dropletHead));
  }, [x, y, w, h, axis, reduced, lead, lag, size, cross, crossSize, shown]);

  const style = useAnimatedStyle(() => {
    const start = Math.min(lead.value, lag.value);
    const stretch = Math.abs(lead.value - lag.value);
    const squash = Math.min(0.16, stretch / 360); // thinner while stretched, like a drop in motion
    // Position by transform (composited, smooth); only the stretch changes the size.
    return axis === 'x'
      ? {
          opacity: shown.value,
          width: size.value + stretch,
          height: crossSize.value,
          transform: [{ translateX: start }, { translateY: cross.value }, { scaleY: 1 - squash }],
        }
      : {
          opacity: shown.value,
          height: size.value + stretch,
          width: crossSize.value,
          transform: [{ translateX: cross.value }, { translateY: start }, { scaleX: 1 - squash }],
        };
  });

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        {
          position: 'absolute',
          left: 0,
          top: 0,
          borderRadius: radius,
          backgroundColor: glass.tint,
          borderWidth: 1,
          borderColor: glass.tintBorder,
          backgroundImage: glass.sheen,
          boxShadow: `inset 0 1px 0 ${glass.highlight}`,
        },
        style,
      ]}
    />
  );
}
