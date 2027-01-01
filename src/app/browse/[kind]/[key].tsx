import { useInfiniteQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Animated, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppHeader, useCollapsibleHeader } from '@/components/app-header';
import { PillButton, ToggleChip } from '@/components/buttons';
import { LandscapeCard, PosterCard } from '@/components/cards';
import { posterGrid } from '@/components/endless-feed';
import { EmptyState, ErrorState, Skeleton } from '@/components/states';
import { THEME_SORTS, type Theme, type ThemeSort } from '@/lib/feed';
import { fetchTheme, findTheme } from '@/lib/themes';
import { colors, layout } from '@/theme';

/** "See all" of one section: every title of that kind, loading more while you scroll. */
export default function BrowseScreen() {
  const { kind, key } = useLocalSearchParams<{ kind: string; key: string }>();
  const theme = findTheme(kind, key);
  if (!theme)
    return (
      <View style={s.root}>
        <AppHeader back title="Browse" />
        <EmptyState fill icon={['film.stack', 'video_library']} title="This list doesn’t exist" action="Go to Home" onAction={() => router.navigate('/')} />
      </View>
    );
  return <ThemeList key={`${theme.kind}-${theme.key}`} theme={theme} />;
}

function ThemeList({ theme }: { theme: Theme }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { cols, cardW } = posterGrid(width);
  const hdr = useCollapsibleHeader(44);
  const [sort, setSort] = useState<ThemeSort>(theme.sort ?? 'popular');
  const q = useInfiniteQuery({
    queryKey: ['theme', theme.kind, theme.key, sort],
    queryFn: ({ pageParam }) => fetchTheme(theme, sort, pageParam),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.more ? last.page + 1 : undefined),
    staleTime: 30 * 60_000,
  });

  // A title can move to the next page while you scroll.
  const items = useMemo(() => [...new Map((q.data?.pages ?? []).flatMap((p) => p.items).map((m) => [m.id, m])).values()], [q.data]);
  const lead = sort === 'popular' ? items.find((m) => m.backdropUrl || m.bannerUrl) : undefined;
  const rest = lead ? items.filter((m) => m !== lead) : items;

  const pickSort = (next: ThemeSort) => {
    hdr.reset();
    setSort(next);
  };

  return (
    <View style={s.root}>
      {q.isPending ? (
        <View style={[s.wait, { paddingTop: hdr.height + 8 }]}>
          {Array.from({ length: cols * 3 }, (_, i) => (
            <Skeleton key={i} width={cardW} height={cardW * 1.5} />
          ))}
        </View>
      ) : q.isError && !items.length ? (
        <View style={{ flex: 1, paddingTop: hdr.height }}>
          <ErrorState onRetry={() => void q.refetch()} />
        </View>
      ) : (
        <Animated.FlatList
          {...hdr.scrollProps}
          key={`${sort}-${cols}`}
          data={rest}
          numColumns={cols}
          keyExtractor={(m) => m.id}
          renderItem={({ item }) => <PosterCard item={item} width={cardW} lines={1} sameType />}
          columnWrapperStyle={{ gap: layout.grid }}
          contentContainerStyle={{ paddingHorizontal: layout.gutter, paddingTop: hdr.height + 8, paddingBottom: insets.bottom + 24, gap: 16 }}
          ListHeaderComponent={lead ? <LandscapeCard item={lead} width={width - layout.gutter * 2} sameType /> : undefined}
          ListEmptyComponent={lead ? undefined : <EmptyState icon={['film.stack', 'video_library']} title="Nothing here right now" body="Try another order, or come back later." />}
          onEndReached={() => {
            if (q.hasNextPage && !q.isFetching && !q.isFetchNextPageError) void q.fetchNextPage();
          }}
          onEndReachedThreshold={1}
          showsVerticalScrollIndicator={false}
          ListFooterComponent={
            q.isFetchNextPageError ? (
              <PillButton label="Couldn’t load more. Try again" variant="glass" onPress={() => void q.fetchNextPage()} style={{ marginVertical: 16 }} />
            ) : q.hasNextPage ? (
              <ActivityIndicator color={colors.text} style={{ marginVertical: 24 }} />
            ) : undefined
          }
        />
      )}
      <AppHeader back collapse={hdr} title={theme.title} subtitle={theme.subtitle}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.sorts}>
          {THEME_SORTS.map((o) => (
            <ToggleChip key={o.key} label={o.label} active={o.key === sort} onPress={() => pickSort(o.key)} />
          ))}
        </ScrollView>
      </AppHeader>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  wait: { flexDirection: 'row', flexWrap: 'wrap', gap: layout.grid, paddingHorizontal: layout.gutter },
  sorts: { paddingHorizontal: layout.gutter, paddingBottom: 8, gap: 8, alignItems: 'center' },
});
