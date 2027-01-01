import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { colors, layout, radius, type } from '@/theme';
import { detailKey } from '@/lib/api';
import { useAppMode } from '@/lib/mode';
import { fetchLogoUrl } from '@/lib/tmdb';
import type { MediaItem } from '@/lib/types';
import { MetaLine } from './bits';
import { openDetail } from './cards';
import { openWatch } from './hero';
import { Icon } from './icon';

/** Swipe through big panels, one at a time. */
export function FeaturedRow({ items }: { items: MediaItem[] }) {
  const { width } = useWindowDimensions();
  const cardW = Math.min(Math.round(width * 0.86), 520);
  return (
    <FlatList
      data={items}
      keyExtractor={(it) => it.id}
      horizontal
      showsHorizontalScrollIndicator={false}
      snapToInterval={cardW + layout.gap}
      decelerationRate="fast"
      initialNumToRender={2}
      windowSize={3}
      contentContainerStyle={{ paddingHorizontal: layout.gutter, gap: layout.gap }}
      renderItem={({ item }) => <FeaturedPanel item={item} width={cardW} />}
    />
  );
}

/** Big picture with logo, story and a Watch button. */
export function FeaturedPanel({ item, width }: { item: MediaItem; width: number }) {
  const mode = useAppMode();
  const [logoFailed, setLogoFailed] = useState(false);
  const art = item.bannerUrl || item.backdropUrl || item.posterUrl;
  const logoQ = useQuery({
    queryKey: ['tmdb-logo', item.contentType, item.id],
    queryFn: () => fetchLogoUrl(item.contentType, item.id),
    enabled: mode === 'movies' && !item.logoUrl,
    staleTime: 30 * 60_000,
  });
  const logo = !logoFailed ? (item.logoUrl || logoQ.data || null) : null;
  return (
    <View style={[s.panel, { width }]}>
      {/* Whole panel opens the detail page; the Watch button sits on top as a sibling (no nested buttons). */}
      <Pressable onPress={() => openDetail(item)} style={({ pressed }) => [StyleSheet.absoluteFill, pressed && { opacity: 0.9 }]} accessibilityRole="button" accessibilityLabel={item.title}>
        <Image source={art ?? undefined} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} />
        <LinearGradient colors={['rgba(0,0,0,0.35)', 'transparent', 'rgba(0,0,0,0.85)', '#000']} locations={[0, 0.25, 0.62, 1]} style={StyleSheet.absoluteFill} />
      </Pressable>
      <View style={s.body} pointerEvents="box-none">
        <View style={s.headRow} pointerEvents="none">
          {!!item.posterUrl && <Image source={item.posterUrl} style={s.poster} contentFit="cover" />}
          <View style={{ flex: 1, gap: 6 }}>
            {logo ? (
              <Image source={logo} style={s.logo} contentFit="contain" contentPosition="left" onError={() => setLogoFailed(true)} />
            ) : (
              <Text style={s.title} numberOfLines={2}>
                {item.title}
              </Text>
            )}
            <MetaLine item={item} />
          </View>
        </View>
        {!!item.overview && (
          <Text style={s.overview} numberOfLines={3} pointerEvents="none">
            {item.overview}
          </Text>
        )}
        <Pressable onPress={() => openWatch(detailKey(item), 1, 1, item.id)} style={({ pressed }) => [s.watch, pressed && { opacity: 0.85 }]} accessibilityRole="button" accessibilityLabel={`Watch ${item.title}`}>
          <Icon ios="play.fill" md="play_arrow" size={16} color="#000" />
          <Text style={s.watchText}>Watch now</Text>
        </Pressable>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  panel: { height: 400, borderRadius: radius.xl, overflow: 'hidden', backgroundColor: colors.card, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  body: { position: 'absolute', left: 16, right: 16, bottom: 16, gap: 12 },
  headRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  poster: { width: 70, height: 105, borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.borderStrong },
  logo: { height: 52, width: '90%' },
  title: { ...type.h2, fontSize: 21, fontWeight: '900', lineHeight: 24 },
  overview: { ...type.body, fontSize: 13, lineHeight: 19 },
  watch: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.text, borderRadius: radius.pill, paddingHorizontal: 16, height: 38 },
  watchText: { color: '#000', fontWeight: '800', fontSize: 13.5 },
});
