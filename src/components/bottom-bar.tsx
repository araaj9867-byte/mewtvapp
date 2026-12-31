import { router, usePathname, type Href } from 'expo-router';
import { useEffect, useState, type ComponentProps } from 'react';
import * as Haptics from 'expo-haptics';
import { Keyboard, Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { interpolateColor, useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppMode } from '@/lib/mode';
import { colors } from '@/theme';
import { Icon } from './icon';

type IconProps = ComponentProps<typeof Icon>;
type Tab = { href: Href; path: string; label: string; ios: IconProps['ios']; iosOn: IconProps['ios']; md: IconProps['md'] };

const MOVIE_TABS: Tab[] = [
  { href: '/', path: '/', label: 'Home', ios: 'film', iosOn: 'film.fill', md: 'movie' },
  { href: '/manga', path: '/manga', label: 'Series', ios: 'tv', iosOn: 'tv.fill', md: 'live_tv' },
  { href: '/explore', path: '/explore', label: 'Explore', ios: 'safari', iosOn: 'safari.fill', md: 'explore' },
  { href: '/schedule', path: '/schedule', label: 'Releases', ios: 'calendar', iosOn: 'calendar', md: 'calendar_month' },
  { href: '/library', path: '/library', label: 'Library', ios: 'books.vertical', iosOn: 'books.vertical.fill', md: 'video_library' },
];

const ANIME_TABS: Tab[] = [
  { href: '/', path: '/', label: 'Anime', ios: 'play.tv', iosOn: 'play.tv.fill', md: 'live_tv' },
  { href: '/manga', path: '/manga', label: 'Manga', ios: 'book', iosOn: 'book.fill', md: 'menu_book' },
  { href: '/explore', path: '/explore', label: 'Explore', ios: 'safari', iosOn: 'safari.fill', md: 'explore' },
  { href: '/schedule', path: '/schedule', label: 'Schedule', ios: 'calendar', iosOn: 'calendar', md: 'calendar_month' },
  { href: '/library', path: '/library', label: 'Library', ios: 'books.vertical', iosOn: 'books.vertical.fill', md: 'video_library' },
];

export const BOTTOM_BAR_HEIGHT = 58;

const tabAt = (path: string) => MOVIE_TABS.find((t) => t.path === path)?.path;

/**
 * The bottom tab bar, drawn once in the root layout so it stays visible on
 * every page (detail, watch, manga, account…), not just the five tab screens.
 * On a pushed page it keeps the tab you came from highlighted.
 */
export function BottomBar() {
  const mode = useAppMode();
  const TABS = mode === 'anime' ? ANIME_TABS : MOVIE_TABS;
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [active, setActive] = useState(tabAt(pathname) ?? '/');
  const [barW, setBarW] = useState(width);
  const keyboard = useKeyboardVisible();
  const reduce = useReducedMotion();

  // Adopt the tab when we land on one (adjusting state during render).
  const here = tabAt(pathname);
  if (here && here !== active) setActive(here);

  // One indicator that glides to the active tab instead of a box per tab.
  const index = Math.max(0, TABS.findIndex((t) => t.path === active));
  const tabW = barW / TABS.length;
  const x = useSharedValue(index * tabW);
  useEffect(() => {
    x.value = reduce ? index * tabW : withSpring(index * tabW, { damping: 18, stiffness: 220, mass: 0.7 });
  }, [index, tabW, reduce, x]);
  const glide = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));

  // Full-screen video in landscape and an open keyboard get the whole screen.
  const hidden = (pathname.startsWith('/watch') && width > height) || (keyboard && Platform.OS === 'android');
  if (hidden) return null;

  return (
    <View style={[s.bar, { paddingBottom: Math.max(insets.bottom, 6) }]} onLayout={(e) => setBarW(e.nativeEvent.layout.width)}>
      <Animated.View pointerEvents="none" style={[s.track, { width: tabW }, glide]}>
        <View style={s.glow} />
        <View style={s.pill} />
      </Animated.View>
      {TABS.map((t) => (
        <TabButton
          key={t.path}
          tab={t}
          on={t.path === active}
          reduce={reduce}
          onPress={() => {
            if (Platform.OS !== 'web') Haptics.selectionAsync().catch(() => {});
            setActive(t.path);
            router.navigate(t.href);
          }}
        />
      ))}
    </View>
  );
}

/** Shrinks under your finger, and the icon pops when its tab becomes active. */
function TabButton({ tab, on, reduce, onPress }: { tab: Tab; on: boolean; reduce: boolean; onPress: () => void }) {
  const press = useSharedValue(0);
  const pop = useSharedValue(1);
  const lit = useSharedValue(on ? 1 : 0);
  useEffect(() => {
    lit.value = reduce ? (on ? 1 : 0) : withTiming(on ? 1 : 0, { duration: 220 });
    if (on && !reduce) pop.value = withSequence(withTiming(1.22, { duration: 110 }), withSpring(1, { damping: 9, stiffness: 260 }));
  }, [on, reduce, lit, pop]);

  const body = useAnimatedStyle(() => ({ transform: [{ scale: 1 - press.value * 0.1 }] }));
  const icon = useAnimatedStyle(() => ({ transform: [{ scale: pop.value }, { translateY: -lit.value * 1 }] }));
  const label = useAnimatedStyle(() => ({ color: interpolateColor(lit.value, [0, 1], [colors.muted, colors.text]) }));
  const spring = (v: number) => (reduce ? v : withSpring(v, { damping: 15, stiffness: 420 }));

  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => (press.value = spring(1))}
      onPressOut={() => (press.value = spring(0))}
      style={s.tab}
      accessibilityRole="tab"
      accessibilityState={{ selected: on }}
      accessibilityLabel={tab.label}>
      <Animated.View style={[s.tabInner, body]}>
        <Animated.View style={[s.iconBox, icon]}>
          <Icon ios={on ? tab.iosOn : tab.ios} md={tab.md} size={22} color={on ? colors.text : colors.muted} />
        </Animated.View>
        <Animated.Text style={[s.label, on && s.labelOn, label]}>{tab.label}</Animated.Text>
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

const s = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    paddingTop: 6,
    backgroundColor: 'rgba(0,0,0,0.98)',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  tab: { flex: 1, minHeight: BOTTOM_BAR_HEIGHT - 12 },
  tabInner: { flex: 1, alignItems: 'center', gap: 2 },
  iconBox: { width: 56, height: 30, alignItems: 'center', justifyContent: 'center' },
  // Gliding indicator: a soft glass capsule behind the icon, a lit line on the bar's edge.
  track: { position: 'absolute', top: 0, left: 0, alignItems: 'center' },
  glow: {
    width: 22,
    height: 2,
    borderBottomLeftRadius: 2,
    borderBottomRightRadius: 2,
    backgroundColor: colors.text,
    shadowColor: '#fff',
    shadowOpacity: 0.9,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 0 },
  },
  pill: {
    marginTop: 4,
    width: 56,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.16)',
  },
  label: { fontSize: 11, fontWeight: '500', color: colors.muted },
  labelOn: { fontWeight: '700' },
});
