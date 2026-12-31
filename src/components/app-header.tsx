import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { ActivityIndicator, Alert, Animated, Platform, Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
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
 * (search box, day picker…) and hide together with it.
 */
export function AppHeader({ back, collapse, title, children }: { back?: boolean; collapse?: Collapse; title?: string; children?: ReactNode }) {
  const insets = useSafeAreaInsets();
  const body = (
    <>
      <View style={s.row}>
        {back && <SquareButton onPress={goBack} label="Go back" icon={<Icon ios="chevron.left" md="arrow_back" size={20} />} />}
        {title ? (
          <Text style={s.title} accessibilityRole="header" numberOfLines={1}>
            {title}
          </Text>
        ) : (
          <Pressable onPress={() => router.navigate('/')} hitSlop={6} style={s.brand} accessibilityRole="button" accessibilityLabel="MewTV home">
            <Image source={require('@/assets/images/splash-icon.png')} style={s.logo} contentFit="contain" />
            <Wordmark size={21} />
          </Pressable>
        )}
        <View style={{ flex: 1 }} />
        {!back && !title && <ModeSwitch />}
        {title ? <SquareButton onPress={() => router.push('/account')} label="Settings" icon={<Icon ios="gearshape.fill" md="settings" size={19} />} /> : <RandomButton />}
        <AccountButton />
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

function SquareButton({ onPress, label, icon, busy }: { onPress: () => void; label: string; icon: ReactNode; busy?: boolean }) {
  return (
    <Pressable onPress={onPress} hitSlop={4} style={({ pressed }) => [s.square, pressed && s.pressed]} accessibilityRole="button" accessibilityLabel={label}>
      {busy ? <ActivityIndicator size="small" color={colors.text} /> : icon}
    </Pressable>
  );
}

function ModeSwitch() {
  const mode = useAppMode();
  return (
    <View style={s.modePill} accessibilityRole="tablist">
      {(['movies', 'anime'] as const).map((m) => {
        const active = mode === m;
        return (
          <Pressable
            key={m}
            onPress={() => setAppMode(m)}
            style={[s.modeOpt, active && s.modeOptOn]}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={m === 'movies' ? 'Switch to Movies' : 'Switch to Anime'}>
            <Text style={[s.modeTxt, active && s.modeTxtOn]}>{m === 'movies' ? 'Movies' : 'Anime'}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function RandomButton() {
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
      if (Platform.OS === 'web') globalThis.alert?.('Abhi random title nahi mila. Internet check karo.');
      else Alert.alert('Surprise me', 'Abhi nahi mila. Internet check karke dobara try karo.');
    } finally {
      setBusy(false);
    }
  };
  return <SquareButton onPress={roll} busy={busy} label={mode === 'movies' ? 'Open a random movie' : 'Open a random anime'} icon={<Icon ios="shuffle" md="shuffle" size={19} />} />;
}

function AccountButton() {
  const account = useAccount();
  return (
    <Pressable onPress={() => router.push('/account')} hitSlop={4} style={({ pressed }) => [s.square, pressed && s.pressed]} accessibilityRole="button" accessibilityLabel={account ? `Account: ${account.name}` : 'Sign in'}>
      {account?.avatar ? (
        <Image source={account.avatar} style={s.avatarImg} contentFit="cover" />
      ) : account ? (
        <Text style={s.initial}>{account.name.trim()[0]?.toUpperCase() ?? '?'}</Text>
      ) : (
        <Icon ios="person" md="person_outline" size={20} />
      )}
    </Pressable>
  );
}

const s = StyleSheet.create({
  bar: { backgroundColor: colors.bg, zIndex: 30 },
  floating: { position: 'absolute', top: 0, left: 0, right: 0 },
  row: { height: HEADER_HEIGHT, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 4 },
  title: { fontSize: 22, fontWeight: '800', letterSpacing: -0.4, color: colors.text, paddingVertical: 4 },
  logo: { width: 30, height: 30 },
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
  avatarImg: { width: '100%', height: '100%' },
  initial: { fontSize: 16, fontWeight: '800', color: colors.text },
  pressed: { opacity: 0.7, transform: [{ scale: 0.95 }] },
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
  modeOpt: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 9,
  },
  modeOptOn: {
    backgroundColor: '#fff',
  },
  modeTxt: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.muted,
  },
  modeTxtOn: {
    color: '#000',
  },
});
