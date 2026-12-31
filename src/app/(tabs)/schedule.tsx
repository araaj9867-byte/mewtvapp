import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Animated, RefreshControl, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppHeader, useCollapsibleHeader } from '@/components/app-header';
import { SectionHeading } from '@/components/bits';
import { ToggleChip } from '@/components/buttons';
import { PosterCard } from '@/components/cards';
import { ErrorState, Skeleton } from '@/components/states';
import { fetchReleases } from '@/lib/tmdb';
import { colors } from '@/theme';

const KINDS = [
  { key: 'upcoming', label: 'Upcoming Movies', title: 'Upcoming Movies', sub: 'Arriving soon in theaters' },
  { key: 'now_playing', label: 'In Theaters', title: 'Now Playing', sub: 'Latest cinema releases' },
  { key: 'tv_airing', label: 'TV On Air', title: 'TV Series Airing', sub: 'New episodes this week' },
] as const;

type ReleaseKind = (typeof KINDS)[number]['key'];

const CHIPS_H = 44;

export default function ReleasesScreen() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [kind, setKind] = useState<ReleaseKind>('upcoming');
  const hdr = useCollapsibleHeader(CHIPS_H);

  const q = useQuery({
    queryKey: ['releases', kind],
    queryFn: () => fetchReleases(kind),
    staleTime: 10 * 60_000,
  });

  const cols = width >= 700 ? 5 : width >= 520 ? 4 : 3;
  const cardW = Math.floor((width - 32 - (cols - 1) * 10) / cols);
  const meta = KINDS.find((k) => k.key === kind) || KINDS[0];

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
          <ErrorState message="Releases load nahi hue." onRetry={() => q.refetch()} />
        </View>
      ) : (
        <Animated.FlatList
          {...hdr.scrollProps}
          data={q.data ?? []}
          key={cols}
          numColumns={cols}
          keyExtractor={(item) => `${item.contentType}-${item.id}`}
          columnWrapperStyle={{ gap: 10 }}
          contentContainerStyle={{ padding: 16, paddingTop: hdr.height + 8, paddingBottom: insets.bottom + 84, gap: 14 }}
          refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} tintColor={colors.text} />}
          ListHeaderComponent={<SectionHeading title={meta.title} subtitle={meta.sub} />}
          renderItem={({ item }) => <PosterCard item={item} width={cardW} />}
        />
      )}

      <AppHeader collapse={hdr}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips}>
          {KINDS.map((k) => (
            <ToggleChip key={k.key} label={k.label} active={kind === k.key} onPress={() => setKind(k.key)} />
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
