import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Animated, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AlRow } from '@/components/al-cards';
import { api } from '@/lib/api';
import { exploreAnime } from '@/lib/anilist';
import { useAppMode } from '@/lib/mode';
import { colors, radius, type } from '@/theme';
import { AppHeader, useCollapsibleHeader } from '@/components/app-header';
import { SectionHeading } from '@/components/bits';
import { ToggleChip } from '@/components/buttons';
import { PosterCard } from '@/components/cards';
import { Icon } from '@/components/icon';
import { Rail } from '@/components/rails';
import { ErrorState, Skeleton } from '@/components/states';

const QUICK_MOVIES = ['Action', 'Sci-Fi', 'Thriller', 'Comedy', 'Horror', 'Drama', 'Romance', 'Crime', 'Mystery', 'Animation'];
const QUICK_ANIME = ['Action', 'Fantasy', 'Romance', 'Comedy', 'Sci-Fi', 'Horror', 'Isekai', 'Sports', 'Mystery', 'Slice of Life'];
const GENRES_MOVIES = [
  { name: 'Action', icon: ['bolt.fill', 'bolt'] },
  { name: 'Romance', icon: ['heart.fill', 'favorite'] },
  { name: 'Comedy', icon: ['face.smiling', 'mood'] },
  { name: 'Thriller', icon: ['flame.fill', 'local_fire_department'] },
  { name: 'Horror', icon: ['moon.fill', 'dark_mode'] },
  { name: 'Sci-Fi', icon: ['sparkles', 'rocket_launch'] },
  { name: 'Crime', icon: ['shield.fill', 'gavel'] },
  { name: 'Mystery', icon: ['magnifyingglass', 'search'] },
] as const;
const GENRES_ANIME = [
  { name: 'Action', icon: ['bolt.fill', 'bolt'] },
  { name: 'Romance', icon: ['heart.fill', 'favorite'] },
  { name: 'Comedy', icon: ['face.smiling', 'mood'] },
  { name: 'Fantasy', icon: ['wand.and.stars', 'auto_fix_high'] },
  { name: 'Horror', icon: ['moon.fill', 'dark_mode'] },
  { name: 'Sci-Fi', icon: ['sparkles', 'rocket_launch'] },
  { name: 'Sports', icon: ['figure.run', 'sports_soccer'] },
  { name: 'Mystery', icon: ['magnifyingglass', 'search'] },
] as const;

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
  const search = useQuery({
    queryKey: ['search', mode, query],
    queryFn: () => api.search(query),
    enabled,
    placeholderData: (prev) => prev,
  });

  // Browse and results are different lists: bring the header back on switch.
  const { reset } = hdr;
  useEffect(() => reset(), [enabled, reset]);

  const cols = width >= 700 ? 5 : width >= 520 ? 4 : 3;
  const cardW = Math.floor((width - 32 - (cols - 1) * 10) / cols);
  const results = enabled ? (search.data?.results ?? []) : [];

  return (
    <View style={s.root}>
      {!enabled ? (
        <Browse onGenre={setText} bottom={insets.bottom} hdr={hdr} />
      ) : search.isError ? (
        <View style={{ flex: 1, paddingTop: hdr.height }}>
          <ErrorState onRetry={() => search.refetch()} />
        </View>
      ) : !results.length && !search.isFetching ? (
        <View style={[s.empty, { paddingTop: hdr.height }]}>
          <Icon ios="questionmark.circle" md="search_off" size={34} color={colors.faint} />
          <Text style={[type.h2, { marginTop: 12 }]}>Kuch nahi mila</Text>
          <Text style={[type.small, { marginTop: 4 }]}>“{query}” ke liye koi result nahi.</Text>
        </View>
      ) : (
        <Animated.FlatList
          {...hdr.scrollProps}
          key={cols}
          data={results}
          numColumns={cols}
          keyExtractor={(it, i) => `${it.id}-${i}`}
          keyboardDismissMode="on-drag"
          contentContainerStyle={{ paddingHorizontal: 16, paddingTop: hdr.height + 4, paddingBottom: insets.bottom + 40, gap: 10 }}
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
        <View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.quick} keyboardShouldPersistTaps="handled">
            {(mode === 'anime' ? QUICK_ANIME : QUICK_MOVIES).map((g) => (
              <ToggleChip key={g} label={g} active={query.toLowerCase() === g.toLowerCase()} onPress={() => setText(query.toLowerCase() === g.toLowerCase() ? '' : g)} />
            ))}
          </ScrollView>
        </View>
      </AppHeader>
    </View>
  );
}

/** Shown before the user types: genre tiles and TMDB or AniList lists. */
function Browse({ onGenre, bottom, hdr }: { onGenre: (g: string) => void; bottom: number; hdr: ReturnType<typeof useCollapsibleHeader> }) {
  const mode = useAppMode();
  const isAnime = mode === 'anime';
  const moviesQ = useQuery({ queryKey: ['explore-home', 'movies'], queryFn: api.home, enabled: !isAnime, staleTime: 10 * 60_000 });
  const animeQ = useQuery({ queryKey: ['explore-home', 'anime'], queryFn: exploreAnime, enabled: isAnime, staleTime: 30 * 60_000 });
  const isPending = isAnime ? animeQ.isPending : moviesQ.isPending;
  const isError = isAnime ? animeQ.isError : moviesQ.isError;
  const refetch = isAnime ? animeQ.refetch : moviesQ.refetch;
  const genres = isAnime ? GENRES_ANIME : GENRES_MOVIES;

  return (
    <Animated.ScrollView
      {...hdr.scrollProps}
      contentContainerStyle={{ paddingTop: hdr.height + 4, paddingBottom: bottom + 40 }}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag">
      <SectionHeading title="Browse by Genre" subtitle="Tap a genre to see matching titles" />
      <View style={s.genreGrid}>
        {genres.map((g) => (
          <Pressable
            key={g.name}
            onPress={() => onGenre(g.name)}
            style={({ pressed }) => [s.genre, pressed && { borderColor: colors.borderStrong, opacity: 0.9 }]}
            accessibilityRole="button"
            accessibilityLabel={`Browse ${g.name}`}>
            <View style={s.genreIcon}>
              <Icon ios={g.icon[0]} md={g.icon[1]} size={18} />
            </View>
            <Text style={type.title}>{g.name}</Text>
          </Pressable>
        ))}
      </View>

      {isPending ? (
        <View style={{ padding: 16, gap: 12, marginTop: 20 }}>
          <Skeleton width={180} height={20} radius={6} />
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <Skeleton width={132} height={198} />
            <Skeleton width={132} height={198} />
            <Skeleton width={132} height={198} />
          </View>
        </View>
      ) : isError ? (
        <ErrorState message="Lists load nahi hui. Internet check karo." onRetry={() => { refetch(); }} />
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
            <Rail key={row.key} title={row.title} subtitle={row.subtitle} items={row.items} layout={row.layout} />
          ))}
        </>
      ) : null}
    </Animated.ScrollView>
  );
}

const CONTROLS_H = 116; // search box + genre chips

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
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingBottom: 80, paddingHorizontal: 24 },
  genreGrid: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 16, gap: 10 },
  genre: {
    width: '48%',
    flexGrow: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  genreIcon: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.08)' },
});
