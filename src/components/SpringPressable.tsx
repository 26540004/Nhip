/**
 * Liquid press: a pressable that squashes a little on press-in and bounces back on release
 * (Reanimated springs; nothing moves when the system asks for reduced motion).
 */
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated';
import { motion } from '../theme/tokens';

export const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function useSpringPress(scaleTo = 0.95) {
  const reduced = useReducedMotion();
  const scale = useSharedValue(1);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return {
    style,
    onPressIn: () => {
      if (!reduced) scale.set(withSpring(scaleTo, motion.pressIn));
    },
    onPressOut: () => {
      scale.set(withSpring(1, motion.pressOut));
    },
  };
}

export function SpringPressable({
  scaleTo,
  style,
  onPressIn,
  onPressOut,
  ...rest
}: Omit<PressableProps, 'style'> & { scaleTo?: number; style?: StyleProp<ViewStyle> }) {
  const press = useSpringPress(scaleTo);
  return (
    <AnimatedPressable
      {...rest}
      onPressIn={(e) => {
        press.onPressIn();
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        press.onPressOut();
        onPressOut?.(e);
      }}
      style={[style, press.style]}
    />
  );
}
