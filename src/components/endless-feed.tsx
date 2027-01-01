import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { memo, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Animated, FlatList, Platform, RefreshControl, ScrollView, StyleSheet, Text, useWindowDimensions, View, type FlatListProps } from 'react-native';
import { usePageBottom } from '@/lib/insets';
import { fetchAnimeSimilar } from '@/lib/anime-themes';
import { todaySeed, type Feed, type FeedPage, type Section, type Theme } from '@/lib/feed';
import { useHistory } from '@/lib/history';
import { fetchTmdbSimilar } from '@/lib/tmdb-themes';
import type { MediaItem } from '@/lib/types';
import { colors, layout, radius } from '@/theme';
import { AppHeader, useCollapsibleHeader } from './app-header';
import { SectionHeading } from './bits';
import { PillButton, ToggleChip } from './buttons';
import { LandscapeCard, openDetail, PosterCard } from './cards';
import { ContinueCard } from './continue-row';
import { FeaturedPanel, FeaturedRow } from './featured';
import { GenreGrid } from './genre-grid';
import { Icon } from './icon';
import { Rail } from './rails';
import { ErrorState, Skeleton } from './states';
import { Tap } from './tap';
import { TitleList } from './title-list';

/** How a section looks. Pages mix these, so scrolling never feels like one long list of the same row. */
export type Look = 'poster' | 'landscape' | 'mosaic' | 'feature' | 'carousel' | 'list';

type Row =
  | { type: 'section'; key: string; section: Section; items: MediaItem[]; look: Look }
  | { type: 'genres'; key: string; pool: MediaItem[] }
  | { type: 'pick'; key: string; items: MediaItem[] }
  | { type: 'heading'; key: string }
  | { type: 'grid'; key: string; items: MediaItem[] }
  | { type: 'wide'; key: string; item: MediaItem };

type OnViewable = NonNullable<FlatListProps<Row>['onViewableItemsChanged']>;

export const openTheme = ({ kind, key }: Pick<Theme, 'kind' | 'key'>) => router.push({ pathname: '/browse/[kind]/[key]', params: { kind, key } });

/** TMDB counts films and series separately: film 1399 is not series 1399. */
const idOf = (m: Pick<MediaItem, 'id' | 'contentType' | 'anilistId'>) => (m.anilistId ? m.id : `${m.contentType}-${m.id}`);

/** Poster columns for this screen width, and the width of one. */
export function posterGrid(width: number) {
  const cols = width >= 700 ? 5 : width >= 520 ? 4 : 3;
  return { cols, cardW: Math.floor((width - layout.gutter * 2 - (cols - 1) * layout.grid) / cols) };
}

/** Pages → rows. A title is shown once; what is already on top of the page is left out. */
function buildRows(pages: FeedPage[], lead: Section[], shown: MediaItem[], looks: readonly Look[], cols: number, genresAt: number, pickAt: number): Row[] {
  const seen = new Set(shown.map(idOf));
  const fresh = (items: MediaItem[]) => items.filter((m) => !seen.has(idOf(m)) && !!seen.add(idOf(m)));
  const rows: Row[] = [];
  const pool: MediaItem[] = [...shown];
  let n = 0;
  for (const section of [...lead, ...pages.flatMap((p) => p.sections)]) {
    if (section.items.filter((m) => !seen.has(idOf(m))).length < 6) continue;
    const items = fresh(section.items);
    pool.push(...items);
    rows.push({ type: 'section', key: section.key, section, items, look: looks[n % looks.length] });
    n += 1;
    if (n === genresAt) rows.push({ type: 'genres', key: 'genres', pool: [...pool].reverse() });
    if (n === pickAt) rows.push({ type: 'pick', key: 'pick', items: pool.filter((m) => m.rating >= 7.5).slice(shown.length ? 3 : 0) });
  }
  const rest = fresh(pages.flatMap((p) => p.rest));
  if (rest.length) rows.push({ type: 'heading', key: 'heading' });
  // Four rows of posters, then one wide picture, and so on. Half-filled rows wait for the next page.
  for (let i = 0, r = 0; i < rest.length; r++) {
    if (r % 5 === 4) {
      rows.push({ type: 'wide', key: `w${idOf(rest[i])}`, item: rest[i] });
      i += 1;
    } else {
      const items = rest.slice(i, i + cols);
      if (items.length < cols) break;
      rows.push({ type: 'grid', key: `g${idOf(items[0])}`, items });
      i += cols;
    }
  }
  return rows;
}

const NONE: Section[] = [];

/**
 * A page without an end: your own top part (`children`), then themed sections,
 * then every other title. Used by Home (films and anime) and Series.
 */
export function EndlessFeed({
  feed: source,
  chips,
  looks,
  top,
  shown,
  lead = NONE,
  genres,
  genresAt = 0,
  pickAt = 3,
  word,
  children,
}: {
  feed: Feed;
  chips: Theme[];
  looks: readonly Look[];
  /** State of the data for the top part. */
  top: { isPending: boolean; isError: boolean; isRefetching: boolean; refetch: () => unknown };
  /** Titles in the top part, so they don't come back further down. */
  shown: MediaItem[];
  /** Sections that come before the themed ones. */
  lead?: Section[];
  /** Genre tiles after section number `genresAt`; each needs a chip with the same label. */
  genres?: readonly string[];
  genresAt?: number;
  pickAt?: number;
  /** "series", "film", "anime": used in the texts. */
  word: { one: string; many: string };
  children: ReactNode;
}) {
  const pageBottom = usePageBottom();
  const { width } = useWindowDimensions();
  const { cols, cardW } = posterGrid(width);
  const hdr = useCollapsibleHeader(CHIPS_H);
  const list = useRef<FlatList<Row>>(null);
  const [seed, setSeed] = useState(todaySeed);
  const [deep, setDeep] = useState(false);

  const feed = useInfiniteQuery({
    queryKey: ['feed', source.id, seed],
    queryFn: ({ pageParam }) => source.load(seed, pageParam),
    initialPageParam: 1,
    getNextPageParam: (last) => last.next,
    placeholderData: keepPreviousData,
    staleTime: Infinity, // going stale would load every page again, one after the other
  });

  const pages = feed.data?.pages;
  const rows = useMemo(() => buildRows(pages ?? [], lead, shown, looks, cols, genresAt, pickAt), [pages, lead, shown, looks, cols, genresAt, pickAt]);

  const { hasNextPage, isFetching, isFetchNextPageError, fetchNextPage } = feed;
  const loadMore = () => {
    if (hasNextPage && !isFetching && !isFetchNextPageError) void fetchNextPage();
  };

  // A page can hold only titles that are already here. The list then doesn't grow
  // and would not ask again by itself.
  const lastRows = useRef({ pages: 0, rows: 0 });
  const pageCount = pages?.length ?? 0;
  useEffect(() => {
    const prev = lastRows.current;
    if (pageCount === prev.pages) return;
    lastRows.current = { pages: pageCount, rows: rows.length };
    if (pageCount > prev.pages && prev.pages > 0 && rows.length <= prev.rows && hasNextPage) void fetchNextPage();
  }, [pageCount, rows.length, hasNextPage, fetchNextPage]);

  const onViewable = useCallback<OnViewable>(({ viewableItems }) => {
    const first = viewableItems[0]?.index;
    if (first != null) setDeep(first >= 3);
  }, []);

  const refresh = () => {
    void top.refetch();
    setSeed((n) => n + 1);
  };

  return (
    <View style={s.root}>
      {top.isPending ? (
        <FeedSkeleton top={hdr.height} />
      ) : top.isError ? (
        <View style={{ flex: 1, paddingTop: hdr.height }}>
          <ErrorState onRetry={() => void top.refetch()} />
        </View>
      ) : (
        <Animated.FlatList
          {...hdr.scrollProps}
          ref={list}
          data={rows}
          keyExtractor={(r) => r.key}
          renderItem={({ item }) => <FeedRow row={item} width={width} cardW={cardW} word={word} genres={genres} chips={chips} />}
          ListHeaderComponent={<>{children}</>}
          ListFooterComponent={
            <View style={s.footer}>
              {isFetchNextPageError || feed.isError ? (
                <>
                  <Text style={s.footerText}>Couldn’t load more.</Text>
                  <PillButton label="Try again" variant="glass" onPress={() => void (feed.isError && !pages ? feed.refetch() : fetchNextPage())} style={{ height: 44 }} />
                </>
              ) : hasNextPage || feed.isPending ? (
                <ActivityIndicator color={colors.text} />
              ) : (
                <Text style={s.footerText}>You’ve reached the end.</Text>
              )}
            </View>
          }
          onEndReached={loadMore}
          onEndReachedThreshold={1.5}
          onViewableItemsChanged={onViewable}
          // Small batches: a few rows at once would stop the scrolling.
          initialNumToRender={2}
          maxToRenderPerBatch={2}
          windowSize={7}
          removeClippedSubviews={Platform.OS === 'android'}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingTop: hdr.height, paddingBottom: pageBottom + 24 }}
          refreshControl={<RefreshControl refreshing={top.isRefetching || feed.isPlaceholderData} onRefresh={refresh} tintColor={colors.text} progressViewOffset={hdr.height} />}
        />
      )}

      {deep && (
        <Tap
          onPress={() => list.current?.scrollToOffset({ offset: 0, animated: rows.length < 40 })}
          style={[s.up, { bottom: pageBottom + 14 }]}
          accessibilityRole="button"
          accessibilityLabel="Back to top">
          <Icon ios="arrow.up" md="arrow_upward" size={20} color="#000" />
        </Tap>
      )}

      <AppHeader collapse={hdr}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips}>
          {chips.map((t) => (
            <ToggleChip key={t.key} link label={t.label ?? t.title} onPress={() => openTheme(t)} />
          ))}
        </ScrollView>
      </AppHeader>
    </View>
  );
}

/** What you started, and titles like the last one. Empty until something was watched. */
export function ForYou({ kind }: { kind: 'anime' | 'series' | 'movies' }) {
  const history = useHistory();
  const started = history.filter((e) => (kind === 'anime' ? e.side === 'anime' : e.side === 'movies' && (kind === 'movies' || e.contentType === 'tv'))).slice(0, 12);
  const last = started[0];
  const similar = useQuery({
    queryKey: ['similar', kind === 'anime', last?.contentType, last?.id],
    queryFn: () => (kind === 'anime' ? fetchAnimeSimilar(last.id) : fetchTmdbSimilar(last.contentType, last.id)),
    enabled: !!last,
    staleTime: 60 * 60_000,
  });
  if (!last) return null;
  return (
    <>
      <View style={{ marginTop: layout.section }}>
        <SectionHeading title="Continue watching" />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: layout.gutter, gap: layout.gap }}>
          {started.map((e) => (
            <ContinueCard key={e.id} entry={e} />
          ))}
        </ScrollView>
      </View>
      {(similar.data?.length ?? 0) >= 4 && <Rail title={`Because you watched ${last.title}`} items={similar.data ?? []} sameType />}
    </>
  );
}

type FeedRowProps = { row: Row; width: number; cardW: number; word: { one: string; many: string }; genres?: readonly string[]; chips: Theme[] };

const sameList = (a: MediaItem[], b: MediaItem[]) => a === b || (a.length === b.length && a.every((m, i) => m === b[i]));

/** Every loaded page makes new row objects; rows that show the same titles must not be drawn again in the middle of a scroll. */
function sameRow(a: FeedRowProps, b: FeedRowProps) {
  if (a.width !== b.width || a.cardW !== b.cardW || a.word !== b.word || a.genres !== b.genres || a.chips !== b.chips) return false;
  const x = a.row;
  const y = b.row;
  if (x === y) return true;
  if (x.key !== y.key) return false;
  if (x.type === 'section') return y.type === 'section' && x.look === y.look && x.section === y.section && sameList(x.items, y.items);
  if (x.type === 'grid' || x.type === 'pick') return y.type === x.type && sameList(x.items, y.items);
  if (x.type === 'genres') return y.type === 'genres' && sameList(x.pool, y.pool);
  if (x.type === 'wide') return y.type === 'wide' && x.item === y.item;
  return x.type === y.type;
}

const FeedRow = memo(function FeedRow({ row, width, cardW, word, genres, chips }: FeedRowProps) {
  const full = width - layout.gutter * 2;
  switch (row.type) {
    case 'heading':
      return (
        <View style={{ marginTop: layout.section }}>
          <SectionHeading title="Keep exploring" subtitle={`All other ${word.many}, most popular first`} />
        </View>
      );
    case 'grid':
      return <PosterRow items={row.items} cardW={cardW} />;
    case 'wide':
      return (
        <View style={s.wide}>
          <LandscapeCard item={row.item} width={full} sameType />
        </View>
      );
    case 'pick':
      return <PickForMe items={row.items} word={word.one} />;
    case 'genres':
      return (
        <View style={{ marginTop: layout.section }}>
          <SectionHeading title="Browse by genre" />
          <GenreGrid
            genres={genres ?? []}
            pool={row.pool.map((m) => ({ genres: m.genres, art: m.backdropUrl || m.bannerUrl || m.posterUrl }))}
            onPick={(label) => {
              const theme = chips.find((t) => t.label === label);
              if (theme) openTheme(theme);
            }}
          />
        </View>
      );
  }
  const { section, items, look } = row;
  const { more: to } = section;
  const more = to && (() => openTheme(to));
  const heading = <SectionHeading title={section.title} subtitle={section.subtitle} onMore={more} />;
  if (look === 'list' || look === 'carousel')
    return (
      <View style={{ marginTop: layout.section }}>
        {heading}
        {look === 'list' ? <TitleList items={items.slice(0, 4)} /> : <FeaturedRow items={items.filter((m) => m.backdropUrl || m.bannerUrl).slice(0, 8)} />}
      </View>
    );
  if (look === 'poster' || look === 'landscape') return <Rail title={section.title} subtitle={section.subtitle} items={items} layout={look} sameType onMore={more} />;
  // The big picture needs wide artwork.
  const star = items.find((m) => m.backdropUrl || m.bannerUrl) ?? items[0];
  const rest = items.filter((m) => m !== star);
  const perRow = Math.round((full + layout.grid) / (cardW + layout.grid));
  return (
    <View style={{ marginTop: layout.section }}>
      {heading}
      <View style={{ paddingHorizontal: layout.gutter, marginBottom: layout.gap }}>{look === 'feature' ? <FeaturedPanel item={star} width={full} /> : <LandscapeCard item={star} width={full} sameType />}</View>
      <PosterRow items={rest.slice(0, perRow)} cardW={cardW} />
    </View>
  );
}, sameRow);

function PosterRow({ items, cardW }: { items: MediaItem[]; cardW: number }) {
  return (
    <View style={s.grid}>
      {items.map((m) => (
        <PosterCard key={idOf(m)} item={m} width={cardW} lines={1} sameType />
      ))}
    </View>
  );
}

/** Opens a random well-rated title from the ones loaded so far. */
function PickForMe({ items, word }: { items: MediaItem[]; word: string }) {
  if (items.length < 3) return null;
  const pick = () => openDetail(items[Math.floor(Math.random() * items.length)]);
  return (
    <View style={s.pick}>
      <View style={{ flex: 1, gap: 6 }}>
        <Text style={s.pickTitle} accessibilityRole="header">
          Can’t decide?
        </Text>
        <Text style={s.pickText}>{`Let us open a highly rated ${word} for you.`}</Text>
        <PillButton label="Pick for me" icon={<Icon ios="shuffle" md="shuffle" size={17} color="#000" />} onPress={pick} style={{ alignSelf: 'flex-start', height: 44, marginTop: 8, paddingHorizontal: 16 }} />
      </View>
      <View style={s.fan} pointerEvents="none">
        {items.slice(0, 3).map((m, i) => (
          <Image key={idOf(m)} source={m.posterUrl ?? undefined} style={[s.fanCard, { left: i * 19, transform: [{ rotate: `${(i - 1) * 8}deg` }] }]} contentFit="cover" />
        ))}
      </View>
    </View>
  );
}

function FeedSkeleton({ top }: { top: number }) {
  return (
    <View style={{ paddingTop: top }}>
      <Skeleton width="100%" height={420} radius={0} />
      <View style={{ padding: layout.gutter, gap: 14 }}>
        <Skeleton width={170} height={20} radius={6} />
        <View style={{ flexDirection: 'row', gap: layout.gap }}>
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} width={136} height={204} />
          ))}
        </View>
      </View>
    </View>
  );
}

const CHIPS_H = 44;

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  chips: { paddingHorizontal: layout.gutter, paddingBottom: 8, gap: 8, alignItems: 'center' },
  grid: { flexDirection: 'row', gap: layout.grid, paddingHorizontal: layout.gutter, marginBottom: 16 },
  wide: { paddingHorizontal: layout.gutter, marginTop: 4, marginBottom: 20 },
  footer: { minHeight: 96, alignItems: 'center', justifyContent: 'center', gap: 12, paddingVertical: 24 },
  footerText: { fontSize: 13.5, color: colors.muted },
  up: { position: 'absolute', right: 16, width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.text },
  pick: { marginTop: layout.section, marginHorizontal: layout.gutter, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 18, borderRadius: radius.xl, overflow: 'hidden', backgroundColor: colors.card },
  pickTitle: { fontSize: 20, fontWeight: '400', letterSpacing: -0.4, color: colors.text },
  pickText: { fontSize: 13.5, lineHeight: 19, color: colors.textDim },
  fan: { width: 118, height: 130 },
  fanCard: { position: 'absolute', top: 5, width: 80, height: 120, borderRadius: 10, backgroundColor: colors.cardHigh, borderWidth: 2, borderColor: colors.card },
});
