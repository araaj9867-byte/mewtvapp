import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { api } from '@/lib/api';
import { fillEpisodes, isGenericName, lastNumber, useEpisodeMeta } from '@/lib/episode-meta';
import type { EpisodeItem, SeasonItem } from '@/lib/types';
import { colors, mono } from '@/theme';
import { Icon } from './icon';

export const ROW_H = 96;
export const ROW_GAP = 10;
/** Episodes shown on the detail page before "See all". */
export const PREVIEW_ROWS = 7;

/**
 * Episodes of one season: the server's list (from the detail response or the
 * season endpoint), with missing titles / synopses / stills filled from
 * ani.zip and AniList for the title's own season.
 */
export function useSeasonEpisodes({
  tvId,
  anilistId,
  seasonNumber,
  initial,
}: {
  tvId: string;
  anilistId?: number | null;
  seasonNumber: number;
  initial: SeasonItem | null;
}) {
  const useInitial = initial?.seasonNumber === seasonNumber && !!initial.episodes?.length;
  const q = useQuery({ queryKey: ['season', tvId, seasonNumber], queryFn: () => api.season(tvId, seasonNumber), enabled: !useInitial });
  const own = !initial || initial.seasonNumber === seasonNumber;
  const raw = (useInitial ? initial?.episodes : q.data?.episodes) ?? [];
  const meta = useEpisodeMeta({ anilistId, tmdbId: tvId, lastEpisode: lastNumber(raw) }, own && raw.length > 0);
  return {
    episodes: own ? fillEpisodes(raw, meta.data) : raw,
    season: useInitial ? initial : (q.data ?? null),
    loading: !useInitial && q.isFetching,
    error: !useInitial && q.isError,
    refetch: q.refetch,
  };
}

/** "Episodes · 12 eps · ↑ Asc" title row. */
export function EpisodesHeader({ count, asc, onSort, title = 'Episodes' }: { count: number; asc: boolean; onSort: () => void; title?: string }) {
  return (
    <View style={s.header}>
      <Text style={s.h2}>{title}</Text>
      {count > 0 && <Text style={s.count}>{count} eps</Text>}
      {count > 1 && (
        <Pressable onPress={onSort} style={({ pressed }) => [s.sortBtn, pressed && { opacity: 0.7 }]} accessibilityRole="button" accessibilityLabel={asc ? 'Oldest first. Tap for newest first' : 'Newest first. Tap for oldest first'}>
          <Icon ios={asc ? 'arrow.up' : 'arrow.down'} md={asc ? 'arrow_upward' : 'arrow_downward'} size={14} color={colors.text} />
          <Text style={s.sortText}>{asc ? 'Asc' : 'Desc'}</Text>
        </Pressable>
      )}
    </View>
  );
}

/** Season pills (hidden when there is only one season). */
export function SeasonTabs({ seasons, selected, onSelect }: { seasons: SeasonItem[]; selected: number; onSelect: (n: number) => void }) {
  if (seasons.length <= 1) return null;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={s.tabs}>
      {seasons.map((sn) => {
        const on = sn.seasonNumber === selected;
        const label = sn.name || (sn.seasonNumber === 0 ? 'Specials' : sn.seasonNumber === 99 ? 'OVAs' : `Season ${sn.seasonNumber}`);
        return (
          <Pressable key={sn.id ?? sn.seasonNumber} onPress={() => onSelect(sn.seasonNumber)} style={[s.tab, on && s.tabOn]} accessibilityRole="tab" accessibilityState={{ selected: on }}>
            <Text style={[s.tabText, on && s.tabTextOn]}>
              {label}
              {sn.episodeCount ? ` · ${sn.episodeCount}` : ''}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** Detail page: first 7 episodes, then a button to the full list. */
export function EpisodesViewer({
  tvId,
  anilistId,
  seasons,
  initial,
  onPlay,
  onSeeAll,
}: {
  tvId: string;
  anilistId?: number | null;
  seasons: SeasonItem[];
  initial: SeasonItem | null;
  onPlay: (ep: EpisodeItem) => void;
  onSeeAll: (seasonNumber: number) => void;
}) {
  const [selected, setSelected] = useState(initial?.seasonNumber ?? seasons[0]?.seasonNumber ?? 1);
  const [asc, setAsc] = useState(true);
  const { episodes, loading, error, refetch } = useSeasonEpisodes({ tvId, anilistId, seasonNumber: selected, initial });
  const sorted = asc ? episodes : [...episodes].reverse();
  const shown = sorted.slice(0, PREVIEW_ROWS);
  const more = episodes.length - shown.length;

  return (
    <View style={{ paddingHorizontal: 16, gap: 14 }}>
      <EpisodesHeader count={episodes.length} asc={asc} onSort={() => setAsc((v) => !v)} />
      <SeasonTabs seasons={seasons} selected={selected} onSelect={setSelected} />

      {loading ? (
        <View style={{ gap: ROW_GAP }}>
          {[0, 1, 2].map((i) => (
            <View key={i} style={[s.row, s.skeleton]} />
          ))}
        </View>
      ) : error ? (
        <View style={s.error}>
          <Text style={{ color: '#fca5a5', fontSize: 13 }}>Failed to load season.</Text>
          <Pressable onPress={() => refetch()} style={s.retry}>
            <Text style={{ color: colors.text, fontWeight: '700', fontSize: 12 }}>Retry</Text>
          </Pressable>
        </View>
      ) : shown.length ? (
        <View style={{ gap: ROW_GAP }}>
          {shown.map((ep) => (
            <EpisodeRow key={`${ep.seasonNumber}-${ep.episodeNumber}`} ep={ep} onPress={() => onPlay(ep)} />
          ))}
          {more > 0 && (
            <Pressable onPress={() => onSeeAll(selected)} style={({ pressed }) => [s.seeAll, pressed && { opacity: 0.8 }]} accessibilityRole="button" accessibilityLabel={`See all ${episodes.length} episodes`}>
              <Text style={s.seeAllText}>See all {episodes.length} episodes</Text>
              <Icon ios="chevron.right" md="chevron_right" size={16} color={colors.text} />
            </Pressable>
          )}
        </View>
      ) : (
        <View style={s.empty}>
          <Text style={s.sub}>No episode details are available for this season yet.</Text>
        </View>
      )}
    </View>
  );
}

function airDateLabel(date?: string | null) {
  const m = date?.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  try {
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  } catch {
    return date!.slice(0, 10);
  }
}

/** One episode: thumbnail with play button, "Ep N: Title", date, two lines of synopsis. */
export function EpisodeRow({ ep, onPress, playing = false }: { ep: EpisodeItem; onPress: () => void; playing?: boolean }) {
  const [failed, setFailed] = useState(false);
  const label = ep.seasonNumber === 0 ? 'SP' : ep.seasonNumber === 99 ? 'OVA' : 'Ep';
  const title = isGenericName(ep.name) ? `${label} ${ep.episodeNumber}` : `${label} ${ep.episodeNumber}: ${ep.name}`;
  const date = airDateLabel(ep.airDate);
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [s.row, playing && s.rowOn, pressed && { opacity: 0.85 }]}
      accessibilityRole="button"
      accessibilityState={{ selected: playing }}
      accessibilityLabel={playing ? `Now playing ${title}` : `Watch ${title}`}>
      <View style={s.thumb}>
        {ep.stillUrl && !failed ? (
          <Image source={ep.stillUrl} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} recyclingKey={ep.stillUrl} onError={() => setFailed(true)} />
        ) : (
          <Text style={s.fallbackText}>{ep.episodeNumber}</Text>
        )}
        {playing ? (
          <View style={s.playingCover}>
            <Text style={s.playingText}>PLAYING</Text>
          </View>
        ) : (
          <View style={s.play}>
            <Icon ios="play.fill" md="play_arrow" size={15} color="#fff" />
          </View>
        )}
      </View>
      <View style={s.rowText}>
        <Text style={s.epTitle} numberOfLines={1}>
          {title}
        </Text>
        {!!date && (
          <Text style={s.epMeta} numberOfLines={1}>
            {date}
          </Text>
        )}
        {ep.overview ? (
          <Text style={s.epOverview} numberOfLines={2}>
            {ep.overview}
          </Text>
        ) : (
          <Text style={s.noSyn}>{ep.duration ? `${ep.duration} · ` : ''}No synopsis yet.</Text>
        )}
      </View>
    </Pressable>
  );
}

const hair = StyleSheet.hairlineWidth;
const s = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  h2: { flex: 1, fontSize: 20, fontWeight: '700', letterSpacing: -0.3, color: colors.text },
  sub: { fontSize: 12.5, color: colors.muted },
  count: { fontSize: 13, color: colors.muted },
  sortBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 11, height: 32, borderRadius: 9, borderWidth: hair, borderColor: 'rgba(255,255,255,0.25)', backgroundColor: 'rgba(255,255,255,0.04)' },
  sortText: { fontSize: 13, fontWeight: '600', color: colors.text },
  tabs: { gap: 8, paddingHorizontal: 16 },
  tab: { height: 34, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.05)', borderWidth: hair, borderColor: 'rgba(255,255,255,0.12)' },
  tabOn: { backgroundColor: colors.text, borderColor: colors.text },
  tabText: { fontSize: 13, fontWeight: '500', color: '#d4d4d8' },
  tabTextOn: { color: '#000', fontWeight: '700' },
  row: { height: ROW_H, flexDirection: 'row', borderRadius: 10, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.04)', borderWidth: hair, borderColor: 'rgba(255,255,255,0.1)' },
  rowOn: { backgroundColor: 'rgba(255,255,255,0.1)', borderColor: 'rgba(255,255,255,0.45)' },
  skeleton: { backgroundColor: 'rgba(255,255,255,0.05)' },
  thumb: { width: 120, height: '100%', alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.05)' },
  fallbackText: { fontSize: 26, fontWeight: '700', color: 'rgba(255,255,255,0.14)' },
  play: { position: 'absolute', width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.55)', borderWidth: hair, borderColor: 'rgba(255,255,255,0.3)' },
  playingCover: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.6)' },
  playingText: { fontFamily: mono, fontSize: 10.5, fontWeight: '700', letterSpacing: 1.2, color: '#fff' },
  rowText: { flex: 1, minWidth: 0, paddingHorizontal: 12, paddingVertical: 8, gap: 2, justifyContent: 'center' },
  epTitle: { fontSize: 14.5, lineHeight: 20, fontWeight: '600', color: colors.text },
  epMeta: { fontSize: 12, lineHeight: 16, color: colors.muted },
  epOverview: { fontSize: 12.5, lineHeight: 18, color: 'rgba(212,212,216,0.85)' },
  noSyn: { fontSize: 12.5, fontStyle: 'italic', color: '#71717a' },
  seeAll: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 46, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.06)', borderWidth: hair, borderColor: 'rgba(255,255,255,0.16)' },
  seeAllText: { fontSize: 14, fontWeight: '600', color: colors.text },
  error: { padding: 20, alignItems: 'center', gap: 10, borderRadius: 14, backgroundColor: 'rgba(69,10,10,0.25)', borderWidth: hair, borderColor: 'rgba(239,68,68,0.25)' },
  retry: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.1)' },
  empty: { padding: 28, alignItems: 'center', borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.02)', borderWidth: hair, borderColor: 'rgba(255,255,255,0.06)' },
});
