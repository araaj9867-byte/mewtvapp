import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { HostInstance } from 'react-native';
import { colors, mono, radius, type } from '@/theme';
import { detailKey } from '@/lib/api';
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

/** 2:3 poster with title + info inside the artwork (website: PosterInfoCard). */
export function PosterCard({ item, width = 148 }: { item: MediaItem; width?: number }) {
  const art = useRef<HostInstance>(null);
  return (
    <Pressable onPress={() => openDetail(item, { node: art.current, uri: item.posterUrl })} style={pressStyle} accessibilityRole="button" accessibilityLabel={item.title}>
      <View ref={art} style={[s.poster, { width, height: width * 1.5 }]}>
        <Image source={item.posterUrl ?? undefined} style={StyleSheet.absoluteFill} contentFit="cover" transition={180} recyclingKey={item.id} />
        <LinearGradient colors={['transparent', 'rgba(0,0,0,0.75)', '#000']} locations={[0.4, 0.75, 1]} style={StyleSheet.absoluteFill} />
        <FormatChip item={item} style={s.chipTR} />
        <View style={s.posterText}>
          <Text style={s.posterTitle} numberOfLines={2}>
            {item.title}
          </Text>
          <MetaLine item={item} />
        </View>
      </View>
    </Pressable>
  );
}

/** 16:9 banner card with logo or a big uppercase title (website: LandscapeCard). */
export function LandscapeCard({ item, width = 300 }: { item: MediaItem; width?: number }) {
  const [logoFailed, setLogoFailed] = useState(false);
  const art = item.bannerUrl || item.backdropUrl || item.posterUrl;
  const logo = !logoFailed ? item.logoUrl : null;
  const box = useRef<HostInstance>(null);
  return (
    <Pressable onPress={() => openDetail(item, { node: box.current, uri: art, kind: 'banner' })} style={pressStyle} accessibilityRole="button" accessibilityLabel={item.title}>
      <View ref={box} style={[s.landscape, { width, height: (width * 9) / 16 }]}>
        <Image source={art ?? undefined} style={StyleSheet.absoluteFill} contentFit="cover" transition={180} recyclingKey={item.id} />
        <LinearGradient colors={['transparent', 'rgba(0,0,0,0.45)', '#000']} locations={[0.25, 0.6, 1]} style={StyleSheet.absoluteFill} />
        <FormatChip item={item} style={s.chipTL} />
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
          <Image source={item.posterUrl ?? undefined} style={StyleSheet.absoluteFill} contentFit="cover" transition={180} recyclingKey={item.id} />
          <FormatChip item={item} style={s.chipTR} />
        </View>
      </View>
      <Text style={s.rankTitle} numberOfLines={1}>
        {item.title}
      </Text>
      <Text style={s.rankSub}>
        {[item.releaseYear, item.contentType === 'movie' ? 'Movie' : 'TV Series'].filter(Boolean).join(' · ')}
      </Text>
    </Pressable>
  );
}

/** Poster with title + "year • TV Series" under it (website: ContentCard, used for "More Like This"). */
export function ContentCard({ item, width = 136 }: { item: MediaItem; width?: number }) {
  const isMovie = item.contentType === 'movie' || item.format === 'MOVIE';
  const art = useRef<HostInstance>(null);
  return (
    <Pressable onPress={() => openDetail(item, { node: art.current, uri: item.posterUrl })} style={pressStyle} accessibilityRole="button" accessibilityLabel={item.title}>
      <View ref={art} style={[s.contentPoster, { width, height: width * 1.5 }]}>
        <Image source={item.posterUrl ?? undefined} style={StyleSheet.absoluteFill} contentFit="cover" transition={180} recyclingKey={item.id} />
        <LinearGradient colors={['transparent', 'rgba(0,0,0,0.5)']} locations={[0.7, 1]} style={StyleSheet.absoluteFill} />
        <View style={[s.miniChip, { top: 8, right: 8 }]}>
          <Text style={s.miniChipText}>{(item.format || (isMovie ? 'MOVIE' : 'TV')).replace('_', ' ')}</Text>
        </View>
        {!isMovie && (!!item.subEpisodes || !!item.dubEpisodes) && (
          <View style={s.ccRow}>
            {!!item.subEpisodes && (
              <View style={[s.miniChip, s.inline]}>
                <Text style={[s.miniChipText, { fontWeight: '800' }]}>CC {item.subEpisodes}</Text>
              </View>
            )}
            {!!item.dubEpisodes && (
              <View style={[s.miniChip, s.inline]}>
                <Text style={[s.miniChipText, { fontWeight: '800' }]}>DUB {item.dubEpisodes}</Text>
              </View>
            )}
          </View>
        )}
      </View>
      <Text style={[s.contentTitle, { width }]} numberOfLines={1}>
        {item.title}
      </Text>
      <Text style={[s.contentSub, { width }]} numberOfLines={1}>
        {item.releaseYear ? `${item.releaseYear}  •  ` : ''}
        {isMovie ? 'Movie' : 'TV Series'}
      </Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  contentPoster: { borderRadius: 16, overflow: 'hidden', backgroundColor: colors.card, borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.14)' },
  miniChip: { position: 'absolute', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 5, backgroundColor: 'rgba(9,9,11,0.9)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.15)' },
  miniChipText: { fontSize: 9.5, fontWeight: '700', letterSpacing: 0.6, fontFamily: mono, color: '#e5e5e5' },
  inline: { position: 'relative' },
  ccRow: { position: 'absolute', right: 8, bottom: 8, flexDirection: 'row', gap: 4 },
  contentTitle: { marginTop: 9, fontSize: 13.5, fontWeight: '600', color: colors.text, textAlign: 'center' },
  contentSub: { marginTop: 3, fontSize: 11.5, fontWeight: '500', color: colors.muted, textAlign: 'center' },
  poster: { borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.card, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  posterText: { position: 'absolute', left: 10, right: 10, bottom: 10, gap: 4 },
  posterTitle: { fontSize: 13, fontWeight: '700', lineHeight: 17, color: colors.text },
  chipTR: { position: 'absolute', top: 8, right: 8 },
  chipTL: { position: 'absolute', top: 10, left: 10 },
  landscape: { borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.card, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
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
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: colors.card,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    zIndex: 1,
  },
  rankTitle: { ...type.title, fontSize: 13, marginTop: 8, textAlign: 'center', maxWidth: 200, alignSelf: 'center' },
  rankSub: { ...type.tiny, textAlign: 'center', marginTop: 2 },
});
