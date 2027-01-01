import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Animated, RefreshControl, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AlCard } from '@/components/al-cards';
import { AppHeader, useCollapsibleHeader } from '@/components/app-header';
import { SectionHeading } from '@/components/bits';
import { ToggleChip } from '@/components/buttons';
import { PosterCard } from '@/components/cards';
import { ErrorState, Skeleton } from '@/components/states';
import { mangaHome } from '@/lib/anilist';
import { useAppMode } from '@/lib/mode';
import { fetchSeriesPage } from '@/lib/tmdb';
import { colors } from '@/theme';

const SERIES_SECTIONS = [
  { key: 'trending', label: 'Trending' },
  { key: 'airing', label: 'On The Air' },
  { key: 'topRated', label: 'Top Rated' },
  { key: 'comedy', label: 'Comedy' },
] as const;

const MANGA_SECTIONS = [
  { key: 'trending', label: 'Trending' },
  { key: 'popular', label: 'Popular' },
  { key: 'manhwa', label: 'Manhwa' },
  { key: 'top', label: 'Top Rated' },
  { key: 'releasing', label: 'Ongoing' },
] as const;

type SeriesKey = (typeof SERIES_SECTIONS)[number]['key'];
type MangaKey = (typeof MANGA_SECTIONS)[number]['key'];

const CHIPS_H = 44;

export default function SeriesOrMangaScreen() {
  const mode = useAppMode();
  return mode === 'anime' ? <MangaView /> : <SeriesView />;
}

function SeriesView() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [tab, setTab] = useState<SeriesKey>('trending');
  const hdr = useCollapsibleHeader(CHIPS_H);

  const q = useQuery({
    queryKey: ['series-hub'],
    queryFn: fetchSeriesPage,
    staleTime: 10 * 60_000,
  });

  const cols = width >= 700 ? 5 : width >= 520 ? 4 : 3;
  const cardW = Math.floor((width - 32 - (cols - 1) * 10) / cols);
  const items = q.data ? q.data[tab] : [];

  return (
    <View style={s.root}>
      {q.isPending ? (
        <View style={{ padding: 16, paddingTop: hdr.height + 12, flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} width={cardW} height={cardW * 1.48} />
          ))}
        </View>
      ) : q.isError ? (
        <View style={{ flex: 1, paddingTop: hdr.height }}>
          <ErrorState message="Failed to load TV Series." onRetry={() => q.refetch()} />
        </View>
      ) : (
        <Animated.FlatList
          {...hdr.scrollProps}
          data={items}
          key={`series-${cols}`}
          numColumns={cols}
          keyExtractor={(item) => `${item.contentType}-${item.id}`}
          columnWrapperStyle={{ gap: 10 }}
          contentContainerStyle={{ padding: 16, paddingTop: hdr.height + 8, paddingBottom: insets.bottom + 84, gap: 14 }}
          refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} tintColor={colors.text} />}
          ListHeaderComponent={
            <View style={{ marginBottom: 4 }}>
              <SectionHeading title="TV Series" subtitle="Stream seasons & episodes in HD" />
              {!items.length && <Text style={{ color: colors.muted, marginTop: 12 }}>No series found.</Text>}
            </View>
          }
          renderItem={({ item }) => <PosterCard item={item} width={cardW} />}
        />
      )}

      <AppHeader collapse={hdr}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips}>
          {SERIES_SECTIONS.map((sec) => (
            <ToggleChip key={sec.key} label={sec.label} active={tab === sec.key} onPress={() => setTab(sec.key)} />
          ))}
        </ScrollView>
      </AppHeader>
    </View>
  );
}

function MangaView() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [tab, setTab] = useState<MangaKey>('trending');
  const hdr = useCollapsibleHeader(CHIPS_H);

  const q = useQuery({
    queryKey: ['manga-home'],
    queryFn: mangaHome,
    staleTime: 15 * 60_000,
  });

  const cols = width >= 700 ? 5 : width >= 520 ? 4 : 3;
  const cardW = Math.floor((width - 32 - (cols - 1) * 10) / cols);
  const items = q.data ? q.data[tab] : [];

  return (
    <View style={s.root}>
      {q.isPending ? (
        <View style={{ padding: 16, paddingTop: hdr.height + 12, flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} width={cardW} height={cardW * 1.5} />
          ))}
        </View>
      ) : q.isError ? (
        <View style={{ flex: 1, paddingTop: hdr.height }}>
          <ErrorState message="Failed to load Manga. Please check your internet." onRetry={() => q.refetch()} />
        </View>
      ) : (
        <Animated.FlatList
          {...hdr.scrollProps}
          data={items}
          key={`manga-${cols}`}
          numColumns={cols}
          keyExtractor={(item) => String(item.id)}
          columnWrapperStyle={{ gap: 10 }}
          contentContainerStyle={{ padding: 16, paddingTop: hdr.height + 8, paddingBottom: insets.bottom + 84, gap: 14 }}
          refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} tintColor={colors.text} />}
          ListHeaderComponent={
            <View style={{ marginBottom: 4 }}>
              <SectionHeading title="Manga & Manhwa" subtitle="Read trending manga from AniList" />
              {!items.length && <Text style={{ color: colors.muted, marginTop: 12 }}>Nothing found.</Text>}
            </View>
          }
          renderItem={({ item }) => <AlCard media={item} width={cardW} />}
        />
      )}

      <AppHeader collapse={hdr}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips}>
          {MANGA_SECTIONS.map((sec) => (
            <ToggleChip key={sec.key} label={sec.label} active={tab === sec.key} onPress={() => setTab(sec.key)} />
          ))}
        </ScrollView>
      </AppHeader>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  chips: { paddingHorizontal: 16, paddingBottom: 8, gap: 8, alignItems: 'center' },
});
