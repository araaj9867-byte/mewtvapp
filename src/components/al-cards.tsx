import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useRef } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import type { HostInstance } from 'react-native';
import { coverOf, titleOf, type AlMedia } from '@/lib/anilist';
import { launchHero, rememberPreview } from '@/lib/transition';
import type { MediaItem } from '@/lib/types';
import { colors, mono, radius } from '@/theme';
import { SectionHeading } from './bits';

/** Manga open the in-app manga page; anime open the normal detail page by AniList id. */
export function openAl(m: AlMedia, node?: HostInstance | null) {
  const id = String(m.id);
  if (m.type === 'MANGA') return router.push({ pathname: '/manga/[id]', params: { id } });
  rememberPreview(id, toMediaItem(m));
  launchHero(node ?? null, id, coverOf(m), 'poster', () => router.push({ pathname: '/detail/[slug]', params: { slug: id, id } }));
}

/** Enough of the MewTV shape for the detail page to draw its top half straight away. */
function toMediaItem(m: AlMedia): MediaItem {
  return {
    id: String(m.id),
    title: titleOf(m),
    overview: '',
    posterUrl: coverOf(m),
    backdropUrl: m.bannerImage,
    bannerUrl: m.bannerImage,
    contentType: m.format === 'MOVIE' ? 'movie' : 'tv',
    releaseYear: m.startDate?.year ?? null,
    rating: m.averageScore ? m.averageScore / 10 : 0,
    genres: m.genres,
    format: m.format ?? undefined,
    status: m.status ?? undefined,
    anilistId: m.id,
  };
}

export function formatName(m: Pick<AlMedia, 'format' | 'countryOfOrigin' | 'type'>) {
  if (m.type === 'MANGA') {
    if (m.format === 'NOVEL') return 'NOVEL';
    if (m.format === 'ONE_SHOT') return 'ONE SHOT';
    return m.countryOfOrigin === 'KR' ? 'MANHWA' : m.countryOfOrigin === 'CN' ? 'MANHUA' : 'MANGA';
  }
  return (m.format || 'TV').replace('_', ' ');
}

export function subLine(m: AlMedia) {
  const year = m.startDate?.year;
  if (m.type === 'MANGA') {
    const len = m.chapters ? `${m.chapters} Ch` : m.status === 'RELEASING' ? 'Ongoing' : null;
    return [year, len].filter(Boolean).join('  •  ');
  }
  return [year, m.episodes ? `${m.episodes} Ep` : null].filter(Boolean).join('  •  ');
}

/** 2:3 cover with format chip and score, title and year under it (like ContentCard). */
export function AlCard({ media, width = 132 }: { media: AlMedia; width?: number }) {
  const score = media.averageScore;
  const art = useRef<HostInstance>(null);
  return (
    <Pressable
      onPress={() => openAl(media, art.current)}
      style={({ pressed }) => [{ width }, pressed && { transform: [{ scale: 0.97 }], opacity: 0.92 }]}
      accessibilityRole="button"
      accessibilityLabel={titleOf(media)}>
      <View ref={art} style={[s.cover, { width, height: width * 1.5, backgroundColor: media.coverImage.color || colors.card }]}>
        <Image source={coverOf(media) ?? undefined} style={StyleSheet.absoluteFill} contentFit="cover" transition={180} recyclingKey={String(media.id)} />
        <LinearGradient colors={['transparent', 'rgba(0,0,0,0.55)']} locations={[0.65, 1]} style={StyleSheet.absoluteFill} />
        <View style={[s.chip, { top: 8, left: 8 }]}>
          <Text style={s.chipText}>{formatName(media)}</Text>
        </View>
        {!!score && (
          <View style={[s.chip, { bottom: 8, right: 8 }]}>
            <Text style={s.chipText}>★ {(score / 10).toFixed(1)}</Text>
          </View>
        )}
      </View>
      <Text style={s.title} numberOfLines={2}>
        {titleOf(media)}
      </Text>
      <Text style={s.sub} numberOfLines={1}>
        {subLine(media)}
      </Text>
    </Pressable>
  );
}

/** Section heading + horizontal row of AniList cards. */
export function AlRow({ title, subtitle, items, width }: { title: string; subtitle?: string; items: AlMedia[]; width?: number }) {
  if (!items.length) return null;
  return (
    <View style={{ marginTop: 28 }}>
      <SectionHeading title={title} subtitle={subtitle} />
      <FlatList
        data={items}
        keyExtractor={(m) => String(m.id)}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 16 }}
        ItemSeparatorComponent={() => <View style={{ width: 12 }} />}
        initialNumToRender={4}
        windowSize={5}
        renderItem={({ item }) => <AlCard media={item} width={width} />}
      />
    </View>
  );
}

const hair = StyleSheet.hairlineWidth;
const s = StyleSheet.create({
  cover: { borderRadius: radius.lg, overflow: 'hidden', borderWidth: hair, borderColor: 'rgba(255,255,255,0.14)' },
  chip: { position: 'absolute', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 5, backgroundColor: 'rgba(9,9,11,0.88)', borderWidth: hair, borderColor: 'rgba(255,255,255,0.15)' },
  chipText: { fontSize: 9.5, fontWeight: '700', letterSpacing: 0.6, fontFamily: mono, color: '#e5e5e5' },
  title: { marginTop: 8, fontSize: 13, fontWeight: '600', lineHeight: 17, color: colors.text },
  sub: { marginTop: 3, fontSize: 11.5, color: colors.muted },
});
