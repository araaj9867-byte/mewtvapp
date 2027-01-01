import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Animated, Pressable, ScrollView, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AlRow } from '@/components/al-cards';
import { api } from '@/lib/api';
import { coverOf, exploreAnime } from '@/lib/anilist';
import { useAppMode } from '@/lib/mode';
import { colors, layout, radius } from '@/theme';
import { AppHeader, useCollapsibleHeader } from '@/components/app-header';
import { SectionHeading } from '@/components/bits';
import { GenreGrid } from '@/components/genre-grid';
import { ToggleChip } from '@/components/buttons';
import { PosterCard } from '@/components/cards';
import { Icon } from '@/components/icon';
import { Rail } from '@/components/rails';
import { EmptyState, ErrorState, Skeleton } from '@/components/states';

const GENRES_MOVIES = ['Action', 'Romance', 'Comedy', 'Thriller', 'Horror', 'Sci-Fi', 'Crime', 'Mystery', 'Drama', 'Animation'];
const GENRES_ANIME = ['Action', 'Romance', 'Comedy', 'Fantasy', 'Horror', 'Sci-Fi', 'Sports', 'Mystery', 'Isekai', 'Slice of Life'];

export default function ExploreScreen() {
  const mode = useAppMode();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const params = useLocalSearchParams<{ q?: string }>();
  const [text, setText] = useState(params.q ?? '');
  const [query, setQuery] = useState(params.q ?? '');
  const [lastParam, setLastParam] = useState(params.q);
  const hdr = useCollapsibleHeader(CONTROLS_H);

  // A genre chip elsewhere opens this tab with ?q= — adopt it during render.
  if (params.q !== lastParam) {
    setLastParam(params.q);
    setText(params.q ?? '');
    setQuery(params.q ?? '');
  }

  // Debounce typing so we don't hit the server on every key.
  useEffect(() => {
    const t = setTimeout(() => setQuery(text.trim()), 350);
    return () => clearTimeout(t);
  }, [text]);

  const enabled = query.length >= 2;
  const search = useInfiniteQuery({
    queryKey: ['search', mode, query],
    queryFn: ({ pageParam }) => api.search(query, undefined, pageParam),
    initialPageParam: 1,
    getNextPageParam: (last) =>
      last.page && last.totalPages && last.page < last.totalPages ? last.page + 1 : undefined,
    enabled,
  });

  // Browse and results are different lists: bring the header back on switch.
  const { reset } = hdr;
  useEffect(() => reset(), [enabled, reset]);

  const cols = width >= 700 ? 5 : width >= 520 ? 4 : 3;
  const cardW = Math.floor((width - 32 - (cols - 1) * 10) / cols);
  const results = enabled
    ? (search.data?.pages.flatMap((p) => p.results) ?? []).filter(
        (it, idx, arr) => arr.findIndex((x) => x.id === it.id) === idx
      )
    : [];

  return (
    <View style={s.root}>
      {!enabled ? (
        <Browse onGenre={setText} bottom={insets.bottom} hdr={hdr} cols={cols} cardW={cardW} />
      ) : search.isError ? (
        <View style={{ flex: 1, paddingTop: hdr.height }}>
          <ErrorState onRetry={() => search.refetch()} />
        </View>
      ) : !results.length && !search.isFetching ? (
        <View style={{ flex: 1, paddingTop: hdr.height }}>
          <EmptyState
            fill
            icon={['magnifyingglass', 'search_off']}
            title={`No results for “${query}”`}
            body="Check the spelling, or try a shorter name or a genre."
            action="Clear search"
            onAction={() => setText('')}
          />
        </View>
      ) : (
        <Animated.FlatList
          {...hdr.scrollProps}
          key={cols}
          data={results}
          numColumns={cols}
          keyExtractor={(it, i) => `${it.id}-${i}`}
          keyboardDismissMode="on-drag"
          onEndReached={() => {
            if (search.hasNextPage && !search.isFetchingNextPage) void search.fetchNextPage();
          }}
          onEndReachedThreshold={0.4}
          ListFooterComponent={
            search.isFetchingNextPage ? (
              <View style={{ paddingVertical: 20, alignItems: 'center' }}>
                <ActivityIndicator size="small" color={colors.text} />
              </View>
            ) : undefined
          }
          contentContainerStyle={{ paddingHorizontal: 16, paddingTop: hdr.height + 4, paddingBottom: insets.bottom + 40, gap: 16 }}
          columnWrapperStyle={{ gap: 10 }}
          renderItem={({ item }) => <PosterCard item={item} width={cardW} />}
        />
      )}
      <AppHeader collapse={hdr}>
        <View style={s.inputWrap}>
          <Icon ios="magnifyingglass" md="search" size={18} color={colors.muted} />
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder={mode === 'anime' ? 'Search anime, genres…' : 'Search movies, TV shows, genres…'}
            placeholderTextColor={colors.muted}
            style={s.input}
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType="search"
            onSubmitEditing={() => setQuery(text.trim())}
          />
          {search.isFetching && <ActivityIndicator size="small" color={colors.text} />}
          {!!text && !search.isFetching && (
            <Pressable onPress={() => setText('')} hitSlop={10} accessibilityLabel="Clear search">
              <Icon ios="xmark.circle.fill" md="close" size={18} color={colors.muted} />
            </Pressable>
          )}
        </View>
        {/* While browsing, the genre tiles do this job. */}
        {enabled ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.quick} keyboardShouldPersistTaps="handled">
            {(mode === 'anime' ? GENRES_ANIME : GENRES_MOVIES).map((g) => (
              <ToggleChip key={g} label={g} active={query.toLowerCase() === g.toLowerCase()} onPress={() => setText(query.toLowerCase() === g.toLowerCase() ? '' : g)} />
            ))}
          </ScrollView>
        ) : (
          <View style={{ height: 12 }} />
        )}
      </AppHeader>
    </View>
  );
}

/** Shown before the user types: genre tiles, TMDB or AniList lists, and infinite discovery grid. */
function Browse({
  onGenre,
  bottom,
  hdr,
  cols,
  cardW,
}: {
  onGenre: (g: string) => void;
  bottom: number;
  hdr: ReturnType<typeof useCollapsibleHeader>;
  cols: number;
  cardW: number;
}) {
  const mode = useAppMode();
  const isAnime = mode === 'anime';
  const moviesQ = useQuery({ queryKey: ['explore-home', 'movies'], queryFn: api.home, enabled: !isAnime, staleTime: 10 * 60_000 });
  const animeQ = useQuery({ queryKey: ['explore-home', 'anime'], queryFn: exploreAnime, enabled: isAnime, staleTime: 30 * 60_000 });
  const feedQ = useInfiniteQuery({
    queryKey: ['explore-feed', mode],
    queryFn: ({ pageParam }) => api.search('', undefined, pageParam),
    initialPageParam: 1,
    getNextPageParam: (last) =>
      last.page && last.totalPages && last.page < last.totalPages ? last.page + 1 : undefined,
    enabled: !isAnime,
  });
  const isPending = isAnime ? animeQ.isPending : moviesQ.isPending;
  const isError = isAnime ? animeQ.isError : moviesQ.isError;
  const refetch = isAnime ? animeQ.refetch : moviesQ.refetch;
  const genres = isAnime ? GENRES_ANIME : GENRES_MOVIES;
  const feedItems = !isAnime
    ? (feedQ.data?.pages.flatMap((p) => p.results) ?? []).filter(
        (it, idx, arr) => arr.findIndex((x) => x.id === it.id) === idx
      )
    : [];

  const art = isAnime
    ? [...(animeQ.data?.top ?? []), ...(animeQ.data?.movies ?? []), ...(animeQ.data?.seasonal ?? [])].map((m) => ({ genres: m.genres, art: m.bannerImage || coverOf(m) }))
    : (moviesQ.data?.rows ?? []).flatMap((r) => r.items).map((m) => ({ genres: m.genres, art: m.backdropUrl || m.posterUrl }));

  const header = (
    <View style={{ marginHorizontal: -16, marginBottom: 14 }}>
      <SectionHeading title="Browse by Genre" />
      <GenreGrid genres={genres} pool={art} onPick={onGenre} />

      {isPending ? (
        <View style={{ padding: 16, gap: 14, marginTop: 24 }}>
          <Skeleton width={180} height={20} radius={6} />
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <Skeleton width={136} height={204} />
            <Skeleton width={136} height={204} />
            <Skeleton width={136} height={204} />
          </View>
        </View>
      ) : isError ? (
        <ErrorState message="Failed to load lists. Please check your internet." onRetry={() => { refetch(); }} />
      ) : isAnime && animeQ.data ? (
        <>
          <AlRow title={`Popular in ${animeQ.data.season}`} subtitle="This season's most watched" items={animeQ.data.seasonal} />
          <AlRow title="Top Rated of All Time" subtitle="Highest scored on AniList" items={animeQ.data.top} />
          <AlRow title="Coming Soon" subtitle="Most anticipated upcoming anime" items={animeQ.data.upcoming} />
          <AlRow title="Popular Movies" subtitle="Feature-length anime films" items={animeQ.data.movies} />
        </>
      ) : moviesQ.data ? (
        <>
          {moviesQ.data.rows.map((row) => (
            <Rail key={row.key} title={row.title} items={row.items} layout={row.layout} />
          ))}
          {feedItems.length > 0 && (
            <View style={{ marginTop: layout.section }}>
              <SectionHeading title="More to Explore" />
            </View>
          )}
        </>
      ) : null}
    </View>
  );

  return (
    <Animated.FlatList
      {...hdr.scrollProps}
      key={`browse-${cols}-${mode}`}
      data={feedItems}
      numColumns={cols}
      keyExtractor={(it, i) => `feed-${it.id}-${i}`}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      ListHeaderComponent={header}
      onEndReached={() => {
        if (!isAnime && feedQ.hasNextPage && !feedQ.isFetchingNextPage) void feedQ.fetchNextPage();
      }}
      onEndReachedThreshold={0.4}
      ListFooterComponent={
        feedQ.isFetchingNextPage ? (
          <View style={{ paddingVertical: 20, alignItems: 'center' }}>
            <ActivityIndicator size="small" color={colors.text} />
          </View>
        ) : undefined
      }
      contentContainerStyle={{ paddingHorizontal: 16, paddingTop: hdr.height + 4, paddingBottom: bottom + 40, gap: 16 }}
      columnWrapperStyle={{ gap: 10 }}
      renderItem={({ item }) => <PosterCard item={item} width={cardW} />}
    />
  );
}

const CONTROLS_H = 60; // search box

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  inputWrap: {
    marginHorizontal: 16,
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderStrong,
  },
  input: { flex: 1, color: colors.text, fontSize: 15, height: '100%' },
  quick: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 10, gap: 8 },
});
