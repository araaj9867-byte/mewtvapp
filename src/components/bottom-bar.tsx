import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { router, usePathname, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { Keyboard, Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { interpolateColor, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DOCK_HEIGHT, dockBottom } from '@/lib/insets';
import { useAppMode } from '@/lib/mode';
import { colors } from '@/theme';
import { TabIcon, type TabIconName } from './tab-icons';

type Tab = { path: string; label: string; icon: TabIconName };

const MOVIE_TABS: Tab[] = [
  { path: '/', label: 'Home', icon: 'home' },
  { path: '/manga', label: 'Series', icon: 'tv' },
  { path: '/explore', label: 'Browse', icon: 'search' },
  { path: '/schedule', label: 'Releases', icon: 'calendar' },
  { path: '/library', label: 'Library', icon: 'library' },
];

const ANIME_TABS: Tab[] = [
  { path: '/', label: 'Anime', icon: 'play' },
  { path: '/manga', label: 'Manga', icon: 'book' },
  { path: '/explore', label: 'Browse', icon: 'search' },
  { path: '/schedule', label: 'Schedule', icon: 'calendar' },
  { path: '/library', label: 'Library', icon: 'library' },
];

const COUNT = MOVIE_TABS.length;
const SIDE = 14; // space left and right of the bar
const PAD = 5; // between the bar's edge and the white capsule

/** Searching belongs to the Browse tab. */
const tabIndex = (path: string) => MOVIE_TABS.findIndex((t) => t.path === (path === '/search' ? '/explore' : path));
const GLIDE = { damping: 22, stiffness: 260, mass: 0.8 };

/**
 * The floating tab bar, drawn once in the root layout so it stays visible on
 * every page (detail, watch, manga, account…), not just the five tab screens.
 * On a pushed page it keeps the tab you came from highlighted.
 *
 * Everything that moves follows one value, `pos` (0 = first tab), on the UI
 * thread: the capsule starts under your finger and doesn't wait for the page.
 */
export function BottomBar() {
  const mode = useAppMode();
  const tabs = mode === 'anime' ? ANIME_TABS : MOVIE_TABS;
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const keyboard = useKeyboardVisible();
  const reduce = useReducedMotion();

  // Adopt the tab when we land on one (adjusting state during render).
  const here = tabIndex(pathname);
  const [active, setActive] = useState(Math.max(0, here));
  if (here >= 0 && here !== active) setActive(here);

  const pos = useSharedValue(active);
  useEffect(() => {
    pos.set(reduce ? active : withSpring(active, GLIDE));
  }, [active, reduce, pos]);

  const barW = Math.min(width - SIDE * 2, 460);
  const tabW = (barW - PAD * 2 - 2) / COUNT; // 2: the border
  const glide = useAnimatedStyle(() => ({ transform: [{ translateX: pos.value * tabW }] }));

  // Full-screen video in landscape and an open keyboard get the whole screen.
  if ((pathname.startsWith('/watch') && width > height) || (keyboard && Platform.OS === 'android')) return null;

  const open = (i: number) => {
    if (Platform.OS !== 'web') Haptics.selectionAsync().catch(() => {});
    pos.set(reduce ? i : withSpring(i, GLIDE));
    // Browse once more, when it is already open: straight to searching.
    const to = pathname === '/explore' && tabs[i].path === '/explore' ? '/search' : tabs[i].path;
    // One frame later: building the page must not hold up the capsule's start.
    requestAnimationFrame(() => router.navigate(to as Href));
  };

  const bottom = dockBottom(insets.bottom);
  return (
    <View pointerEvents="box-none" style={[s.wrap, { height: bottom + DOCK_HEIGHT + 34, paddingBottom: bottom }]}>
      {/* The page fades out behind the bar instead of being cut off. */}
      <LinearGradient pointerEvents="none" colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.82)', '#000']} locations={[0, 0.55, 1]} style={StyleSheet.absoluteFill} />
      <View style={[s.bar, { width: barW }]} accessibilityRole="tablist">
        <Animated.View pointerEvents="none" style={[s.capsule, { width: tabW }, glide]} />
        {tabs.map((t, i) => (
          <TabButton key={t.path} tab={t} index={i} pos={pos} on={i === active} onPress={() => open(i)} />
        ))}
      </View>
    </View>
  );
}

/** Turns from grey outline to solid black as the white capsule slides underneath. */
function TabButton({ tab, index, pos, on, onPress }: { tab: Tab; index: number; pos: SharedValue<number>; on: boolean; onPress: () => void }) {
  const press = useSharedValue(0);
  const body = useAnimatedStyle(() => ({ transform: [{ scale: 1 - press.value * 0.08 }] }));
  const line = useAnimatedStyle(() => ({ opacity: Math.min(1, Math.abs(pos.value - index)) }));
  const solid = useAnimatedStyle(() => ({ opacity: 1 - Math.min(1, Math.abs(pos.value - index)) }));
  const label = useAnimatedStyle(() => ({ color: interpolateColor(Math.min(1, Math.abs(pos.value - index)), [0, 1], ['#000000', OFF]) }));
  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => (press.value = withTiming(1, { duration: 90 }))}
      onPressOut={() => (press.value = withSpring(0, { damping: 14, stiffness: 380 }))}
      style={s.tab}
      accessibilityRole="tab"
      aria-selected={on}
      accessibilityLabel={tab.label}>
      <Animated.View style={[s.tabInner, body]}>
        <View style={s.icon}>
          <Animated.View style={[s.layer, line]}>
            <TabIcon name={tab.icon} color={OFF} />
          </Animated.View>
          <Animated.View style={[s.layer, solid]}>
            <TabIcon name={tab.icon} solid color="#000" />
          </Animated.View>
        </View>
        <Animated.Text style={[s.label, label]} numberOfLines={1} maxFontSizeMultiplier={1.1}>
          {tab.label}
        </Animated.Text>
      </Animated.View>
    </Pressable>
  );
}

function useKeyboardVisible() {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setVisible(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setVisible(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return visible;
}

const OFF = '#a1a1aa';

const s = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'flex-end' },
  bar: {
    height: DOCK_HEIGHT,
    flexDirection: 'row',
    padding: PAD,
    borderRadius: DOCK_HEIGHT / 2,
    backgroundColor: '#19191c',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    boxShadow: '0px 10px 28px rgba(0,0,0,0.6)',
  },
  capsule: { position: 'absolute', top: PAD, bottom: PAD, left: PAD, borderRadius: DOCK_HEIGHT / 2, backgroundColor: colors.text },
  tab: { flex: 1 },
  tabInner: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2 },
  icon: { width: 24, height: 24 },
  layer: { position: 'absolute', top: 0, left: 0, width: 24, height: 24, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 10.5, lineHeight: 13, fontWeight: '500', color: OFF },
});
