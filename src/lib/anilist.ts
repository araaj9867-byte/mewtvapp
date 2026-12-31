/**
 * AniList's public GraphQL API (no key needed). The MewTV server has no manga
 * or airing-schedule endpoints, so the Manga, Schedule and Explore tabs and the
 * random-anime button read from here directly.
 */
const ENDPOINT = 'https://graphql.anilist.co';

async function gql<T>(query: string, variables: Record<string, unknown> = {}): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  try {
    const res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ query, variables }),
      signal: ctrl.signal,
    });
    const json = (await res.json()) as { data?: T; errors?: { message: string }[] };
    if (!res.ok || !json.data) throw new Error(json.errors?.[0]?.message || `AniList request failed (${res.status})`);
    return json.data;
  } finally {
    clearTimeout(timer);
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

const MEDIA = `id type title { romaji english native } coverImage { extraLarge large color } bannerImage format status averageScore genres chapters volumes episodes countryOfOrigin startDate { year }`;

export const titleOf = (m: Pick<AlMedia, 'title'>) => m.title.english || m.title.romaji || m.title.native || 'Untitled';
export const coverOf = (m: Pick<AlMedia, 'coverImage'>) => m.coverImage.extraLarge || m.coverImage.large;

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
