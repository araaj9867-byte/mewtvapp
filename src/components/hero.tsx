import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useIsFocused } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Animated, Platform, StyleSheet, Text, useWindowDimensions, View, type FlatList, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { colors, radius, type } from '@/theme';
import type { HeroSlide } from '@/lib/types';
import { PillButton } from './buttons';
import { Icon } from './icon';

const AUTOPLAY_MS = 6500;
const DOT = 14; // one dot and the space after it

export function openWatch(slug: string, ep = 1, season = 1, fallbackId?: string) {
  router.push({ pathname: '/watch/[id]', params: { id: slug, ep: String(ep), season: String(season), ...(fallbackId ? { fid: fallbackId } : {}) } });
}

/** Full-bleed paging hero with logo / title, meta, two actions and dots. `compact`: lower, so the next section shows. */
export function Hero({ slides, compact }: { slides: HeroSlide[]; compact?: boolean }) {
  const { width, height } = useWindowDimensions();
  const h = compact ? Math.round(Math.min(Math.max(height * 0.52, 400), 500)) : Math.round(Math.min(Math.max(height * 0.66, 460), 640));
  const list = useRef<FlatList<HeroSlide>>(null);
  const [index, setIndex] = useState(0);
  const dragging = useRef(false);
  const focused = useIsFocused();
  const [x] = useState(() => new Animated.Value(0));
  const [onScroll] = useState(() => Animated.event([{ nativeEvent: { contentOffset: { x } } }], { useNativeDriver: Platform.OS !== 'web' }));

  useEffect(() => {
    if (slides.length < 2 || !focused) return;
    const t = setInterval(() => {
      if (dragging.current) return;
      const next = (index + 1) % slides.length;
      list.current?.scrollToOffset({ offset: next * width, animated: true });
      setIndex(next);
    }, AUTOPLAY_MS);
    return () => clearInterval(t);
  }, [index, slides.length, width, focused]);

  // Have the next slide's art and logo ready, so it never slides in empty.
  const next = slides.length > 1 ? slides[(index + 1) % slides.length] : undefined;
  const nextArt = next?.backdropUrl ?? next?.posterUrl;
  const nextLogo = next?.logoUrl;
  useEffect(() => {
    const urls = [nextArt, nextLogo].filter((u): u is string => !!u);
    if (urls.length) void Image.prefetch(urls).catch(() => {});
  }, [nextArt, nextLogo]);

  const onEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    dragging.current = false;
    setIndex(Math.round(e.nativeEvent.contentOffset.x / width));
  };

  if (!slides.length) return null;
  return (
    <View style={{ height: h }}>
      <Animated.FlatList
        ref={list}
        onScroll={onScroll}
        scrollEventThrottle={16}
        data={slides}
        keyExtractor={(s) => s.id}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onScrollBeginDrag={() => (dragging.current = true)}
        onMomentumScrollEnd={onEnd}
        initialNumToRender={1}
        maxToRenderPerBatch={2}
        windowSize={3}
        getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
        renderItem={({ item }) => <Slide slide={item} width={width} height={h} />}
      />
      <View style={s.dots} pointerEvents="none">
        <View style={s.dotRow}>
          {slides.map((sl) => (
            <View key={sl.id} style={s.dot} />
          ))}
          <Animated.View style={[s.dotActive, { transform: [{ translateX: Animated.divide(x, width).interpolate({ inputRange: [0, 1], outputRange: [0, DOT] }) }] }]} />
        </View>
      </View>
    </View>
  );
}

function Slide({ slide, width, height }: { slide: HeroSlide; width: number; height: number }) {
  const [logoFailed, setLogoFailed] = useState(false);
  const slug = slide.slug || slide.id;
  const meta = [slide.releaseYear, slide.contentType === 'movie' ? 'Movie' : 'TV Series', slide.duration, slide.ageRating].filter(Boolean);
  return (
    <View style={{ width, height, backgroundColor: colors.surface }}>
      <Image source={slide.backdropUrl ?? slide.posterUrl ?? undefined} style={StyleSheet.absoluteFill} contentFit="cover" priority="high" transition={200} />
      <LinearGradient colors={['rgba(0,0,0,0.55)', 'transparent']} locations={[0, 0.3]} style={StyleSheet.absoluteFill} />
      <LinearGradient colors={['transparent', 'rgba(0,0,0,0.7)', '#000']} locations={[0.35, 0.72, 1]} style={StyleSheet.absoluteFill} />
      <View style={s.content}>
        {slide.logoUrl && !logoFailed ? (
          <Image source={slide.logoUrl} style={s.logo} contentFit="contain" contentPosition="left" onError={() => setLogoFailed(true)} />
        ) : (
          <Text style={s.title} numberOfLines={2}>
            {slide.title}
          </Text>
        )}
        <View style={s.metaRow}>
          {!!slide.rating && slide.rating > 0 && (
            <View style={s.rating}>
              <Text style={s.ratingText}>★ {slide.rating.toFixed(1)}</Text>
            </View>
          )}
          <Text style={s.meta}>{meta.join('  ·  ')}</Text>
        </View>
        {!!slide.genres?.length && <Text style={s.genres}>{slide.genres.slice(0, 3).join('  ·  ')}</Text>}
        {!!slide.overview && (
          <Text style={s.overview} numberOfLines={3}>
            {slide.overview}
          </Text>
        )}
        <View style={s.actions}>
          <PillButton label="Watch now" icon={<Icon ios="play.fill" md="play_arrow" size={18} color="#000" />} onPress={() => openWatch(slug, 1, 1, slide.id)} style={{ flex: 1 }} />
          <PillButton
            label="Details"
            variant="glass"
            icon={<Icon ios="info.circle" md="info" size={18} />}
            onPress={() => router.push({ pathname: '/detail/[slug]', params: { slug, id: slide.id } })}
            style={{ flex: 1 }}
          />
        </View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  content: { position: 'absolute', left: 16, right: 16, bottom: 34, gap: 10 },
  logo: { height: 84, width: '78%' },
  title: { ...type.hero, fontSize: 32, lineHeight: 36, fontWeight: '600', textTransform: 'uppercase' },
  metaRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: 8, rowGap: 4 },
  rating: { backgroundColor: colors.text, borderRadius: radius.sm, paddingHorizontal: 6, paddingVertical: 2 },
  ratingText: { color: '#000', fontSize: 12, fontWeight: '600' },
  meta: { fontSize: 13, fontWeight: '600', color: colors.textDim },
  genres: { fontSize: 12.5, fontWeight: '600', color: colors.muted },
  overview: { ...type.body, fontSize: 13.5, lineHeight: 20 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 4 },
  dots: { position: 'absolute', bottom: 14, left: 0, right: 0, alignItems: 'center' },
  dotRow: { flexDirection: 'row', gap: DOT - 6 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.3)' },
  dotActive: { position: 'absolute', left: -4, width: 14, height: 6, borderRadius: 3, backgroundColor: colors.text },
});
