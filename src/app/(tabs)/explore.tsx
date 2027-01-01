import { useInfiniteQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Animated, StyleSheet, useWindowDimensions, View } from 'react-native';
import { AppHeader, RandomButton, RoundButton, useCollapsibleHeader } from '@/components/app-header';
import { SectionHeading } from '@/components/bits';
import { PillButton } from '@/components/buttons';
import { PosterCard } from '@/components/cards';
import { posterGrid } from '@/components/endless-feed';
import { Icon } from '@/components/icon';
import { UnderlineTabs } from '@/components/library-parts';
import { ShelfView } from '@/components/shelves';
import { Skeleton } from '@/components/states';
import { SHELVES } from '@/lib/browse';
import type { ThemeKind } from '@/lib/feed';
import { usePageBottom } from '@/lib/insets';
import { setAppMode, useAppMode } from '@/lib/mode';
import { fetchTheme, findTheme } from '@/lib/themes';
import { colors, layout } from '@/theme';

const KINDS: { key: ThemeKind; label: string }[] = [
  { key: 'movies', label: 'Movies' },
  { key: 'series', label: 'Series' },
  { key: 'anime', label: 'Anime' },
];
const ALL_TITLE: Record<ThemeKind, string> = { movies: 'All movies', series: 'All series', anime: 'All anime' };

/** The Browse tab: every kind of film, series and anime in one place, and the way to search. */
export default function BrowseScreen() {
  const mode = useAppMode();
  const { width } = useWindowDimensions();
  const [side, setSide] = useState<'movies' | 'series'>('movies');
  const kind: ThemeKind = mode === 'anime' ? 'anime' : side;
  const hdr = useCollapsibleHeader(44);

  const { reset } = hdr;
  useEffect(() => reset(), [kind, reset]);

  const pick = (next: ThemeKind) => {
    if (next !== 'anime') setSide(next);
    setAppMode(next === 'anime' ? 'anime' : 'movies');
  };
  const compact = width < 410;

  return (
    <View style={s.root}>
      <KindPage key={kind} kind={kind} hdr={hdr} />
      <AppHeader
        collapse={hdr}
        title="Browse"
        actions={
          <>
            <RoundButton compact={compact} onPress={() => router.push('/search')} label="Search" icon={<Icon ios="magnifyingglass" md="search" size={compact ? 19 : 21} />} />
            <RandomButton compact={compact} />
          </>
        }>
        <UnderlineTabs tabs={KINDS} value={kind} onChange={pick} together />
      </AppHeader>
    </View>
  );
}

/** The shelves of one kind, and under them everything there is, loading more while you scroll. */
function KindPage({ kind, hdr }: { kind: ThemeKind; hdr: ReturnType<typeof useCollapsibleHeader> }) {
  const pageBottom = usePageBottom();
  const { width } = useWindowDimensions();
  const { cols, cardW } = posterGrid(width);
  const q = useInfiniteQuery({
    queryKey: ['theme', kind, 'all', 'popular'],
    queryFn: ({ pageParam }) => fetchTheme(findTheme(kind, 'all')!, 'popular', pageParam),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.more ? last.page + 1 : undefined),
    staleTime: 30 * 60_000,
  });
  const items = useMemo(() => [...new Map((q.data?.pages ?? []).flatMap((p) => p.items).map((m) => [m.id, m])).values()], [q.data]);

  return (
    <Animated.FlatList
      {...hdr.scrollProps}
      key={cols}
      data={items}
      numColumns={cols}
      keyExtractor={(m) => m.id}
      renderItem={({ item }) => <PosterCard item={item} width={cardW} lines={1} sameType />}
      columnWrapperStyle={{ gap: layout.grid }}
      contentContainerStyle={{ paddingHorizontal: layout.gutter, paddingTop: hdr.height + 18, paddingBottom: pageBottom + 24, gap: 16 }}
      initialNumToRender={2}
      maxToRenderPerBatch={3}
      windowSize={7}
      showsVerticalScrollIndicator={false}
      ListHeaderComponent={
        <View style={s.shelves}>
          {SHELVES[kind].map((shelf) => (
            <ShelfView key={shelf.title} shelf={shelf} />
          ))}
          <SectionHeading title={ALL_TITLE[kind]} onMore={() => router.push({ pathname: '/browse/[kind]/[key]', params: { kind, key: 'all' } })} />
        </View>
      }
      onEndReached={() => {
        if (q.hasNextPage && !q.isFetching && !q.isError) void q.fetchNextPage();
      }}
      onEndReachedThreshold={1}
      ListFooterComponent={
        q.isPending ? (
          <View style={{ flexDirection: 'row', gap: layout.grid }}>
            {Array.from({ length: cols }, (_, i) => (
              <Skeleton key={i} width={cardW} height={cardW * 1.5} />
            ))}
          </View>
        ) : q.isError ? (
          <PillButton label="Couldn’t load more. Try again" variant="glass" onPress={() => void (items.length ? q.fetchNextPage() : q.refetch())} style={{ marginVertical: 16 }} />
        ) : q.hasNextPage ? (
          <ActivityIndicator color={colors.text} style={{ marginVertical: 24 }} />
        ) : undefined
      }
    />
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  shelves: { marginHorizontal: -layout.gutter, gap: layout.section, marginBottom: -14 },
});
