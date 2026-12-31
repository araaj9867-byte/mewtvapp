import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Animated, RefreshControl, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppHeader, useCollapsibleHeader } from '@/components/app-header';
import { SectionHeading } from '@/components/bits';
import { ToggleChip } from '@/components/buttons';
import { PosterCard } from '@/components/cards';
import { ErrorState, Skeleton } from '@/components/states';
import { fetchSeriesPage } from '@/lib/tmdb';
import { colors } from '@/theme';

const SECTIONS = [
  { key: 'trending', label: 'Trending' },
  { key: 'airing', label: 'On The Air' },
  { key: 'topRated', label: 'Top Rated' },
  { key: 'comedy', label: 'Comedy' },
] as const;

type SectionKey = (typeof SECTIONS)[number]['key'];

const CHIPS_H = 44;

export default function SeriesScreen() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [tab, setTab] = useState<SectionKey>('trending');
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
          <ErrorState message="TV Series load nahi hue." onRetry={() => q.refetch()} />
        </View>
      ) : (
        <Animated.FlatList
          {...hdr.scrollProps}
          data={items}
          key={cols}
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
          {SECTIONS.map((sec) => (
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
