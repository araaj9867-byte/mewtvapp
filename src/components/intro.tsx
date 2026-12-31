import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path, Rect } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';
import { colors } from '@/theme';
import { Wordmark } from './wordmark';

/**
 * Launch intro, played once per app start over the first screen (Reanimated,
 * runs on the UI thread):
 *
 *   1. The logo sits exactly where the native splash left it (110 dp, centre).
 *   2. The TV switches on: a scan line sweeps the screen, the play button pops.
 *   3. The ears twitch one after the other, like a cat hearing its name.
 *   4. A squash-and-stretch hop.
 *   5. The logo slides left, "MewTV" slides out from behind it, the tail draws.
 *   6. The logo settles back and fades while the black backdrop dissolves,
 *      revealing the app.
 *
 * About 1.75 s; with Reduce Motion on it is a short fade instead.
 */

const SIZE = 110; // same as imageWidth of the native splash in app.json
const END_SCALE = 0.62;
const GAP = 14;
const SCREEN_H = SIZE * 0.46;
const out = Easing.bezier(0.22, 1, 0.36, 1);
const inOut = Easing.bezier(0.65, 0, 0.35, 1);
const snap = { damping: 9, stiffness: 320, mass: 0.6 };

// Timeline (ms from start)
const T_SCAN = 80;
const T_EARS = 300;
const T_HOP = 380;
const T_SLIDE = 760;
const T_OFF = 1500;

let played = false;

export function Intro() {
  const [done, setDone] = useState(played);
  const [textW, setTextW] = useState(200);
  const reduce = useReducedMotion();

  const scan = useSharedValue(0); // scan line, top → bottom of the screen
  const play = useSharedValue(0);
  const earL = useSharedValue(0); // degrees
  const earR = useSharedValue(0);
  const squash = useSharedValue(0); // −1 squashed … 0 rest … 1 stretched
  const hop = useSharedValue(0); // px up
  const slide = useSharedValue(0); // 0 centred logo → 1 logo left + wordmark
  const tag = useSharedValue(0);
  const tail = useSharedValue(0);
  const off = useSharedValue(0); // exit
  const fade = useSharedValue(0); // Reduce Motion exit

  useEffect(() => {
    if (played) return;
    played = true;
    // Hand over from the native splash: our first frame matches it.
    requestAnimationFrame(() => SplashScreen.hide());
    const finish = (finished?: boolean) => {
      'worklet';
      if (finished) scheduleOnRN(setDone, true);
    };

    if (reduce) {
      play.value = 1;
      tail.value = 1;
      fade.value = withDelay(350, withTiming(1, { duration: 220 }, finish));
      return;
    }

    // 2. Switch on
    scan.value = withDelay(T_SCAN, withTiming(1, { duration: 300, easing: inOut }));
    play.value = withDelay(T_SCAN + 170, withSpring(1, snap));

    // 3. Ear twitch, left then right
    const twitch = (dir: 1 | -1) =>
      withSequence(withTiming(-16 * dir, { duration: 80, easing: out }), withTiming(7 * dir, { duration: 90, easing: inOut }), withSpring(0, snap));
    earL.value = withDelay(T_EARS, twitch(1));
    earR.value = withDelay(T_EARS + 90, twitch(-1));

    // 4. Squash, jump, land
    squash.value = withDelay(
      T_HOP,
      withSequence(
        withTiming(-1, { duration: 110, easing: inOut }),
        withTiming(1, { duration: 120, easing: out }),
        withTiming(0, { duration: 140, easing: inOut }),
        withTiming(-0.5, { duration: 70, easing: out }),
        withSpring(0, snap),
      ),
    );
    hop.value = withDelay(T_HOP + 110, withSequence(withTiming(16, { duration: 160, easing: out }), withTiming(0, { duration: 150, easing: Easing.in(Easing.quad) })));

    // 5. Slide, wordmark, tail, tagline
    slide.value = withDelay(T_SLIDE, withTiming(1, { duration: 440, easing: out }));
    tail.value = withDelay(T_SLIDE + 220, withTiming(1, { duration: 460, easing: out }));
    tag.value = withDelay(T_SLIDE + 180, withTiming(1, { duration: 340, easing: out }));

    // 6. Soft exit
    off.value = withDelay(T_OFF, withTiming(1, { duration: 480, easing: Easing.bezier(0.4, 0, 0.2, 1) }, finish));
  }, [reduce, scan, play, earL, earR, squash, hop, slide, tag, tail, off, fade]);

  // Final layout: [logo × END_SCALE] GAP [wordmark], centred as a group.
  const logoEnd = SIZE * END_SCALE;
  const logoShift = -(GAP + textW) / 2;
  const textLeft = (logoEnd + GAP - textW) / 2;

  // Content fades first, the backdrop follows, so nothing pops or stretches.
  const rootStyle = useAnimatedStyle(() => ({ opacity: Math.min(interpolate(off.value, [0.3, 1], [1, 0], 'clamp'), 1 - fade.value) }));
  const stageStyle = useAnimatedStyle(() => ({
    opacity: interpolate(off.value, [0, 0.65], [1, 0], 'clamp'),
    transform: [{ scale: interpolate(off.value, [0, 1], [1, 0.95]) }],
  }));
  const logoStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: interpolate(slide.value, [0, 1], [0, logoShift]) },
      { translateY: -hop.value + Math.max(0, -squash.value) * SIZE * 0.05 },
      { scale: interpolate(slide.value, [0, 1], [1, END_SCALE]) },
      { scaleX: 1 - squash.value * 0.08 },
      { scaleY: 1 + squash.value * 0.1 },
    ],
  }));
  const earLStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${earL.value}deg` }] }));
  const earRStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${earR.value}deg` }] }));
  const scanStyle = useAnimatedStyle(() => ({
    opacity: interpolate(scan.value, [0, 0.1, 0.85, 1], [0, 1, 1, 0]),
    transform: [{ translateY: interpolate(scan.value, [0, 1], [-SCREEN_H * 0.3, SCREEN_H]) }],
  }));
  const glowStyle = useAnimatedStyle(() => ({ opacity: interpolate(scan.value, [0, 0.5, 1], [0, 0.22, 0]) }));
  const playStyle = useAnimatedStyle(() => ({ opacity: interpolate(play.value, [0, 0.3], [0, 1], 'clamp'), transform: [{ scale: play.value }] }));
  const wordStyle = useAnimatedStyle(() => ({
    opacity: interpolate(slide.value, [0, 0.35], [0, 1], 'clamp'),
    transform: [{ translateX: interpolate(slide.value, [0, 1], [-textW - 10, 0]) }],
  }));
  const tagStyle = useAnimatedStyle(() => ({ opacity: tag.value, transform: [{ translateY: interpolate(tag.value, [0, 1], [8, 0]) }] }));

  if (done) return null;

  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, s.root, rootStyle]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Animated.View style={[s.stage, stageStyle]}>
        {/* Wordmark slides out from behind the logo (drawn first, so the logo covers it) */}
        <View style={[s.mask, { width: textW + 8, transform: [{ translateX: textLeft + (textW + 8) / 2 }] }]}>
          <Animated.View onLayout={(e) => setTextW(Math.ceil(e.nativeEvent.layout.width))} style={[s.word, wordStyle]}>
            <Wordmark size={42} tail={tail} />
          </Animated.View>
        </View>

        <Animated.View style={[s.logo, logoStyle]}>
          {/* Ears sit behind the body and twitch from their base */}
          <Animated.View style={[StyleSheet.absoluteFill, { transformOrigin: '29% 36%' }, earLStyle]}>
            <Svg width="100%" height="100%" viewBox="0 0 100 100">
              <Path d="M12 42 L20 6 L46 26 Z" fill="#fff" stroke="#fff" strokeWidth={6} strokeLinejoin="round" />
            </Svg>
          </Animated.View>
          <Animated.View style={[StyleSheet.absoluteFill, { transformOrigin: '71% 36%' }, earRStyle]}>
            <Svg width="100%" height="100%" viewBox="0 0 100 100">
              <Path d="M88 42 L80 6 L54 26 Z" fill="#fff" stroke="#fff" strokeWidth={6} strokeLinejoin="round" />
            </Svg>
          </Animated.View>
          <Svg width="100%" height="100%" viewBox="0 0 100 100" style={StyleSheet.absoluteFill}>
            <Rect x={6} y={22} width={88} height={72} rx={20} fill="#fff" />
            <Rect x={19} y={35} width={62} height={46} rx={11} fill="#000" />
          </Svg>
          {/* Screen: glow + scan line, clipped to the screen */}
          <View style={s.screen}>
            <Animated.View style={[StyleSheet.absoluteFill, s.glow, glowStyle]} />
            <Animated.View style={[s.scan, scanStyle]} />
          </View>
          <Animated.View style={[s.play, playStyle]}>
            <Svg width="100%" height="100%" viewBox="40 44 25 28">
              <Path d="M43 47 L62 58 L43 69 Z" fill="#fff" stroke="#fff" strokeWidth={5} strokeLinejoin="round" />
            </Svg>
          </Animated.View>
        </Animated.View>

        <Animated.View style={[s.tagWrap, tagStyle]}>
          <Text style={s.tag}>ANIME · MANGA · SCHEDULE</Text>
        </Animated.View>
      </Animated.View>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  root: { zIndex: 1000, elevation: 1000, backgroundColor: colors.bg },
  stage: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  logo: { width: SIZE, height: SIZE },
  screen: { position: 'absolute', left: '19%', top: '35%', width: '62%', height: '46%', borderRadius: SIZE * 0.11, overflow: 'hidden' },
  glow: { backgroundColor: '#fff' },
  scan: { position: 'absolute', left: 0, right: 0, height: SCREEN_H * 0.22, backgroundColor: 'rgba(255,255,255,0.85)' },
  play: { position: 'absolute', left: '40%', top: '44%', width: '25%', height: '28%' },
  mask: { position: 'absolute', height: 90, overflow: 'hidden', justifyContent: 'center' },
  word: { alignSelf: 'flex-start' },
  tagWrap: { position: 'absolute', top: '50%', marginTop: SIZE / 2 + 18 },
  tag: { fontSize: 11, fontWeight: '600', letterSpacing: 3, color: 'rgba(255,255,255,0.5)' },
});
