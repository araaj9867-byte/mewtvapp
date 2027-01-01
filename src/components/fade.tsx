import { useEffect, useState, type ReactNode } from 'react';
import { Animated, Easing, Platform, type StyleProp, type ViewStyle } from 'react-native';

/** Runs on the phone's UI thread, so it stays smooth while the app is busy. */
export const NATIVE = Platform.OS !== 'web';

/** Fades its content in and out instead of popping. Hidden content can't be touched. */
export function Fade({ show, touch = false, style, children }: { show: boolean; touch?: boolean; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const [v] = useState(() => new Animated.Value(show ? 1 : 0));
  useEffect(() => {
    Animated.timing(v, { toValue: show ? 1 : 0, duration: show ? 140 : 220, easing: Easing.out(Easing.quad), useNativeDriver: NATIVE }).start();
  }, [show, v]);
  return (
    <Animated.View pointerEvents={show && touch ? 'box-none' : 'none'} aria-hidden={!show} style={[style, { opacity: v }]}>
      {children}
    </Animated.View>
  );
}
