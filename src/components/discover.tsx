import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRef, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { colors, radius, type } from '@/theme';
import { detailKey } from '@/lib/api';
import type { MediaItem } from '@/lib/types';
import { Chip, MetaLine, SectionHeading } from './bits';
import { ToggleChip } from './buttons';
import { openDetail } from './cards';
import { openWatch } from './hero';
import { Icon } from './icon';

type Tab = { key: string; label: string; items: MediaItem[] };

/** Website "Discover": tab chips + a swipeable carousel of featured panels. */
export function Discover({ tabs }: { tabs: Tab[] }) {
  const { width } = useWindowDimensions();
  const [active, setActive] = useState(tabs[0]?.key ?? '');
  const list = useRef<FlatList<MediaItem>>(null);
  const tab = tabs.find((t) => t.key === active) ?? tabs[0];
  const cardW = Math.min(Math.round(width * 0.86), 520);
  if (!tab) return null;

  const pick = (key: string) => {
    setActive(key);
    list.current?.scrollToOffset({ offset: 0, animated: false });
  };

  return (
    <View style={{ marginTop: 32 }}>
      <SectionHeading title="Discover" subtitle="Explore the library" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.tabs}>
        {tabs.map((t) => (
          <ToggleChip key={t.key} label={t.label} active={t.key === tab.key} onPress={() => pick(t.key)} />
        ))}
      </ScrollView>
      <FlatList
        ref={list}
        data={tab.items}
        keyExtractor={(it) => `${tab.key}-${it.id}`}
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={cardW + 12}
        decelerationRate="fast"
        contentContainerStyle={{ paddingHorizontal: 16 }}
        ItemSeparatorComponent={() => <View style={{ width: 12 }} />}
        renderItem={({ item, index }) => <FeaturedPanel item={item} rank={index + 1} width={cardW} />}
      />
    </View>
  );
}

function FeaturedPanel({ item, rank, width }: { item: MediaItem; rank: number; width: number }) {
  const [logoFailed, setLogoFailed] = useState(false);
  const art = item.bannerUrl || item.backdropUrl || item.posterUrl;
  return (
    <View style={[s.panel, { width }]}>
      {/* Whole panel opens the detail page; the Watch button sits on top as a sibling (no nested buttons). */}
      <Pressable onPress={() => openDetail(item)} style={({ pressed }) => [StyleSheet.absoluteFill, pressed && { opacity: 0.9 }]} accessibilityRole="button" accessibilityLabel={item.title}>
        <Image source={art ?? undefined} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} />
        <LinearGradient colors={['rgba(0,0,0,0.35)', 'transparent', 'rgba(0,0,0,0.85)', '#000']} locations={[0, 0.25, 0.62, 1]} style={StyleSheet.absoluteFill} />
      </Pressable>
      <View style={s.topRow} pointerEvents="none">
        <Chip label={`#${rank}`} light />
        <Chip label={(item.format || (item.contentType === 'movie' ? 'MOVIE' : 'TV')).replace('_', ' ')} />
      </View>
      <View style={s.body} pointerEvents="box-none">
        <View style={s.headRow} pointerEvents="none">
          {!!item.posterUrl && <Image source={item.posterUrl} style={s.poster} contentFit="cover" />}
          <View style={{ flex: 1, gap: 6 }}>
            {item.logoUrl && !logoFailed ? (
              <Image source={item.logoUrl} style={s.logo} contentFit="contain" contentPosition="left" onError={() => setLogoFailed(true)} />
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
          <Text style={s.watchText}>Watch Now</Text>
        </Pressable>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  tabs: { paddingHorizontal: 16, gap: 8, paddingBottom: 14 },
  panel: { height: 400, borderRadius: radius.xl, overflow: 'hidden', backgroundColor: colors.card, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  topRow: { position: 'absolute', top: 14, left: 14, flexDirection: 'row', gap: 6 },
  body: { position: 'absolute', left: 16, right: 16, bottom: 16, gap: 12 },
  headRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  poster: { width: 70, height: 105, borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.borderStrong },
  logo: { height: 52, width: '90%' },
  title: { ...type.h2, fontSize: 21, fontWeight: '900', lineHeight: 24 },
  overview: { ...type.body, fontSize: 13, lineHeight: 19 },
  watch: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.text, borderRadius: radius.pill, paddingHorizontal: 16, height: 38 },
  watchText: { color: '#000', fontWeight: '800', fontSize: 13.5 },
});
