import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { HostInstance } from 'react-native';
import { colors, radius, type } from '@/theme';
import { detailKey } from '@/lib/api';
import { useAppMode } from '@/lib/mode';
import { fetchLogoUrl } from '@/lib/tmdb';
import { launchHero, rememberPreview, type HeroKind } from '@/lib/transition';
import type { MediaItem } from '@/lib/types';
import { FormatChip, MetaLine } from './bits';

/**
 * Open the detail page. Pass `from` (the tapped artwork) to fly that image
 * into the detail page instead of a plain fade.
 */
export function openDetail(item: MediaItem, from?: { node: HostInstance | null; uri?: string | null; kind?: HeroKind }) {
  const key = detailKey(item);
  rememberPreview(key, item);
  const go = () => router.push({ pathname: '/detail/[slug]', params: { slug: key, id: item.id } });
  if (!from) return go();
  launchHero(from.node, key, from.uri, from.kind ?? 'poster', go);
}

/** Press feedback shared by every card: a slight shrink, like the website's active state. */
const pressStyle = ({ pressed }: { pressed: boolean }) => [pressed && { transform: [{ scale: 0.97 }], opacity: 0.92 }];

/** "2026 · Movie", or the episode counts when an anime has them. `sameType`: "2026 · Crime". */
function posterLine(item: MediaItem, sameType?: boolean) {
  if (sameType && !item.subEpisodes) return [item.releaseYear, item.genres[0]].filter(Boolean).join(' · ');
  const isMovie = item.contentType === 'movie' || item.format === 'MOVIE';
  const kind = isMovie ? 'Movie' : item.format && item.format !== 'TV' ? item.format.replace('_', ' ') : 'TV';
  if (!isMovie && item.subEpisodes) return [`CC ${item.subEpisodes}`, item.dubEpisodes ? `DUB ${item.dubEpisodes}` : kind].join(' · ');
  return [item.releaseYear, kind].filter(Boolean).join(' · ');
}

/** 2:3 poster with the title and year under it. The one poster card of the app. `sameType`: in a row of only series or only films, where "TV" says nothing. */
export function PosterCard({ item, width = 136, lines = 2, sameType }: { item: MediaItem; width?: number; lines?: 1 | 2; sameType?: boolean }) {
  const art = useRef<HostInstance>(null);
  return (
    <Pressable
      onPress={() => openDetail(item, { node: art.current, uri: item.posterUrl })}
      style={({ pressed }) => [{ width }, pressed && { transform: [{ scale: 0.97 }], opacity: 0.92 }]}
      accessibilityRole="button"
      accessibilityLabel={item.title}>
      <View ref={art} style={[s.poster, { width, height: width * 1.5 }]}>
        <Image source={item.posterUrl ?? undefined} style={StyleSheet.absoluteFill} contentFit="cover" recyclingKey={item.id} />
      </View>
      <Text style={s.posterTitle} numberOfLines={lines}>
        {item.title}
      </Text>
      <Text style={s.posterSub} numberOfLines={1}>
        {posterLine(item, sameType)}
      </Text>
    </Pressable>
  );
}

/** 16:9 banner card with logo or a big uppercase title. */
export function LandscapeCard({ item, width = 300, sameType }: { item: MediaItem; width?: number; sameType?: boolean }) {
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
  const box = useRef<HostInstance>(null);
  return (
    <Pressable onPress={() => openDetail(item, { node: box.current, uri: art, kind: 'banner' })} style={pressStyle} accessibilityRole="button" accessibilityLabel={item.title}>
      <View ref={box} style={[s.landscape, { width, height: (width * 9) / 16 }]}>
        <Image source={art ?? undefined} style={StyleSheet.absoluteFill} contentFit="cover" recyclingKey={item.id} />
        <LinearGradient colors={['transparent', 'rgba(0,0,0,0.45)', '#000']} locations={[0.25, 0.6, 1]} style={StyleSheet.absoluteFill} />
        {!sameType && <FormatChip item={item} style={s.chipTL} />}
        <View style={s.landscapeText}>
          {logo ? (
            <Image source={logo} style={s.logo} contentFit="contain" contentPosition="left" onError={() => setLogoFailed(true)} />
          ) : (
            <Text style={s.landscapeTitle} numberOfLines={2}>
              {item.title}
            </Text>
          )}
          <MetaLine item={item} />
        </View>
      </View>
    </Pressable>
  );
}

/** Trending card: big outlined rank number tucked behind the poster. */
export function RankedCard({ item, rank }: { item: MediaItem; rank: number }) {
  const wide = rank >= 10;
  const art = useRef<HostInstance>(null);
  return (
    <Pressable onPress={() => openDetail(item, { node: art.current, uri: item.posterUrl })} style={pressStyle} accessibilityRole="button" accessibilityLabel={`${rank}. ${item.title}`}>
      <View style={s.rankWrap}>
        <Text style={[s.rankNum, wide && s.rankNumWide]}>{rank}</Text>
        <View ref={art} style={s.rankPoster}>
          <Image source={item.posterUrl ?? undefined} style={StyleSheet.absoluteFill} contentFit="cover" recyclingKey={item.id} />
          <FormatChip item={item} style={s.chipTR} />
        </View>
      </View>
      <Text style={s.rankTitle} numberOfLines={2}>
        {item.title}
      </Text>
      <Text style={s.rankSub}>
        {[item.releaseYear, item.contentType === 'movie' ? 'Movie' : 'TV Series'].filter(Boolean).join(' · ')}
      </Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  poster: { borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.card, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  posterTitle: { marginTop: 8, fontSize: 13, lineHeight: 17, fontWeight: '600', color: colors.text },
  posterSub: { marginTop: 2, fontSize: 11.5, color: colors.muted, fontVariant: ['tabular-nums'] },
  chipTR: { position: 'absolute', top: 8, right: 8 },
  chipTL: { position: 'absolute', top: 10, left: 10 },
  landscape: { borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.card, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  landscapeText: { position: 'absolute', left: 14, right: 14, bottom: 12, gap: 6 },
  landscapeTitle: { ...type.h2, fontSize: 19, fontWeight: '900', textTransform: 'uppercase', lineHeight: 21, maxWidth: '80%' },
  logo: { height: 48, width: '62%' },
  rankWrap: { flexDirection: 'row', alignItems: 'flex-end' },
  rankNum: {
    fontSize: 104,
    lineHeight: 92,
    fontWeight: '900',
    letterSpacing: -6,
    color: 'rgba(255,255,255,0.10)',
    textShadowColor: 'rgba(255,255,255,0.9)',
    textShadowRadius: 1.5,
    marginRight: -18,
    zIndex: 0,
  },
  rankNumWide: { fontSize: 84, lineHeight: 76, letterSpacing: -8, marginRight: -22 },
  rankPoster: {
    width: 128,
    height: 192,
    borderRadius: radius.md,
    overflow: 'hidden',
    backgroundColor: colors.card,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    zIndex: 1,
  },
  rankTitle: { ...type.title, fontSize: 13, marginTop: 8, width: 128, alignSelf: 'flex-end' },
  rankSub: { ...type.small, fontSize: 11.5, width: 128, alignSelf: 'flex-end', marginTop: 2 },
});
