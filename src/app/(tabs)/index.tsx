import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { EndlessFeed, ForYou, openTheme, type Look } from '@/components/endless-feed';
import { Hero } from '@/components/hero';
import { Rail } from '@/components/rails';
import { ANIME_CHIPS, animeFeed, serverSections } from '@/lib/anime-themes';
import { api } from '@/lib/api';
import { useAppMode } from '@/lib/mode';
import { fetchMoviesTop, MOVIE_CHIPS, movieFeed } from '@/lib/tmdb-themes';
import type { MediaItem } from '@/lib/types';

const MOVIE_LOOKS: Look[] = ['mosaic', 'poster', 'list', 'landscape', 'poster', 'carousel', 'poster', 'landscape'];
const ANIME_LOOKS: Look[] = ['poster', 'landscape', 'list', 'poster', 'mosaic', 'poster', 'landscape'];
const MOVIE_TILES = ['Action', 'Comedy', 'Horror', 'Romance', 'Sci-Fi', 'Animation'];
const ANIME_TILES = ['Action', 'Romance', 'Isekai', 'Comedy', 'Sci-Fi', 'Mystery'];

export default function HomeScreen() {
  return useAppMode() === 'anime' ? <AnimeHome /> : <MoviesHome />;
}

function MoviesHome() {
  const top = useQuery({ queryKey: ['movies-top'], queryFn: fetchMoviesTop, staleTime: 30 * 60_000 });
  const shown = useMemo(() => (top.data ? [...(top.data.hero as MediaItem[]), ...top.data.top10, ...top.data.fresh] : []), [top.data]);
  return (
    <EndlessFeed feed={movieFeed} chips={MOVIE_CHIPS} looks={MOVIE_LOOKS} top={top} shown={shown} genres={MOVIE_TILES} genresAt={2} pickAt={5} word={{ one: 'title', many: 'films' }}>
      <Hero slides={top.data?.hero ?? []} />
      <ForYou kind="movies" />
      <Rail title="New releases" items={top.data?.fresh ?? []} layout="landscape" sameType onMore={() => openTheme({ kind: 'movies', key: 'cinema' })} />
      <Rail title="Top 10 this week" items={top.data?.top10 ?? []} layout="ranked" />
    </EndlessFeed>
  );
}

/** The banner and first rows come from the MewTV server, the endless part from AniList. */
function AnimeHome() {
  const top = useQuery({ queryKey: ['home', 'anime'], queryFn: api.home });
  const { shown, airing, lead } = useMemo(() => {
    const rows = top.data?.rows ?? [];
    const live = rows.find((r) => r.key === 'airing');
    return { airing: live, lead: serverSections(rows), shown: [...((top.data?.hero ?? []) as MediaItem[]), ...(top.data?.trending ?? []), ...(live?.items ?? [])] };
  }, [top.data]);
  return (
    <EndlessFeed feed={animeFeed} chips={ANIME_CHIPS} looks={ANIME_LOOKS} top={top} shown={shown} lead={lead} genres={ANIME_TILES} genresAt={2} pickAt={5} word={{ one: 'anime', many: 'anime' }}>
      <Hero slides={top.data?.hero ?? []} />
      <ForYou kind="anime" />
      <Rail title="Trending today" items={top.data?.trending ?? []} layout="ranked" />
      <Rail title="Airing right now" items={airing?.items ?? []} onMore={() => openTheme({ kind: 'anime', key: 'airing' })} />
    </EndlessFeed>
  );
}
