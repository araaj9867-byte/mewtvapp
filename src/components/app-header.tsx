import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Alert, Animated, Easing, Platform, Pressable, StyleSheet, Text, useWindowDimensions, View, type LayoutChangeEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { randomAnimeId } from '@/lib/anilist';
import { useAccount } from '@/lib/auth';
import { setAppMode, useAppMode, type AppMode } from '@/lib/mode';
import { fetchHome } from '@/lib/tmdb';
import { colors } from '@/theme';
import { Icon } from './icon';
import { goBack } from './site';
import { Tap } from './tap';
import { Wordmark } from './wordmark';

export const HEADER_HEIGHT = 58;

/**
 * Hide-on-scroll for the app header: scrolling down slides it away, scrolling
 * up brings it back. Pass the result to <AppHeader collapse={…}> and spread
 * `scrollProps` on an Animated.ScrollView / Animated.FlatList.
 */
export function useCollapsibleHeader(extra = 0) {
  const insets = useSafeAreaInsets();
  const [scrollY] = useState(() => new Animated.Value(0));
  const [measured, setMeasured] = useState(0);
  const height = measured || insets.top + HEADER_HEIGHT + extra;
  const travel = Math.max(1, height - insets.top);

  const { translateY, opacity } = useMemo(() => {
    const positive = scrollY.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolateLeft: 'clamp' });
    const clamped = Animated.diffClamp(positive, 0, travel);
    return {
      translateY: clamped.interpolate({ inputRange: [0, travel], outputRange: [0, -travel], extrapolate: 'clamp' }),
      opacity: clamped.interpolate({ inputRange: [0, travel * 0.7], outputRange: [1, 0], extrapolate: 'clamp' }),
    };
  }, [scrollY, travel]);

  const reset = useCallback(() => scrollY.setValue(0), [scrollY]);
  const onLayout = useCallback((e: LayoutChangeEvent) => setMeasured(Math.round(e.nativeEvent.layout.height)), []);
  const onScroll = useMemo(() => Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: Platform.OS !== 'web' }), [scrollY]);

  return {
    height,
    translateY,
    opacity,
    onLayout,
    /** Show the header again (e.g. after the list under it is replaced). */
    reset,
    scrollProps: { onScroll, scrollEventThrottle: 16 },
  };
}

type Collapse = ReturnType<typeof useCollapsibleHeader>;

/**
 * App-wide solid header: MewTV logo + name on the left, random anime and
 * account buttons on the right. `children` render under the logo row
 * (search box, day picker…) and hide together with it. `plain` leaves the
 * right side empty, e.g. on the account page itself; `actions` go next to
 * the account button.
 */
export function AppHeader({ back, collapse, title, subtitle, plain, actions, children }: { back?: boolean; collapse?: Collapse; title?: string; subtitle?: string; plain?: boolean; actions?: ReactNode; children?: ReactNode }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const compact = width < 410;
  const body = (
    <>
      <View style={[s.row, compact && s.rowCompact]}>
        {back && <RoundButton compact={compact} onPress={goBack} label="Go back" icon={<Icon ios="chevron.left" md="arrow_back" size={compact ? 18 : 20} />} />}
        {title ? (
          <View style={{ flexShrink: 1 }}>
            <Text style={[s.title, back && s.titleBack]} accessibilityRole="header" numberOfLines={1}>
              {title}
            </Text>
            {!!subtitle && (
              <Text style={s.subtitle} numberOfLines={1}>
                {subtitle}
              </Text>
            )}
          </View>
        ) : (
          <Pressable onPress={() => router.navigate('/')} hitSlop={6} style={[s.brand, compact && s.brandCompact]} accessibilityRole="button" accessibilityLabel="MewTV home">
            <Image source={require('@/assets/images/splash-icon.png')} style={[s.logo, compact && s.logoCompact]} contentFit="contain" />
            <Wordmark size={compact ? 16 : 21} />
          </Pressable>
        )}
        <View style={{ flex: 1, minWidth: 4 }} />
        {!back && !title && <ModeSwitch compact={compact} />}
        {actions}
        {!title && !plain && <RandomButton compact={compact} />}
        {!plain && <AccountButton compact={compact} />}
      </View>
      {children}
    </>
  );

  if (!collapse) return <View style={[s.bar, { paddingTop: insets.top }]}>{body}</View>;
  return (
    <Animated.View onLayout={collapse.onLayout} style={[s.bar, s.floating, { paddingTop: insets.top, transform: [{ translateY: collapse.translateY }] }]}>
      <Animated.View style={{ opacity: collapse.opacity }}>{body}</Animated.View>
    </Animated.View>
  );
}

export function RoundButton({ onPress, label, icon, busy, compact }: { onPress: () => void; label: string; icon: ReactNode; busy?: boolean; compact?: boolean }) {
  return (
    <Tap onPress={onPress} hitSlop={4} scale={0.9} style={[s.round, compact && s.roundCompact]} accessibilityRole="button" accessibilityLabel={label}>
      {busy ? <ActivityIndicator size="small" color={colors.text} /> : icon}
    </Tap>
  );
}

function ModeSwitch({ compact }: { compact?: boolean }) {
  const mode = useAppMode();
  const optW = compact ? 56 : 64;
  // The thumb moves first; the page behind it is rebuilt once it has arrived.
  const [shown, setShown] = useState(mode);
  const [x] = useState(() => new Animated.Value(mode === 'anime' ? 1 : 0));
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const slide = useCallback((m: AppMode) => {
    Animated.timing(x, { toValue: m === 'anime' ? 1 : 0, duration: 170, easing: Easing.out(Easing.cubic), useNativeDriver: Platform.OS !== 'web' }).start();
  }, [x]);
  // Changed somewhere else, e.g. by opening a saved anime from the library.
  const [seen, setSeen] = useState(mode);
  if (seen !== mode) {
    setSeen(mode);
    setShown(mode);
  }
  useEffect(() => slide(mode), [mode, slide]);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const pick = (m: AppMode) => {
    if (timer.current) clearTimeout(timer.current);
    setShown(m);
    slide(m);
    timer.current = setTimeout(() => setAppMode(m), 150);
  };
  return (
    <View style={s.modePill} accessibilityRole="tablist">
      <Animated.View pointerEvents="none" style={[s.modeThumb, { width: optW, transform: [{ translateX: x.interpolate({ inputRange: [0, 1], outputRange: [0, optW] }) }] }]} />
      {(['movies', 'anime'] as const).map((m) => {
        const active = shown === m;
        return (
          <Pressable
            key={m}
            onPress={() => pick(m)}
            hitSlop={{ top: 8, bottom: 8 }}
            style={[s.modeOpt, { width: optW }]}
            accessibilityRole="tab"
            aria-selected={active}
            accessibilityLabel={m === 'movies' ? 'Switch to Movies' : 'Switch to Anime'}>
            <Text style={[s.modeTxt, active && s.modeTxtOn]} numberOfLines={1} maxFontSizeMultiplier={1.1}>{m === 'movies' ? 'Movies' : 'Anime'}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function RandomButton({ compact }: { compact?: boolean }) {
  const mode = useAppMode();
  const [busy, setBusy] = useState(false);
  const roll = async () => {
    if (busy) return;
    setBusy(true);
    try {
      if (mode === 'movies') {
        const data = await fetchHome();
        const pool = data.trending.length ? data.trending : data.rows[0]?.items || [];
        const pick = pool[Math.floor(Math.random() * pool.length)];
        if (pick) {
          const slug = pick.slug || `${pick.contentType}-${pick.id}`;
          router.push({ pathname: '/detail/[slug]', params: { slug, id: pick.id } });
          return;
        }
      }
      const id = String(await randomAnimeId());
      router.push({ pathname: '/detail/[slug]', params: { slug: id, id } });
    } catch {
      if (Platform.OS === 'web') globalThis.alert?.('Could not find a random title right now. Please check your internet.');
      else Alert.alert('Surprise me', 'Could not load a random title. Please check your internet and try again.');
    } finally {
      setBusy(false);
    }
  };
  return <RoundButton compact={compact} onPress={roll} busy={busy} label={mode === 'movies' ? 'Open a random movie' : 'Open a random anime'} icon={<Icon ios="shuffle" md="shuffle" size={compact ? 17 : 19} />} />;
}

/** Your photo (or first letter) in a circle; a dot asks you to sign in again. */
function AccountButton({ compact }: { compact?: boolean }) {
  const account = useAccount();
  const size = compact ? 36 : 40;
  return (
    <Tap
      onPress={() => router.push('/account')}
      hitSlop={6}
      scale={0.9}
      accessibilityRole="button"
      accessibilityLabel={account ? `Profile: ${account.name}${account.expired ? '. Sign in again' : ''}` : 'Profile and sign in'}>
      <Avatar size={size} />
      {account?.expired && <View style={s.alert} />}
    </Tap>
  );
}

/** The signed-in person's picture, or a plain figure for a guest. */
export function Avatar({ size }: { size: number }) {
  const account = useAccount();
  const [failed, setFailed] = useState<string | null>(null);
  const photo = account?.avatar && account.avatar !== failed ? account.avatar : null;
  return (
    <View style={[s.avatar, { width: size, height: size, borderRadius: size / 2 }]}>
      {photo ? (
        <Image source={photo} style={StyleSheet.absoluteFill} contentFit="cover" onError={() => setFailed(photo)} />
      ) : account ? (
        <Text style={{ fontSize: size * 0.42, fontWeight: '500', color: colors.text }}>{account.name.trim()[0]?.toUpperCase() ?? '?'}</Text>
      ) : (
        <Icon ios="person.fill" md="person" size={size * 0.55} color={colors.textDim} />
      )}
    </View>
  );
}

const s = StyleSheet.create({
  bar: { backgroundColor: colors.bg, zIndex: 30 },
  floating: { position: 'absolute', top: 0, left: 0, right: 0 },
  row: { height: HEADER_HEIGHT, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16 },
  rowCompact: { gap: 6, paddingHorizontal: 12 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 4, flexShrink: 1 },
  brandCompact: { gap: 6 },
  title: { fontSize: 23, fontWeight: '400', letterSpacing: -0.3, color: colors.text, flexShrink: 1 },
  titleBack: { fontSize: 19 },
  subtitle: { marginTop: 1, fontSize: 12, color: colors.muted, fontVariant: ['tabular-nums'] },
  logo: { width: 30, height: 30 },
  logoCompact: { width: 22, height: 22 },
  round: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.card, borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)' },
  roundCompact: { width: 36, height: 36, borderRadius: 18 },
  avatar: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden', backgroundColor: colors.cardHigh, borderWidth: 1, borderColor: 'rgba(255,255,255,0.22)' },
  alert: { position: 'absolute', top: -1, right: -1, width: 12, height: 12, borderRadius: 6, backgroundColor: '#f87171', borderWidth: 2, borderColor: colors.bg },
  modePill: { flexDirection: 'row', alignItems: 'center', height: 36, padding: 3, borderRadius: 18, backgroundColor: colors.card, borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)' },
  modeThumb: { position: 'absolute', left: 3, top: 3, bottom: 3, borderRadius: 15, backgroundColor: colors.text },
  modeOpt: { height: '100%', alignItems: 'center', justifyContent: 'center' },
  modeTxt: { fontSize: 12, fontWeight: '500', color: colors.muted },
  modeTxtOn: { color: '#000' },
});
