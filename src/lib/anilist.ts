/**
 * AniList's public GraphQL API (no key needed). The MewTV server has no manga
 * or airing-schedule endpoints, so the Manga, Schedule and Explore tabs and the
 * random-anime button read from here directly.
 */
import type { MediaItem } from './types';

const ENDPOINT = 'https://graphql.anilist.co';

/** When AniList last said "too many requests" (30 lists a minute): no request goes out before this time. */
let pausedUntil = 0;
const sleep = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

async function send(body: string, token?: string) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  try {
    const res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body,
      signal: ctrl.signal,
    });
    return { res, json: (await res.json()) as { data?: unknown; errors?: { message: string }[] } };
  } finally {
    clearTimeout(timer);
  }
}

/** AniList's own answer when it refuses a request; `status` 401 means the sign-in ran out. */
export class AniListError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export async function gql<T>(query: string, variables: Record<string, unknown> = {}, token?: string): Promise<T> {
  const body = JSON.stringify({ query, variables });
  for (let tries = 0; ; tries++) {
    while (pausedUntil > Date.now()) await sleep(pausedUntil - Date.now());
    const { res, json } = await send(body, token);
    if (res.status === 429 && tries < 2) {
      const wait = Number(res.headers.get('Retry-After')) || 30;
      pausedUntil = Date.now() + Math.min(wait, 60) * 1000;
      continue;
    }
    if (!res.ok || !json.data) {
      const message = json.errors?.[0]?.message || `AniList request failed (${res.status})`;
      throw new AniListError(message, /invalid token|unauthorized/i.test(message) ? 401 : res.status);
    }
    return json.data as T;
  }
}

export type AlMedia = {
  id: number;
  type: 'ANIME' | 'MANGA';
  title: { romaji: string | null; english: string | null; native: string | null };
  coverImage: { extraLarge: string | null; large: string | null; color: string | null };
  bannerImage: string | null;
  format: string | null;
  status: string | null;
  averageScore: number | null;
  genres: string[];
  chapters: number | null;
  volumes: number | null;
  episodes: number | null;
  countryOfOrigin: string | null;
  startDate: { year: number | null } | null;
};

export type AlMangaDetail = AlMedia & {
  description: string | null;
  popularity: number | null;
  favourites: number | null;
  source: string | null;
  staff: { edges: { role: string; node: { name: { full: string } } }[] };
  characters: { edges: { role: string; node: { id: number; name: { full: string }; image: { large: string | null } } }[] };
  recommendations: { nodes: { mediaRecommendation: AlMedia | null }[] };
  siteUrl: string;
};

export type AlAiring = { id: number; airingAt: number; episode: number; media: AlMedia & { isAdult: boolean } };

export const MEDIA = `id type title { romaji english native } coverImage { extraLarge large color } bannerImage format status averageScore genres chapters volumes episodes countryOfOrigin startDate { year }`;

export const titleOf = (m: Pick<AlMedia, 'title'>) => m.title.english || m.title.romaji || m.title.native || 'Untitled';
export const coverOf = (m: Pick<AlMedia, 'coverImage'>) => m.coverImage.extraLarge || m.coverImage.large;

/** Enough of the MewTV shape for the detail page to draw its top half straight away. */
export function toMediaItem(m: AlMedia): MediaItem {
  return {
    id: String(m.id),
    title: titleOf(m),
    overview: '',
    posterUrl: coverOf(m),
    backdropUrl: m.bannerImage,
    bannerUrl: m.bannerImage,
    contentType: m.format === 'MOVIE' ? 'movie' : 'tv',
    releaseYear: m.startDate?.year ?? null,
    rating: m.averageScore ? m.averageScore / 10 : 0,
    genres: m.genres,
    format: m.format ?? undefined,
    status: m.status ?? undefined,
    anilistId: m.id,
  };
}

/** AniList descriptions carry a little HTML (<br>, <i>); show them as plain text. */
export const plain = (html: string | null) =>
  (html ?? '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&#039;/g, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim();

type PageOf<K extends string> = Record<K, { media: AlMedia[] }>;

export async function mangaHome() {
  const q = `query {
    trending: Page(perPage: 20) { media(type: MANGA, sort: TRENDING_DESC, isAdult: false) { ${MEDIA} } }
    popular: Page(perPage: 20) { media(type: MANGA, sort: POPULARITY_DESC, isAdult: false) { ${MEDIA} } }
    top: Page(perPage: 20) { media(type: MANGA, sort: SCORE_DESC, isAdult: false) { ${MEDIA} } }
    manhwa: Page(perPage: 20) { media(type: MANGA, countryOfOrigin: "KR", sort: POPULARITY_DESC, isAdult: false) { ${MEDIA} } }
    releasing: Page(perPage: 20) { media(type: MANGA, status: RELEASING, sort: POPULARITY_DESC, isAdult: false) { ${MEDIA} } }
  }`;
  const d = await gql<PageOf<'trending' | 'popular' | 'top' | 'manhwa' | 'releasing'>>(q);
  return {
    trending: d.trending.media,
    popular: d.popular.media,
    top: d.top.media,
    manhwa: d.manhwa.media,
    releasing: d.releasing.media,
  };
}

export async function mangaSearch(search: string) {
  const q = `query ($search: String) { Page(perPage: 30) { media(type: MANGA, search: $search, isAdult: false, sort: SEARCH_MATCH) { ${MEDIA} } } }`;
  const d = await gql<{ Page: { media: AlMedia[] } }>(q, { search });
  return d.Page.media;
}

export async function mangaDetail(id: number) {
  const q = `query ($id: Int) { Media(id: $id, type: MANGA) {
    ${MEDIA} description(asHtml: false) popularity favourites source siteUrl
    staff(perPage: 4, sort: RELEVANCE) { edges { role node { name { full } } } }
    characters(perPage: 12, sort: [ROLE, RELEVANCE]) { edges { role node { id name { full } image { large } } } }
    recommendations(perPage: 12, sort: RATING_DESC) { nodes { mediaRecommendation { ${MEDIA} } } }
  } }`;
  const d = await gql<{ Media: AlMangaDetail }>(q, { id });
  return d.Media;
}

/** Anime lists for the Explore tab. */
export async function exploreAnime() {
  const now = new Date();
  const month = now.getMonth() + 1;
  const season = month <= 3 ? 'WINTER' : month <= 6 ? 'SPRING' : month <= 9 ? 'SUMMER' : 'FALL';
  const q = `query ($season: MediaSeason, $year: Int) {
    seasonal: Page(perPage: 20) { media(type: ANIME, season: $season, seasonYear: $year, sort: POPULARITY_DESC, isAdult: false) { ${MEDIA} } }
    upcoming: Page(perPage: 20) { media(type: ANIME, status: NOT_YET_RELEASED, sort: POPULARITY_DESC, isAdult: false) { ${MEDIA} } }
    top: Page(perPage: 20) { media(type: ANIME, sort: SCORE_DESC, isAdult: false) { ${MEDIA} } }
    movies: Page(perPage: 20) { media(type: ANIME, format: MOVIE, sort: POPULARITY_DESC, isAdult: false) { ${MEDIA} } }
  }`;
  const d = await gql<PageOf<'seasonal' | 'upcoming' | 'top' | 'movies'>>(q, { season, year: now.getFullYear() });
  return { season: `${season[0]}${season.slice(1).toLowerCase()} ${now.getFullYear()}`, seasonal: d.seasonal.media, upcoming: d.upcoming.media, top: d.top.media, movies: d.movies.media };
}

/** Every episode airing between two unix times (seconds), oldest first. */
export async function airing(from: number, to: number) {
  const q = `query ($from: Int, $to: Int, $page: Int) { Page(page: $page, perPage: 50) {
    pageInfo { hasNextPage }
    airingSchedules(airingAt_greater: $from, airingAt_lesser: $to, sort: TIME) { id airingAt episode media { ${MEDIA} isAdult } }
  } }`;
  const out: AlAiring[] = [];
  for (let page = 1; page <= 4; page++) {
    const d = await gql<{ Page: { pageInfo: { hasNextPage: boolean }; airingSchedules: AlAiring[] } }>(q, { from, to, page });
    out.push(...d.Page.airingSchedules);
    if (!d.Page.pageInfo.hasNextPage) break;
  }
  return out.filter((a) => !a.media.isAdult);
}

/** A random popular anime id for the shuffle button. */
export async function randomAnimeId() {
  const page = 1 + Math.floor(Math.random() * 40);
  const q = `query ($page: Int) { Page(page: $page, perPage: 50) { media(type: ANIME, sort: POPULARITY_DESC, isAdult: false, format_in: [TV, MOVIE, ONA, OVA]) { id } } }`;
  const d = await gql<{ Page: { media: { id: number }[] } }>(q, { page });
  const list = d.Page.media;
  if (!list.length) throw new Error('No anime found');
  return list[Math.floor(Math.random() * list.length)].id;
}

/** AniList's per-episode list from streaming sites: "Episode 3 - Title" + thumbnail. */
export async function streamingEpisodes(id: number) {
  const q = `query ($id: Int) { Media(id: $id, type: ANIME) { streamingEpisodes { title thumbnail } } }`;
  const d = await gql<{ Media: { streamingEpisodes: { title: string | null; thumbnail: string | null }[] | null } | null }>(q, { id });
  return d.Media?.streamingEpisodes ?? [];
}

/** The next TV/ONA part of a show (its SEQUEL), for shows the server joins into one season. */
export async function sequelOf(id: number): Promise<number | null> {
  const q = `query ($id: Int) { Media(id: $id, type: ANIME) { relations { edges { relationType node { id type format } } } } }`;
  const d = await gql<{ Media: { relations: { edges: { relationType: string; node: { id: number; type: string; format: string | null } }[] } } | null }>(q, { id });
  const edge = d.Media?.relations.edges.find((e) => e.relationType === 'SEQUEL' && e.node.type === 'ANIME' && (e.node.format === 'TV' || e.node.format === 'ONA'));
  return edge?.node.id ?? null;
}
