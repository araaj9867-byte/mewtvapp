import type {
  CastMember,
  ContentType,
  DetailResponse,
  EpisodeItem,
  HomeData,
  HomeRow,
  HeroSlide,
  MediaDetail,
  MediaItem,
  SearchResponse,
  SeasonItem,
} from './types';

const TMDB_BASE = 'https://api.themoviedb.org/3';
const TMDB_KEY = process.env.EXPO_PUBLIC_TMDB_KEY || '4ef0d7355d9ffb5151e987764708ce96';
const IMG_POSTER = 'https://image.tmdb.org/t/p/w342';
const IMG_BACKDROP = 'https://image.tmdb.org/t/p/w780';
const IMG_STILL = 'https://image.tmdb.org/t/p/w300';
const IMG_PROFILE = 'https://image.tmdb.org/t/p/w185';
const IMG_LOGO = 'https://image.tmdb.org/t/p/w500';

const MOVIE_GENRES: Record<number, string> = {
  28: 'Action',
  12: 'Adventure',
  16: 'Animation',
  35: 'Comedy',
  80: 'Crime',
  99: 'Documentary',
  18: 'Drama',
  10751: 'Family',
  14: 'Fantasy',
  36: 'History',
  27: 'Horror',
  10402: 'Music',
  9648: 'Mystery',
  10749: 'Romance',
  878: 'Sci-Fi',
  10770: 'TV Movie',
  53: 'Thriller',
  10752: 'War',
  37: 'Western',
};

const TV_GENRES: Record<number, string> = {
  10759: 'Action & Adventure',
  16: 'Animation',
  35: 'Comedy',
  80: 'Crime',
  99: 'Documentary',
  18: 'Drama',
  10751: 'Family',
  10762: 'Kids',
  9648: 'Mystery',
  10763: 'News',
  10764: 'Reality',
  10765: 'Sci-Fi & Fantasy',
  10766: 'Soap',
  10767: 'Talk',
  10768: 'War & Politics',
  37: 'Western',
};

export const GENRE_NAME_TO_MOVIE_ID: Record<string, number> = {
  action: 28,
  adventure: 12,
  animation: 16,
  comedy: 35,
  crime: 80,
  documentary: 99,
  drama: 18,
  family: 10751,
  fantasy: 14,
  horror: 27,
  mystery: 9648,
  romance: 10749,
  'sci-fi': 878,
  thriller: 53,
  war: 10752,
};

export async function tmdb<T = any>(path: string, params: Record<string, string | number> = {}, timeoutMs = 12000): Promise<T> {
  const qs = new URLSearchParams({ api_key: TMDB_KEY, language: 'en-US' });
  for (const [k, v] of Object.entries(params)) {
    qs.set(k, String(v));
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`${TMDB_BASE}${path}?${qs.toString()}`, {
      signal: ctrl.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) throw new Error(`TMDB failed (${res.status})`);
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

export function parseMediaSlug(slugOrId: string, fallbackId?: string): { type: ContentType; id: string } {
  const raw = String(slugOrId || fallbackId || '');
  const m = raw.match(/^(movie|tv)[_-](\d+)$/i);
  if (m) return { type: m[1].toLowerCase() as ContentType, id: m[2] };
  const fb = String(fallbackId || '').match(/^(movie|tv)[_-](\d+)$/i);
  if (fb) return { type: fb[1].toLowerCase() as ContentType, id: fb[2] };
  const num = raw.match(/\d+/)?.[0] || String(fallbackId || '').match(/\d+/)?.[0] || raw;
  return { type: 'movie', id: num };
}

function mapGenres(raw: any, type: ContentType): string[] {
  if (Array.isArray(raw?.genres) && raw.genres.length) {
    return raw.genres.map((g: any) => g.name).filter(Boolean).slice(0, 4);
  }
  if (Array.isArray(raw?.genre_ids)) {
    const table = type === 'tv' ? TV_GENRES : MOVIE_GENRES;
    return raw.genre_ids.map((id: number) => table[id]).filter(Boolean).slice(0, 4);
  }
  return [];
}

export function mapTmdbItem(raw: any, forcedType?: ContentType): MediaItem {
  const type: ContentType = forcedType || (raw.media_type === 'tv' || (!raw.title && raw.name) ? 'tv' : 'movie');
  const id = String(raw.id);
  const date = raw.release_date || raw.first_air_date || null;
  const year = date ? Number(String(date).slice(0, 4)) || null : null;

  return {
    id,
    slug: `${type}-${id}`,
    title: raw.title || raw.name || 'Untitled',
    overview: raw.overview || '',
    posterUrl: raw.poster_path ? `${IMG_POSTER}${raw.poster_path}` : null,
    backdropUrl: raw.backdrop_path ? `${IMG_BACKDROP}${raw.backdrop_path}` : null,
    contentType: type,
    releaseYear: year,
    rating: Number((raw.vote_average || 0).toFixed(1)),
    genres: mapGenres(raw, type),
    format: type === 'tv' ? 'TV' : 'MOVIE',
    voteCount: raw.vote_count || 0,
    releaseDate: date,
  };
}

export function toHero(item: MediaItem): HeroSlide {
  return {
    id: item.id,
    slug: item.slug,
    title: item.title,
    overview: item.overview,
    backdropUrl: item.backdropUrl || item.posterUrl,
    posterUrl: item.posterUrl,
    logoUrl: item.logoUrl,
    contentType: item.contentType,
    releaseYear: item.releaseYear ?? undefined,
    rating: item.rating,
    genres: item.genres,
  };
}

export async function fetchLogoUrl(contentType: ContentType, id: string): Promise<string | null> {
  try {
    const kind = contentType === 'movie' ? 'movie' : 'tv';
    const img = await tmdb(`/${kind}/${id}/images`, { include_image_language: 'en,null' });
    const logos = img?.logos || [];
    const logoPath = logos.find((l: any) => l.iso_639_1 === 'en')?.file_path || logos[0]?.file_path || null;
    return logoPath ? `${IMG_LOGO}${logoPath}` : null;
  } catch {
    return null;
  }
}

export async function fetchHome(): Promise<HomeData> {
  const [trendAll, trendMovies, popTv, nowPlaying, topMovies, hindiMovies, actionMovies, scifiMovies, thrillerMovies] =
    await Promise.all([
      tmdb('/trending/all/week', { page: 1 }),
      tmdb('/trending/movie/week', { page: 1 }),
      tmdb('/discover/tv', { without_genres: '16', sort_by: 'popularity.desc', page: 1 }),
      tmdb('/movie/now_playing', { page: 1 }),
      tmdb('/movie/top_rated', { page: 1 }),
      tmdb('/discover/movie', { with_original_language: 'hi', sort_by: 'popularity.desc', page: 1 }),
      tmdb('/discover/movie', { with_genres: 28, sort_by: 'popularity.desc', page: 1 }),
      tmdb('/discover/movie', { with_genres: 878, sort_by: 'popularity.desc', page: 1 }),
      tmdb('/discover/movie', { with_genres: 53, sort_by: 'popularity.desc', page: 1 }),
    ]);

  const mapList = (res: any, forcedType?: ContentType) =>
    (res?.results || [])
      .filter((r: any) => r && r.id && (r.media_type !== 'person') && (r.poster_path || r.backdrop_path))
      .map((r: any) => mapTmdbItem(r, forcedType));

  const trending = mapList(trendAll).slice(0, 18);
  const rawHero = trending.filter((x: MediaItem) => x.backdropUrl).slice(0, 6).map(toHero);

  // Fetch TMDB title logos in parallel for the 6 hero slides
  const hero = await Promise.all(
    rawHero.map(async (slide: HeroSlide) => {
      const logoUrl = await fetchLogoUrl(slide.contentType, slide.id);
      return logoUrl ? { ...slide, logoUrl } : slide;
    })
  );

  const moviesTrending = mapList(trendMovies, 'movie');
  const tvPopular = mapList(popTv, 'tv').filter((it: MediaItem) => !it.genres?.includes('Animation'));
  const playing = mapList(nowPlaying, 'movie');
  const topRated = mapList(topMovies, 'movie');
  const bollywood = mapList(hindiMovies, 'movie');

  const rows: HomeRow[] = [
    { key: 'trending-movies', title: 'Trending Movies', subtitle: 'Most watched films this week', layout: 'poster', items: moviesTrending },
    { key: 'popular-tv', title: 'Popular TV Shows', subtitle: 'Binge-worthy series right now', layout: 'landscape', items: tvPopular },
    { key: 'now-playing', title: 'In Theaters & New', subtitle: 'Latest cinema releases', layout: 'poster', items: playing },
    { key: 'hindi-hits', title: 'Hindi & Bollywood', subtitle: 'Popular Indian & Hindi-dubbed hits', layout: 'poster', items: bollywood },
    { key: 'top-rated', title: 'Top Rated Classics', subtitle: 'Highest rated on TMDB', layout: 'poster', items: topRated },
  ];

  return {
    hero,
    trending,
    discover: [
      { key: 'action', label: 'Action', items: mapList(actionMovies, 'movie') },
      { key: 'scifi', label: 'Sci-Fi', items: mapList(scifiMovies, 'movie') },
      { key: 'thriller', label: 'Thriller', items: mapList(thrillerMovies, 'movie') },
      { key: 'hindi', label: 'Hindi', items: bollywood },
    ],
    showcase: [
      { title: 'Top Rated Cinema', items: topRated.slice(0, 10) },
      { title: 'Trending Series', items: tvPopular.slice(0, 10) },
    ],
    rows,
  };
}

export async function fetchSeason(tvId: string, seasonNum: number): Promise<SeasonItem> {
  const data = await tmdb(`/tv/${encodeURIComponent(tvId)}/season/${seasonNum}`);
  const episodes: EpisodeItem[] = (data?.episodes || []).map((e: any) => ({
    id: String(e.id || `${seasonNum}-${e.episode_number}`),
    episodeNumber: Number(e.episode_number),
    seasonNumber: Number(e.season_number ?? seasonNum),
    name: e.name || `Episode ${e.episode_number}`,
    overview: e.overview || '',
    stillUrl: e.still_path ? `${IMG_STILL}${e.still_path}` : null,
    airDate: e.air_date || null,
    voteAverage: e.vote_average ? Number(e.vote_average.toFixed(1)) : undefined,
    duration: e.runtime ? `${e.runtime}m` : undefined,
  }));

  return {
    id: String(data?.id || `${tvId}-s${seasonNum}`),
    seasonNumber: Number(data?.season_number ?? seasonNum),
    name: data?.name || `Season ${seasonNum}`,
    overview: data?.overview || '',
    airDate: data?.air_date || null,
    episodeCount: episodes.length,
    posterUrl: data?.poster_path ? `${IMG_POSTER}${data.poster_path}` : null,
    episodes,
  };
}

export async function fetchDetail(slugOrId: string, fallbackId?: string): Promise<DetailResponse> {
  const { type, id } = parseMediaSlug(slugOrId, fallbackId);
  const raw = await tmdb(`/${type}/${encodeURIComponent(id)}`, {
    append_to_response: 'credits,similar,videos,images',
    include_image_language: 'en,null',
  });

  const base = mapTmdbItem(raw, type);
  const logos = raw?.images?.logos || [];
  const logoPath = logos.find((l: any) => l.iso_639_1 === 'en')?.file_path || logos[0]?.file_path || null;

  const cast: CastMember[] = (raw?.credits?.cast || []).slice(0, 16).map((c: any) => ({
    id: c.id,
    name: c.name || '',
    character: c.character || '',
    role: c.known_for_department || null,
    profileUrl: c.profile_path ? `${IMG_PROFILE}${c.profile_path}` : null,
  }));

  const similar: MediaItem[] = (raw?.similar?.results || [])
    .filter((r: any) => r && r.id && (r.poster_path || r.backdrop_path))
    .slice(0, 14)
    .map((r: any) => mapTmdbItem(r, type));

  const videos = raw?.videos?.results || [];
  const trailer =
    videos.find((v: any) => v.site === 'YouTube' && v.type === 'Trailer') ||
    videos.find((v: any) => v.site === 'YouTube');

  const runtimeMinutes =
    type === 'movie'
      ? raw.runtime || null
      : Array.isArray(raw.episode_run_time) && raw.episode_run_time[0]
        ? raw.episode_run_time[0]
        : null;

  const seasons: SeasonItem[] =
    type === 'tv' && Array.isArray(raw.seasons)
      ? raw.seasons
          .filter((s: any) => s.season_number > 0)
          .map((s: any) => ({
            id: String(s.id),
            seasonNumber: s.season_number,
            name: s.name || `Season ${s.season_number}`,
            overview: s.overview || '',
            airDate: s.air_date || null,
            episodeCount: s.episode_count || 0,
            posterUrl: s.poster_path ? `${IMG_POSTER}${s.poster_path}` : null,
          }))
      : [];

  let firstSeason: SeasonItem | null = null;
  if (type === 'tv' && seasons.length) {
    const firstNum = seasons[0].seasonNumber;
    firstSeason = await fetchSeason(id, firstNum).catch(() => null);
  }

  const media: MediaDetail = {
    ...base,
    logoUrl: logoPath ? `${IMG_LOGO}${logoPath}` : null,
    tagline: raw.tagline || null,
    runtimeMinutes,
    duration: runtimeMinutes ? `${runtimeMinutes}m` : undefined,
    numberOfSeasons: raw.number_of_seasons || seasons.length || undefined,
    numberOfEpisodes: raw.number_of_episodes || undefined,
    status: raw.status || undefined,
    studios: (raw.production_companies || []).map((c: any) => c.name).filter(Boolean).slice(0, 3),
    cast,
    similar,
    seasons,
    trailerKey: trailer?.key || null,
  };

  return { media, season: firstSeason };
}

export async function searchTmdb(q: string, genre?: string, page = 1): Promise<SearchResponse> {
  if (genre) {
    const gid = GENRE_NAME_TO_MOVIE_ID[genre.trim().toLowerCase()];
    if (gid) {
      const res = await tmdb('/discover/movie', { with_genres: gid, sort_by: 'popularity.desc', page });
      const results = (res?.results || []).filter((r: any) => r.poster_path).map((r: any) => mapTmdbItem(r, 'movie'));
      return { results, page: res.page, totalPages: res.total_pages };
    }
  }
  const query = q.trim();
  if (!query) {
    const res = await tmdb('/discover/movie', { sort_by: 'popularity.desc', page });
    const results = (res?.results || []).filter((r: any) => r.poster_path).map((r: any) => mapTmdbItem(r, 'movie'));
    return { results, page: res.page, totalPages: res.total_pages };
  }
  const gid = GENRE_NAME_TO_MOVIE_ID[query.toLowerCase()];
  if (gid) {
    const res = await tmdb('/discover/movie', { with_genres: gid, sort_by: 'popularity.desc', page });
    const results = (res?.results || []).filter((r: any) => r.poster_path).map((r: any) => mapTmdbItem(r, 'movie'));
    return { results, page: res.page, totalPages: res.total_pages };
  }
  const res = await tmdb('/search/multi', { query, page, include_adult: 'false' });
  const results = (res?.results || [])
    .filter((r: any) => (r.media_type === 'movie' || r.media_type === 'tv') && (r.poster_path || r.backdrop_path))
    .map((r: any) => mapTmdbItem(r));
  return { results, page: res.page, totalPages: res.total_pages };
}

export async function discoverByGenre(genreName: string, type: ContentType = 'movie'): Promise<MediaItem[]> {
  const gid = GENRE_NAME_TO_MOVIE_ID[genreName.toLowerCase()];
  const path = type === 'tv' ? '/discover/tv' : '/discover/movie';
  const res = await tmdb(path, gid ? { with_genres: gid, sort_by: 'popularity.desc', page: 1 } : { sort_by: 'popularity.desc', page: 1 });
  return (res?.results || []).filter((r: any) => r.poster_path).map((r: any) => mapTmdbItem(r, type));
}

export async function fetchReleases(kind: 'upcoming' | 'now_playing' | 'tv_airing'): Promise<MediaItem[]> {
  const path = kind === 'upcoming' ? '/movie/upcoming' : kind === 'now_playing' ? '/movie/now_playing' : '/tv/on_the_air';
  const type: ContentType = kind === 'tv_airing' ? 'tv' : 'movie';
  const res = await tmdb(path, { page: 1 });
  return (res?.results || []).filter((r: any) => r.poster_path || r.backdrop_path).map((r: any) => mapTmdbItem(r, type));
}
