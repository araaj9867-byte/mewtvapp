import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, FlatList, Keyboard, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AlCard } from '@/components/al-cards';
import { RoundButton } from '@/components/app-header';
import { SectionHeading } from '@/components/bits';
import { ToggleChip } from '@/components/buttons';
import { PosterCard } from '@/components/cards';
import { posterGrid } from '@/components/endless-feed';
import { Icon } from '@/components/icon';
import { goBack } from '@/components/site';
import { EmptyState, ErrorState, Skeleton } from '@/components/states';
import { mangaHome, mangaSearch, type AlMedia } from '@/lib/anilist';
import { api } from '@/lib/api';
import { usePageBottom } from '@/lib/insets';
import { setAppMode, useAppMode } from '@/lib/mode';
import { clearSearches, forgetSearch, rememberSearch, useSearches } from '@/lib/searches';
import { fetchMoviesTop } from '@/lib/tmdb-themes';
import type { MediaItem } from '@/lib/types';
import { colors, layout, radius } from '@/theme';

type Side = 'movies' | 'anime' | 'manga';
type Hit = { id: string; item: MediaItem } | { id: string; manga: AlMedia };

const SIDES: { key: Side; label: string; hint: string }[] = [
  { key: 'movies', label: 'Movies & series', hint: 'Search movies and series' },
  { key: 'anime', label: 'Anime', hint: 'Search anime' },
  { key: 'manga', label: 'Manga', hint: 'Search manga' },
];

const toHits = (items: MediaItem[]): Hit[] => items.map((item) => ({ id: item.id, item }));
const mangaHits = (list: AlMedia[]): Hit[] => list.map((manga) => ({ id: String(manga.id), manga }));

async function find(side: Side, q: string, page: number): Promise<{ hits: Hit[]; next?: number }> {
  if (side === 'manga') return { hits: mangaHits(await mangaSearch(q)) };
  const r = await api.search(q, undefined, page);
  return { hits: toHits(r.results), next: r.page && r.totalPages && r.page < r.totalPages ? r.page + 1 : undefined };
}

/** What people watch now. The same requests as the first tab and the Manga tab, so it is usually there already. */
function usePopular(side: Side): Hit[] {
  const movies = useQuery({ queryKey: ['movies-top'], queryFn: fetchMoviesTop, staleTime: 30 * 60_000, enabled: side === 'movies' });
  const anime = useQuery({ queryKey: ['home', 'anime'], queryFn: api.home, enabled: side === 'anime' });
  const manga = useQuery({ queryKey: ['manga-home'], queryFn: mangaHome, staleTime: 15 * 60_000, enabled: side === 'manga' });
  return useMemo(() => {
    if (side === 'manga') return mangaHits(manga.data?.trending ?? []).slice(0, 9);
    return toHits((side === 'anime' ? anime.data?.trending : movies.data?.top10) ?? []).slice(0, 9);
  }, [side, movies.data, anime.data, manga.data]);
}

export default function SearchScreen() {
  const insets = useSafeAreaInsets();
  const pageBottom = usePageBottom();
  const { width } = useWindowDimensions();
  const { cols, cardW } = posterGrid(width);
  const params = useLocalSearchParams<{ q?: string }>();
  const start = params.q ?? '';
  const mode = useAppMode();
  const [manga, setManga] = useState(false);
  const side: Side = manga ? 'manga' : mode;
  const [text, setText] = useState(start);
  const [query, setQuery] = useState(start);
  const input = useRef<ComponentRef<typeof TextInput>>(null);

  // The keyboard opens once the page has arrived; during the transition Android often ignores it.
  useEffect(() => {
    if (start) return;
    const t = setTimeout(() => input.current?.focus(), 220);
    return () => clearTimeout(t);
  }, [start]);

  // Wait for a pause in typing, so not every letter asks the server.
  useEffect(() => {
    const t = setTimeout(() => setQuery(text.trim()), 320);
    return () => clearTimeout(t);
  }, [text]);

  const on = query.length >= 2;
  const q = useInfiniteQuery({
    queryKey: ['search', side, query],
    queryFn: ({ pageParam }) => find(side, query, pageParam),
    initialPageParam: 1,
    getNextPageParam: (last) => last.next,
    enabled: on,
    // While the next word loads, the last results stay, but never those of the other side.
    placeholderData: (old, oldQuery) => (oldQuery?.queryKey[1] === side ? old : undefined),
  });
  const hits = useMemo(() => (on ? [...new Map((q.data?.pages ?? []).flatMap((p) => p.hits).map((h) => [h.id, h])).values()] : []), [q.data, on]);

  // A search is worth remembering when it found something and you leave for a title, or go back.
  const found = on && hits.length > 0 && !q.isPlaceholderData ? query : '';
  const last = useRef(found);
  useEffect(() => {
    last.current = found;
  }, [found]);
  useFocusEffect(useCallback(() => () => rememberSearch(last.current), []));

  const choose = (next: Side) => {
    setManga(next === 'manga');
    if (next !== 'manga') setAppMode(next);
  };
  const search = (word: string) => {
    Keyboard.dismiss();
    setText(word);
    setQuery(word.trim());
  };
  const clear = () => {
    setText('');
    setQuery('');
    input.current?.focus();
  };
  const now = SIDES.find((x) => x.key === side)!;
  const other = SIDES.find((x) => x.key === (side === 'movies' ? 'anime' : 'movies'))!;

  return (
    <View style={s.root}>
      <View style={{ paddingTop: insets.top }}>
        <View style={s.top}>
          <RoundButton onPress={goBack} label="Go back" icon={<Icon ios="chevron.left" md="arrow_back" size={20} />} />
          <View style={s.box}>
            <Icon ios="magnifyingglass" md="search" size={19} color={colors.muted} />
            <TextInput
              ref={input}
              value={text}
              onChangeText={setText}
              onSubmitEditing={() => setQuery(text.trim())}
              placeholder={now.hint}
              placeholderTextColor={colors.muted}
              selectionColor={colors.text}
              style={s.input}
              autoCorrect={false}
              autoCapitalize="none"
              returnKeyType="search"
              maxFontSizeMultiplier={1.3}
              accessibilityLabel={now.hint}
            />
            {on && q.isFetching && !q.isFetchingNextPage ? (
              <ActivityIndicator size="small" color={colors.text} />
            ) : text ? (
              <Pressable onPress={clear} hitSlop={12} accessibilityRole="button" accessibilityLabel="Clear search">
                <Icon ios="xmark.circle.fill" md="close" size={19} color={colors.muted} />
              </Pressable>
            ) : null}
          </View>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={s.sides}>
          {SIDES.map((x) => (
            <ToggleChip key={x.key} label={x.label} active={x.key === side} onPress={() => choose(x.key)} />
          ))}
        </ScrollView>
      </View>

      {!on ? (
        <Start side={side} cardW={cardW} bottom={pageBottom} onPick={search} />
      ) : q.isPending ? (
        <View style={s.wait}>
          {Array.from({ length: cols * 3 }, (_, i) => (
            <Skeleton key={i} width={cardW} height={cardW * 1.5} />
          ))}
        </View>
      ) : q.isError && !hits.length ? (
        <ErrorState onRetry={() => void q.refetch()} />
      ) : !hits.length ? (
        <EmptyState
          fill
          icon={['magnifyingglass', 'search_off']}
          title={`No results for “${query}”`}
          body="Check the spelling, or try a shorter name."
          action={`Look in ${other.label}`}
          onAction={() => choose(other.key)}
        />
      ) : (
        <FlatList
          key={`${side}-${cols}`}
          data={hits}
          numColumns={cols}
          keyExtractor={(h) => h.id}
          renderItem={({ item }) => <HitCard hit={item} width={cardW} />}
          columnWrapperStyle={{ gap: layout.grid }}
          contentContainerStyle={{ paddingHorizontal: layout.gutter, paddingTop: 8, paddingBottom: pageBottom + 24, gap: 16 }}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
          onEndReached={() => {
            if (q.hasNextPage && !q.isFetching && !q.isError) void q.fetchNextPage();
          }}
          onEndReachedThreshold={0.6}
          ListFooterComponent={q.isFetchingNextPage ? <ActivityIndicator color={colors.text} style={{ marginVertical: 20 }} /> : undefined}
        />
      )}
    </View>
  );
}

const HitCard = ({ hit, width }: { hit: Hit; width: number }) => ('manga' in hit ? <AlCard media={hit.manga} width={width} /> : <PosterCard item={hit.item} width={width} />);

/** Before anything is typed: your last searches, and what is popular. */
function Start({ side, cardW, bottom, onPick }: { side: Side; cardW: number; bottom: number; onPick: (q: string) => void }) {
  const recent = useSearches();
  const popular = usePopular(side);
  return (
    <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingTop: 14, paddingBottom: bottom + 24, gap: 30 }}>
      {recent.length > 0 && (
        <View>
          <View style={s.recentHead}>
            <Text style={s.recentTitle} accessibilityRole="header">
              Recent searches
            </Text>
            <Pressable onPress={clearSearches} hitSlop={12} accessibilityRole="button" accessibilityLabel="Clear recent searches">
              <Text style={s.clear}>Clear</Text>
            </Pressable>
          </View>
          {recent.map((r) => (
            <View key={r} style={s.recent}>
              <Pressable onPress={() => onPick(r)} style={({ pressed }) => [s.recentMain, pressed && { opacity: 0.6 }]} accessibilityRole="button" accessibilityLabel={`Search ${r}`}>
                <Icon ios="clock.arrow.circlepath" md="history" size={19} color={colors.muted} />
                <Text style={s.recentText} numberOfLines={1}>
                  {r}
                </Text>
              </Pressable>
              <Pressable onPress={() => forgetSearch(r)} hitSlop={4} style={s.remove} accessibilityRole="button" accessibilityLabel={`Remove ${r}`}>
                <Icon ios="xmark" md="close" size={17} color={colors.muted} />
              </Pressable>
            </View>
          ))}
        </View>
      )}
      {popular.length > 0 && (
        <View>
          <SectionHeading title="Popular right now" />
          <View style={s.popular}>
            {popular.map((h) => (
              <HitCard key={h.id} hit={h} width={cardW} />
            ))}
          </View>
        </View>
      )}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  top: { height: 62, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: layout.gutter },
  box: { flex: 1, height: 46, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: colors.card },
  input: { flex: 1, minWidth: 0, height: '100%', padding: 0, fontSize: 16, color: colors.text, outlineWidth: 0 },
  sides: { paddingHorizontal: layout.gutter, paddingBottom: 8, gap: 8 },
  wait: { flexDirection: 'row', flexWrap: 'wrap', gap: layout.grid, paddingHorizontal: layout.gutter, paddingTop: 8 },
  recentHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: layout.gutter, marginBottom: 4 },
  recentTitle: { fontSize: 15, color: colors.textDim },
  clear: { fontSize: 13.5, fontWeight: '500', color: colors.textDim },
  recent: { flexDirection: 'row', alignItems: 'center', paddingLeft: layout.gutter, paddingRight: 6 },
  recentMain: { flex: 1, height: 46, flexDirection: 'row', alignItems: 'center', gap: 12 },
  recentText: { flex: 1, fontSize: 15.5, color: colors.text },
  remove: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  popular: { flexDirection: 'row', flexWrap: 'wrap', columnGap: layout.grid, rowGap: 16, paddingHorizontal: layout.gutter },
});
