import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { AppHeader } from '@/components/app-header';
import { DownloadPickerSheet } from '@/components/download-picker';
import { EpisodeRow, EpisodesHeader, ROW_GAP, ROW_H, SeasonTabs, useSeasonEpisodes } from '@/components/episodes-viewer';
import { openWatch } from '@/components/hero';
import { EmptyState, ErrorState, Loading } from '@/components/states';
import { usePageBottom } from '@/lib/insets';
import { api } from '@/lib/api';
import { downloadIdFor, enqueueBatchEpisodes, enqueueDownload, useDownloads } from '@/lib/downloads';
import type { EpisodeItem } from '@/lib/types';
import { colors } from '@/theme';

/** Every episode of a season in one page-scrolling list (opened from "See all" on the detail page). */
export default function EpisodesScreen() {
  const pageBottom = usePageBottom();
  const { slug, id: fallbackId, season } = useLocalSearchParams<{ slug: string; id?: string; season?: string }>();
  const detail = useQuery({ queryKey: ['detail', slug], queryFn: () => api.detail(slug, fallbackId) });
  const media = detail.data?.media;
  const [selected, setSelected] = useState(Math.max(0, Number(season) || detail.data?.season?.seasonNumber || 1));
  const [asc, setAsc] = useState(true);
  const [picker, setPicker] = useState<{ mode: 'episode'; ep: EpisodeItem } | { mode: 'batch' } | null>(null);
  const { episodes, loading, error, refetch } = useSeasonEpisodes({
    tvId: media?.id ?? slug,
    anilistId: media?.anilistId,
    seasonNumber: selected,
    initial: detail.data?.season ?? null,
  });
  const sorted = asc ? episodes : [...episodes].reverse();
  const key = media ? media.slug || media.id : slug;
  const downloads = useDownloads();
  const dlMap = new Map(downloads.map((d) => [d.id, d]));
  const allDownloaded =
    !!media &&
    episodes.length > 0 &&
    episodes.every((ep) => dlMap.get(downloadIdFor('tv', media.id, ep.seasonNumber, ep.episodeNumber))?.status === 'completed');
  const activeBatch =
    !!media &&
    episodes.some((ep) => {
      const st = dlMap.get(downloadIdFor('tv', media.id, ep.seasonNumber, ep.episodeNumber))?.status;
      return st === 'downloading' || st === 'queued';
    });

  const top = <AppHeader back title={media?.title ?? 'Episodes'} />;

  if (detail.isPending)
    return (
      <View style={s.root}>
        {top}
        <Loading label="Loading episodes…" />
      </View>
    );
  if (detail.isError || !media)
    return (
      <View style={s.root}>
        {top}
        <ErrorState onRetry={() => detail.refetch()} />
      </View>
    );

  return (
    <View style={s.root}>
      {top}
      <FlatList
        data={loading || error ? [] : sorted}
        keyExtractor={(e) => `${e.seasonNumber}-${e.episodeNumber}`}
        contentContainerStyle={[s.list, { paddingBottom: pageBottom + 24 }]}
        ItemSeparatorComponent={() => <View style={{ height: ROW_GAP }} />}
        getItemLayout={(_, i) => ({ length: ROW_H + ROW_GAP, offset: (ROW_H + ROW_GAP) * i, index: i })}
        initialNumToRender={10}
        windowSize={7}
        ListHeaderComponent={
          <View style={{ gap: 14, marginBottom: 14 }}>
            <EpisodesHeader
              count={episodes.length}
              asc={asc}
              onSort={() => setAsc((v) => !v)}
              onDownloadAll={() => setPicker({ mode: 'batch' })}
              allDownloaded={allDownloaded}
              activeBatch={activeBatch}
            />
            <SeasonTabs seasons={media.seasons ?? []} selected={selected} onSelect={setSelected} />
          </View>
        }
        ListEmptyComponent={
          loading ? (
            <View style={{ gap: ROW_GAP }}>
              {[0, 1, 2, 3].map((i) => (
                <View key={i} style={s.skeleton} />
              ))}
            </View>
          ) : error ? (
            <ErrorState onRetry={() => refetch()} />
          ) : (
            <EmptyState icon={['film', 'movie']} title="No episodes yet" body="Nothing has been listed for this season so far." />
          )
        }
        renderItem={({ item }) => (
          <EpisodeRow
            ep={item}
            media={media}
            onDownloadPick={() => setPicker({ mode: 'episode', ep: item })}
            onPress={() => openWatch(key, item.episodeNumber, item.seasonNumber, media.id)}
          />
        )}
      />
      <DownloadPickerSheet
        visible={!!picker}
        onClose={() => setPicker(null)}
        title={
          picker?.mode === 'batch'
            ? `${media.title} · Season ${selected} (${episodes.length} eps)`
            : picker?.mode === 'episode'
              ? `${media.title} · S${picker.ep.seasonNumber} E${picker.ep.episodeNumber}`
              : media.title
        }
        contentType="tv"
        mediaId={media.id}
        seasonNum={picker?.mode === 'episode' ? picker.ep.seasonNumber : selected}
        episodeNum={picker?.mode === 'episode' ? picker.ep.episodeNumber : (episodes[0]?.episodeNumber ?? 1)}
        isBatch={picker?.mode === 'batch'}
        onPick={(choice) => {
          if (picker?.mode === 'batch') {
            enqueueBatchEpisodes(media, episodes, { language: choice.language, quality: choice.quality });
          } else if (picker?.mode === 'episode') {
            enqueueDownload({
              mediaId: media.id,
              slug: key,
              contentType: 'tv',
              title: media.title,
              episodeTitle: picker.ep.name,
              seasonNum: picker.ep.seasonNumber,
              episodeNum: picker.ep.episodeNumber,
              posterUrl: media.posterUrl,
              stillUrl: picker.ep.stillUrl,
              language: choice.language,
              quality: choice.quality,
              url: choice.url,
              headers: choice.headers,
            });
          }
        }}
      />
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  list: { paddingHorizontal: 16, paddingTop: 6, paddingBottom: 32 },
  skeleton: { height: ROW_H, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.05)' },
});
