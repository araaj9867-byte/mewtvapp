import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { ActivityIndicator, Alert, Animated, Platform, Pressable, StyleSheet, Text, useWindowDimensions, View, type LayoutChangeEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { randomAnimeId } from '@/lib/anilist';
import { useAccount } from '@/lib/auth';
import { setAppMode, useAppMode } from '@/lib/mode';
import { fetchHome } from '@/lib/tmdb';
import { colors } from '@/theme';
import { Icon } from './icon';
import { goBack } from './site';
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
 * right side empty, e.g. on the account page itself.
 */
export function AppHeader({ back, collapse, title, subtitle, plain, children }: { back?: boolean; collapse?: Collapse; title?: string; subtitle?: string; plain?: boolean; children?: ReactNode }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const compact = width < 410;
  const body = (
    <>
      <View style={[s.row, compact && s.rowCompact]}>
        {back && <SquareButton compact={compact} onPress={goBack} label="Go back" icon={<Icon ios="chevron.left" md="arrow_back" size={compact ? 18 : 20} />} />}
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
        {!back && !title && <LiveButton compact={compact} />}
        {!back && !title && <ModeSwitch compact={compact} />}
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

function SquareButton({ onPress, label, icon, busy, compact }: { onPress: () => void; label: string; icon: ReactNode; busy?: boolean; compact?: boolean }) {
  return (
    <Pressable onPress={onPress} hitSlop={4} style={({ pressed }) => [s.square, compact && s.squareCompact, pressed && s.pressed]} accessibilityRole="button" accessibilityLabel={label}>
      {busy ? <ActivityIndicator size="small" color={colors.text} /> : icon}
    </Pressable>
  );
}

function LiveButton({ compact }: { compact?: boolean }) {
  return (
    <Pressable
      onPress={() => router.push('/live')}
      hitSlop={4}
      style={({ pressed }) => [s.liveBtn, compact && s.liveBtnCompact, pressed && s.pressed]}
      accessibilityRole="button"
      accessibilityLabel="Live Sports">
      <View style={s.liveDot} />
      <Text style={[s.liveTxt, compact && { fontSize: 10 }]}>LIVE</Text>
    </Pressable>
  );
}

function ModeSwitch({ compact }: { compact?: boolean }) {
  const mode = useAppMode();
  return (
    <View style={[s.modePill, compact && s.modePillCompact]} accessibilityRole="tablist">
      {(['movies', 'anime'] as const).map((m) => {
        const active = mode === m;
        return (
          <Pressable
            key={m}
            onPress={() => setAppMode(m)}
            style={[s.modeOpt, compact && s.modeOptCompact, active && s.modeOptOn]}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={m === 'movies' ? 'Switch to Movies' : 'Switch to Anime'}>
            <Text style={[s.modeTxt, compact && s.modeTxtCompact, active && s.modeTxtOn]}>{m === 'movies' ? 'Movies' : 'Anime'}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function RandomButton({ compact }: { compact?: boolean }) {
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
  return <SquareButton compact={compact} onPress={roll} busy={busy} label={mode === 'movies' ? 'Open a random movie' : 'Open a random anime'} icon={<Icon ios="shuffle" md="shuffle" size={compact ? 17 : 19} />} />;
}

function AccountButton({ compact }: { compact?: boolean }) {
  const account = useAccount();
  return (
    <Pressable onPress={() => router.push('/account')} hitSlop={4} style={({ pressed }) => [s.square, compact && s.squareCompact, pressed && s.pressed]} accessibilityRole="button" accessibilityLabel={account ? `Account: ${account.name}` : 'Sign in'}>
      {account?.avatar ? (
        <Image source={account.avatar} style={s.avatarImg} contentFit="cover" />
      ) : account ? (
        <Text style={s.initial}>{account.name.trim()[0]?.toUpperCase() ?? '?'}</Text>
      ) : (
        <Icon ios="person" md="person_outline" size={compact ? 18 : 20} />
      )}
    </Pressable>
  );
}

const s = StyleSheet.create({
  bar: { backgroundColor: colors.bg, zIndex: 30 },
  floating: { position: 'absolute', top: 0, left: 0, right: 0 },
  row: { height: HEADER_HEIGHT, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16 },
  rowCompact: { gap: 6, paddingHorizontal: 12 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 4, flexShrink: 1 },
  brandCompact: { gap: 6 },
  title: { fontSize: 22, fontWeight: '800', letterSpacing: -0.4, color: colors.text, flexShrink: 1 },
  titleBack: { fontSize: 19 },
  subtitle: { marginTop: 1, fontSize: 12, color: colors.muted, fontVariant: ['tabular-nums'] },
  logo: { width: 30, height: 30 },
  logoCompact: { width: 22, height: 22 },
  square: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    backgroundColor: 'rgba(255,255,255,0.03)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
  },
  squareCompact: {
    width: 36,
    height: 36,
    borderRadius: 10,
  },
  avatarImg: { width: '100%', height: '100%' },
  initial: { fontSize: 16, fontWeight: '800', color: colors.text },
  pressed: { opacity: 0.7, transform: [{ scale: 0.95 }] },
  liveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    height: 36,
    borderRadius: 999,
    backgroundColor: 'rgba(239,68,68,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(239,68,68,0.4)',
  },
  liveBtnCompact: { paddingHorizontal: 7, height: 32, gap: 4 },
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#ef4444' },
  liveTxt: { fontSize: 11, fontWeight: '800', color: '#fca5a5', letterSpacing: 0.4 },
  modePill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    padding: 3,
    gap: 2,
  },
  modePillCompact: {
    borderRadius: 10,
    padding: 2,
  },
  modeOpt: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 9,
  },
  modeOptCompact: {
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 8,
  },
  modeOptOn: {
    backgroundColor: '#fff',
  },
  modeTxt: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.muted,
  },
  modeTxtCompact: {
    fontSize: 11,
  },
  modeTxtOn: {
    color: '#000',
  },
});
