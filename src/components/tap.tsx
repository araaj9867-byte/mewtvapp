import { useState } from 'react';
import { Animated, Platform, Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
const useNativeDriver = Platform.OS !== 'web';

const press = (v: Animated.Value) => Animated.timing(v, { toValue: 1, duration: 90, useNativeDriver }).start();
const release = (v: Animated.Value) => Animated.spring(v, { toValue: 0, stiffness: 320, damping: 20, mass: 0.7, useNativeDriver }).start();

/**
 * A Pressable that eases in under the finger and springs back. The movement
 * runs on the UI thread, so it stays smooth while the next page is loading.
 * Nothing is set up before the first touch: rows full of cards stay cheap.
 */
export function Tap({ style, scale = 0.96, ...props }: Omit<PressableProps, 'style' | 'onPressIn' | 'onPressOut'> & { style?: StyleProp<ViewStyle>; scale?: number }) {
  const [v, setV] = useState<Animated.Value | null>(null);
  return (
    <AnimatedPressable
      {...props}
      onPressIn={() => {
        const value = v ?? new Animated.Value(0);
        if (!v) setV(value);
        press(value);
      }}
      onPressOut={() => v && release(v)}
      style={[
        style,
        v && {
          opacity: v.interpolate({ inputRange: [0, 1], outputRange: [1, 0.86], extrapolate: 'clamp' }),
          transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, scale] }) }],
        },
      ]}
    />
  );
}
