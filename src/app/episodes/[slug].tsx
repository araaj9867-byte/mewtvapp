import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { EpisodeRow, EpisodesHeader, ROW_GAP, ROW_H, SeasonTabs, useSeasonEpisodes } from '@/components/episodes-viewer';
import { openWatch } from '@/components/hero';
import { Icon } from '@/components/icon';
import { ErrorState, Loading } from '@/components/states';
import { api } from '@/lib/api';
import { colors } from '@/theme';

/** Every episode of a season in one page-scrolling list (opened from "See all" on the detail page). */
export default function EpisodesScreen() {
  const { slug, id: fallbackId, season } = useLocalSearchParams<{ slug: string; id?: string; season?: string }>();
  const insets = useSafeAreaInsets();
  const detail = useQuery({ queryKey: ['detail', slug], queryFn: () => api.detail(slug, fallbackId) });
  const media = detail.data?.media;
  const [selected, setSelected] = useState(Math.max(0, Number(season) || detail.data?.season?.seasonNumber || 1));
  const [asc, setAsc] = useState(true);
  const { episodes, loading, error, refetch } = useSeasonEpisodes({
    tvId: media?.id ?? slug,
    anilistId: media?.anilistId,
    seasonNumber: selected,
    initial: detail.data?.season ?? null,
  });
  const sorted = asc ? episodes : [...episodes].reverse();
  const key = media ? media.slug || media.id : slug;

  const top = (
    <View style={[s.top, { paddingTop: insets.top + 8 }]}>
      <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} hitSlop={10} style={s.back} accessibilityRole="button" accessibilityLabel="Back">
        <Icon ios="chevron.left" md="arrow_back" size={22} color={colors.text} />
      </Pressable>
      <Text style={s.title} numberOfLines={1}>
        {media?.title ?? 'Episodes'}
      </Text>
    </View>
  );

  if (detail.isPending)
    return (
      <View style={s.root}>
        {top}
        <Loading label="Episodes load ho rahe hain…" />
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
        contentContainerStyle={s.list}
        ItemSeparatorComponent={() => <View style={{ height: ROW_GAP }} />}
        getItemLayout={(_, i) => ({ length: ROW_H + ROW_GAP, offset: (ROW_H + ROW_GAP) * i, index: i })}
        initialNumToRender={10}
        windowSize={7}
        ListHeaderComponent={
          <View style={{ gap: 14, marginBottom: 14 }}>
            <EpisodesHeader count={episodes.length} asc={asc} onSort={() => setAsc((v) => !v)} />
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
            <Text style={s.empty}>No episodes are available for this season yet.</Text>
          )
        }
        renderItem={({ item }) => <EpisodeRow ep={item} onPress={() => openWatch(key, item.episodeNumber, item.seasonNumber, media.id)} />}
      />
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  top: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, paddingBottom: 10, backgroundColor: colors.bg },
  back: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, fontSize: 19, fontWeight: '700', letterSpacing: -0.3, color: colors.text },
  list: { paddingHorizontal: 16, paddingTop: 6, paddingBottom: 32 },
  skeleton: { height: ROW_H, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.05)' },
  empty: { paddingVertical: 32, textAlign: 'center', fontSize: 13, color: colors.muted },
});
