import { makeFeed, type Theme, type ThemePage, type ThemeSort } from './feed';
import { fetchLogoUrl, mapTmdbItem, tmdb, toHero } from './tmdb';
import type { ContentType, HeroSlide, MediaItem } from './types';

type Extra = Pick<Theme, 'label' | 'subtitle' | 'sort'>;
const tv = (key: string, title: string, query: Theme['query'], extra?: Extra): Theme => ({ kind: 'series', key, title, query, ...extra });
const film = (key: string, title: string, query: Theme['query'], extra?: Extra): Theme => ({ kind: 'movies', key, title, query, ...extra });

/** Animation (anime has its own side of the app), news, reality, soaps and talk shows. */
const NO = '16,10763,10764,10766,10767';

const SERIES: Theme[] = [
  tv('crime', 'Crime series', { with_genres: 80, without_genres: NO, 'vote_count.gte': 150 }, { label: 'Crime' }),
  tv('korean', 'K-dramas', { with_original_language: 'ko', with_genres: 18, without_genres: NO, 'vote_count.gte': 30 }, { label: 'K-dramas' }),
  tv('hindi', 'Hindi series', { with_original_language: 'hi', without_genres: NO, 'vote_count.gte': 8 }, { label: 'Hindi' }),
  tv('comedy', 'Comedy series', { with_genres: 35, without_genres: NO, 'vote_count.gte': 150 }, { label: 'Comedy' }),
  tv('scifi', 'Sci-fi and fantasy', { with_genres: 10765, without_genres: NO, 'vote_count.gte': 200 }, { label: 'Sci-Fi' }),
  tv('mystery', 'Mystery series', { with_genres: 9648, without_genres: NO, 'vote_count.gte': 100 }, { label: 'Mystery' }),
  tv('action', 'Action and adventure', { with_genres: 10759, without_genres: NO, 'vote_count.gte': 200 }, { label: 'Action' }),
  tv('drama', 'Drama series', { with_genres: 18, without_genres: NO, 'vote_count.gte': 250 }, { label: 'Drama' }),
  tv('mini', 'Mini-series', { with_type: 2, without_genres: `${NO},99`, 'vote_count.gte': 100 }, { label: 'Mini-series', subtitle: 'One season, one full story' }),
  tv('docs', 'Documentary series', { with_genres: 99, without_genres: NO, 'vote_count.gte': 40 }, { label: 'Documentary' }),
  tv('reality', 'Reality shows', { with_genres: 10764, 'vote_count.gte': 20 }, { label: 'Reality' }),
  tv('family', 'For the whole family', { with_genres: 10751, without_genres: NO, 'vote_count.gte': 60 }, { label: 'Family' }),
  tv('top', 'Highest rated', { without_genres: NO, 'vote_count.gte': 800 }, { sort: 'rating', subtitle: 'The best scores from thousands of votes' }),
  tv('gems', 'Hidden gems', { without_genres: `${NO},99`, 'vote_average.gte': 8, 'vote_count.gte': 120, 'vote_count.lte': 700 }, { subtitle: 'Rated 8 or more, but few people know them' }),
  tv('netflix', 'Netflix series', { with_networks: 213, without_genres: NO, 'vote_count.gte': 150 }),
  tv('hbo', 'HBO series', { with_networks: 49, without_genres: NO, 'vote_count.gte': 80 }),
  tv('prime', 'Prime Video series', { with_networks: 1024, without_genres: NO, 'vote_count.gte': 80 }),
  tv('apple', 'Apple TV series', { with_networks: 2552, without_genres: NO, 'vote_count.gte': 40 }),
  tv('british', 'British series', { with_origin_country: 'GB', without_genres: NO, 'vote_count.gte': 100 }),
  tv('spanish', 'Spanish-language series', { with_original_language: 'es', without_genres: NO, 'vote_count.gte': 40 }),
  tv('turkish', 'Turkish dramas', { with_original_language: 'tr', without_genres: NO, 'vote_count.gte': 15 }),
  tv('truecrime', 'True crime series', { with_genres: '80,99', without_genres: NO, 'vote_count.gte': 15 }, { subtitle: 'Real cases' }),
  tv('war', 'War and politics', { with_genres: 10768, without_genres: NO, 'vote_count.gte': 60 }),
  tv('western', 'Westerns', { with_genres: 37, without_genres: NO, 'vote_count.gte': 30 }),
  tv('toons', 'Cartoons for grown-ups', { with_genres: '16,35', with_original_language: 'en', without_genres: '10751,10762', 'vote_count.gte': 150 }),
  tv('2000s', 'Hits of the 2000s', { 'first_air_date.gte': '2000-01-01', 'first_air_date.lte': '2009-12-31', without_genres: `${NO},10762`, 'vote_count.gte': 300 }),
  tv('90s', 'Hits of the 90s', { 'first_air_date.gte': '1990-01-01', 'first_air_date.lte': '1999-12-31', without_genres: `${NO},10762`, 'vote_count.gte': 100 }),
];

const MOVIES: Theme[] = [
  film('action', 'Action films', { with_genres: 28, without_genres: 16, 'vote_count.gte': 300 }, { label: 'Action' }),
  film('hindi', 'Hindi films', { with_original_language: 'hi', 'vote_count.gte': 20 }, { label: 'Hindi' }),
  film('south', 'South Indian films', { with_original_language: 'ta|te|ml|kn', 'vote_count.gte': 20 }, { label: 'South Indian', subtitle: 'Tamil, Telugu, Malayalam and Kannada' }),
  film('comedy', 'Comedies', { with_genres: 35, without_genres: 16, 'vote_count.gte': 300 }, { label: 'Comedy' }),
  film('horror', 'Horror films', { with_genres: 27, 'vote_count.gte': 200 }, { label: 'Horror' }),
  film('thriller', 'Thrillers', { with_genres: 53, without_genres: 27, 'vote_count.gte': 300 }, { label: 'Thriller' }),
  film('romance', 'Love stories', { with_genres: 10749, without_genres: 16, 'vote_count.gte': 200 }, { label: 'Romance' }),
  film('scifi', 'Sci-fi films', { with_genres: 878, without_genres: 16, 'vote_count.gte': 300 }, { label: 'Sci-Fi' }),
  film('animation', 'Animated films', { with_genres: 16, with_original_language: 'en', 'vote_count.gte': 200 }, { label: 'Animation' }),
  film('korean', 'Korean films', { with_original_language: 'ko', 'vote_count.gte': 100 }, { label: 'Korean' }),
  film('true', 'Based on a true story', { with_keywords: 9672, 'vote_count.gte': 200 }),
  film('marvel', 'Marvel Studios', { with_companies: 420, 'vote_count.gte': 200 }),
  film('pixar', 'Pixar', { with_companies: 3, 'vote_count.gte': 200 }),
  film('a24', 'From A24', { with_companies: 41077, 'vote_count.gte': 100 }),
  film('short', 'Under 95 minutes', { 'with_runtime.gte': 60, 'with_runtime.lte': 95, without_genres: '16,99', 'vote_count.gte': 300 }, { subtitle: 'For when you don’t have all night' }),
  film('heist', 'Heist films', { with_keywords: 10051, 'vote_count.gte': 100 }),
  film('survival', 'Survival', { with_keywords: 10349, 'vote_count.gte': 100 }),
  film('timetravel', 'Time travel', { with_keywords: 4379, 'vote_count.gte': 100 }),
  film('gems', 'Hidden gems', { 'vote_average.gte': 7.5, 'vote_count.gte': 300, 'vote_count.lte': 1500, without_genres: '16,99,10402' }, { subtitle: 'Great films few people know' }),
  film('top', 'Highest rated films', { 'vote_count.gte': 5000 }, { sort: 'rating', subtitle: 'The best scores from thousands of votes' }),
  film('90s', 'Films of the 90s', { 'primary_release_date.gte': '1990-01-01', 'primary_release_date.lte': '1999-12-31', 'vote_count.gte': 700 }),
  film('80s', 'Films of the 80s', { 'primary_release_date.gte': '1980-01-01', 'primary_release_date.lte': '1989-12-31', 'vote_count.gte': 500 }),
];

const years = (kind: 'primary_release_date' | 'first_air_date', from: number) => ({ [`${kind}.gte`]: `${from}-01-01`, [`${kind}.lte`]: `${from + 9}-12-31` });
/** Only on the Browse tab and as pages of their own; Home and Series don't mix these in. */
const BROWSE_ONLY: Theme[] = [
  film('crime', 'Crime films', { with_genres: 80, without_genres: 16, 'vote_count.gte': 300 }, { label: 'Crime' }),
  film('drama', 'Dramas', { with_genres: 18, without_genres: 16, 'vote_count.gte': 300 }, { label: 'Drama' }),
  film('mystery', 'Mystery films', { with_genres: 9648, without_genres: 16, 'vote_count.gte': 200 }, { label: 'Mystery' }),
  film('fantasy', 'Fantasy films', { with_genres: 14, without_genres: 16, 'vote_count.gte': 300 }, { label: 'Fantasy' }),
  film('adventure', 'Adventure films', { with_genres: 12, without_genres: 16, 'vote_count.gte': 300 }, { label: 'Adventure' }),
  film('family', 'For the whole family', { with_genres: 10751, 'vote_count.gte': 300 }, { label: 'Family' }),
  film('war', 'War films', { with_genres: 10752, 'vote_count.gte': 200 }, { label: 'War' }),
  film('history', 'Historical films', { with_genres: 36, without_genres: 99, 'vote_count.gte': 200 }, { label: 'History' }),
  film('docs', 'Documentaries', { with_genres: 99, 'vote_count.gte': 50 }, { label: 'Documentary' }),
  film('disney', 'Disney Animation', { with_companies: 6125, 'vote_count.gte': 100 }),
  film('dreamworks', 'DreamWorks', { with_companies: 521, 'vote_count.gte': 100 }),
  film('dc', 'DC', { with_companies: '9993|128064|184898', 'vote_count.gte': 100 }),
  film('yrf', 'Yash Raj Films', { with_companies: 1569, 'vote_count.gte': 15 }),
  film('punjabi', 'Punjabi films', { with_original_language: 'pa', 'vote_count.gte': 3 }, { label: 'Punjabi' }),
  film('spanish', 'Spanish-language films', { with_original_language: 'es', 'vote_count.gte': 150 }, { label: 'Spanish' }),
  film('french', 'French films', { with_original_language: 'fr', 'vote_count.gte': 150 }, { label: 'French' }),
  film('2000s', 'Films of the 2000s', { ...years('primary_release_date', 2000), 'vote_count.gte': 1000 }),
  film('2010s', 'Films of the 2010s', { ...years('primary_release_date', 2010), 'vote_count.gte': 1500 }),
  tv('animation', 'Animated series', { with_genres: 16, with_original_language: 'en', 'vote_count.gte': 100 }, { label: 'Animation' }),
  tv('japanese', 'Japanese dramas', { with_original_language: 'ja', without_genres: NO, 'vote_count.gte': 15 }, { label: 'Japanese' }),
  tv('disney', 'Disney+ series', { with_networks: 2739, without_genres: NO, 'vote_count.gte': 50 }),
  tv('2010s', 'Hits of the 2010s', { ...years('first_air_date', 2010), without_genres: `${NO},10762`, 'vote_count.gte': 400 }),
  tv('80s', 'Hits of the 80s', { ...years('first_air_date', 1980), without_genres: `${NO},10762`, 'vote_count.gte': 40 }),
];

const AIRING = tv('airing', 'New episodes this week', { without_genres: NO, 'vote_count.gte': 10 });
const ALL_SERIES = tv('all', 'All series', { without_genres: NO, 'vote_count.gte': 15 });
const CINEMA = film('cinema', 'New releases', { 'vote_count.gte': 20 });
const ALL_MOVIES = film('all', 'All movies', { 'vote_count.gte': 40 });

export const TMDB_THEMES = [...SERIES, AIRING, ALL_SERIES, ...MOVIES, CINEMA, ALL_MOVIES, ...BROWSE_ONLY];
export const SERIES_CHIPS = SERIES.filter((t) => t.label);
export const MOVIE_CHIPS = MOVIES.filter((t) => t.label);

const day = (offset = 0) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

const isAnime = (r: any) => r.original_language === 'ja' && r.genre_ids?.includes(16);
const toItems = (res: any, type?: ContentType): MediaItem[] =>
  (res?.results ?? []).filter((r: any) => r?.id && r.media_type !== 'person' && r.poster_path && !isAnime(r)).map((r: any) => mapTmdbItem(r, type));

/** One page of a theme. TMDB never serves more than 500 pages of one list. */
export async function fetchTmdbTheme(theme: Theme, sort: ThemeSort, page: number): Promise<ThemePage> {
  const movies = theme.kind === 'movies';
  const date = movies ? 'primary_release_date' : 'first_air_date';
  const query: Record<string, string | number> = {
    sort_by: sort === 'rating' ? 'vote_average.desc' : sort === 'new' ? `${date}.desc` : 'popularity.desc',
    ...(theme.query as Record<string, string | number>),
    page,
  };
  // Nothing that isn't out yet.
  query[`${date}.lte`] ??= day();
  if (theme === AIRING) Object.assign(query, { 'air_date.gte': day(-4), 'air_date.lte': day(3) });
  if (theme === CINEMA) query['primary_release_date.gte'] = day(-120);
  const res = await tmdb(movies ? '/discover/movie' : '/discover/tv', query);
  return { items: toItems(res, movies ? 'movie' : 'tv'), page, more: page < Math.min(500, res?.total_pages ?? 1) };
}

/** First page of each theme; one that fails twice is left out of the feed. */
const loadThemes = (themes: Theme[]) =>
  Promise.all(
    themes.map((t) => {
      const load = () => fetchTmdbTheme(t, t.sort ?? 'popular', 1).then((p) => p.items);
      return load()
        .catch(load)
        .catch(() => null);
    }),
  );

/** Two pages at once: after the sections, many of these titles were already shown. */
const loadRest = (theme: Theme) => async (page: number): Promise<ThemePage> => {
  const [a, b] = await Promise.all([fetchTmdbTheme(theme, 'popular', page * 2 - 1), fetchTmdbTheme(theme, 'popular', page * 2)]);
  return { items: [...a.items, ...b.items], page, more: b.more };
};

export const seriesFeed = makeFeed('series', SERIES, loadThemes, loadRest(ALL_SERIES));
/** Home has films, with a few kinds of series in between. */
const HOME_SERIES = ['crime', 'korean', 'hindi', 'mini', 'netflix', 'hbo'];
export const movieFeed = makeFeed('movies', [...MOVIES, ...SERIES.filter((t) => HOME_SERIES.includes(t.key))], loadThemes, loadRest(ALL_MOVIES));

const withLogos = (items: MediaItem[]): Promise<HeroSlide[]> => Promise.all(items.map(async (m) => ({ ...toHero(m), logoUrl: await fetchLogoUrl(m.contentType, m.id) })));
const without = (items: MediaItem[], ...shown: { id: string }[][]) => {
  const ids = new Set(shown.flat().map((m) => m.id));
  return items.filter((m) => !ids.has(m.id));
};

export type FeedTop = { hero: HeroSlide[]; top10: MediaItem[]; fresh: MediaItem[] };

/** Top of the Series tab: new shows for the banner, this week's Top 10, and what has new episodes. */
export async function fetchSeriesTop(): Promise<FeedTop> {
  const [week, week2, newest, airing] = await Promise.all([
    tmdb('/trending/tv/week', { page: 1 }),
    tmdb('/trending/tv/week', { page: 2 }),
    tmdb('/discover/tv', { sort_by: 'popularity.desc', without_genres: NO, 'first_air_date.gte': day(-200), 'first_air_date.lte': day(), 'vote_count.gte': 15 }),
    fetchTmdbTheme(AIRING, 'popular', 1),
  ]);
  const trending = [...toItems(week, 'tv'), ...toItems(week2, 'tv')];
  const top10 = trending.slice(0, 10);
  // The banner shows other titles than the Top 10 right under it.
  const pool = without([...new Map([...toItems(newest, 'tv'), ...trending].map((m) => [m.id, m])).values()], top10);
  const hero = await withLogos(pool.filter((m) => m.backdropUrl && m.overview && m.rating >= 6.5).slice(0, 5));
  return { hero, top10, fresh: without(airing.items, top10, hero) };
}

/** Top of Home: the biggest titles of today, this week's Top 10, and films that just came out. */
export async function fetchMoviesTop(): Promise<FeedTop> {
  const [today, week, cinema] = await Promise.all([tmdb('/trending/all/day', { page: 1 }), tmdb('/trending/all/week', { page: 1 }), fetchTmdbTheme(CINEMA, 'popular', 1)]);
  const hero = await withLogos(
    toItems(today)
      .filter((m) => m.backdropUrl && m.overview)
      .slice(0, 6),
  );
  const top10 = toItems(week).slice(0, 10);
  return { hero, top10, fresh: without(cinema.items, hero, top10) };
}

/** "Because you watched …" */
export async function fetchTmdbSimilar(type: ContentType, id: string): Promise<MediaItem[]> {
  return toItems(await tmdb(`/${type}/${encodeURIComponent(id)}/recommendations`, { page: 1 }), type);
}
