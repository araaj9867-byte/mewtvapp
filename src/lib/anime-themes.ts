import { gql, MEDIA, plain, toMediaItem, type AlMedia } from './anilist';
import { makeFeed, type Section, type Theme, type ThemePage, type ThemeSort } from './feed';
import type { HomeData, MediaItem } from './types';

const al = (key: string, title: string, query: Theme['query'], extra?: Pick<Theme, 'label' | 'subtitle' | 'sort'>): Theme => ({ kind: 'anime', key, title, query, ...extra });
const genre = (name: string) => ({ genre_in: [name] });
/** Rank = how much the tag fits the show, so One Piece doesn't land in "Samurai". */
const tag = (name: string) => ({ tag_in: [name], minimumTagRank: 75 });

const ANIME: Theme[] = [
  al('action', 'Action anime', genre('Action'), { label: 'Action' }),
  al('romance', 'Romance', genre('Romance'), { label: 'Romance' }),
  al('isekai', 'Isekai', tag('Isekai'), { label: 'Isekai', subtitle: 'Sent to another world' }),
  al('comedy', 'Comedies', genre('Comedy'), { label: 'Comedy' }),
  al('fantasy', 'Fantasy', genre('Fantasy'), { label: 'Fantasy' }),
  al('sports', 'Sports anime', genre('Sports'), { label: 'Sports' }),
  al('horror', 'Horror', genre('Horror'), { label: 'Horror' }),
  al('scifi', 'Sci-fi', genre('Sci-Fi'), { label: 'Sci-Fi' }),
  al('slice', 'Slice of life', genre('Slice of Life'), { label: 'Slice of Life' }),
  al('mystery', 'Mysteries', genre('Mystery'), { label: 'Mystery' }),
  al('psychological', 'Mind games', genre('Psychological')),
  al('mecha', 'Giant robots', genre('Mecha')),
  al('music', 'About music', genre('Music')),
  al('magic', 'Magical girls', genre('Mahou Shoujo')),
  al('calm', 'To relax with', tag('Iyashikei')),
  al('time', 'Time loops and time travel', tag('Time Manipulation')),
  al('samurai', 'Samurai', tag('Samurai')),
  al('vampire', 'Vampires', tag('Vampire')),
  al('detective', 'Detectives', tag('Detective')),
  al('cyberpunk', 'Cyberpunk', tag('Cyberpunk')),
  al('ruins', 'After the end of the world', tag('Post-Apocalyptic')),
  al('martial', 'Martial arts', tag('Martial Arts')),
  al('short', 'Finish it in a weekend', { format: 'TV', status: 'FINISHED', episodes_lesser: 14 }, { subtitle: '13 episodes or fewer' }),
  al('long', 'Long runners', { format: 'TV', episodes_greater: 150 }, { subtitle: 'More than 150 episodes' }),
  al('gems', 'Hidden gems', { averageScore_greater: 78, popularity_greater: 8000, popularity_lesser: 60000 }, { subtitle: 'Loved by the few who found them' }),
  al('90s', 'Hits of the 90s', { startDate_greater: 19900000, startDate_lesser: 20000000 }),
  al('2000s', 'Hits of the 2000s', { startDate_greater: 20000000, startDate_lesser: 20100000 }),
  al('donghua', 'From China', { countryOfOrigin: 'CN' }, { subtitle: 'Donghua' }),
];

/** Pages behind "See all" of the sections that come from the MewTV server. */
const MORE: Theme[] = [
  al('airing', 'Airing right now', { status: 'RELEASING' }),
  al('films', 'Anime films', { format: 'MOVIE' }),
  al('top', 'Highest rated', { popularity_greater: 20000 }, { sort: 'rating' }),
  al('ova', 'OVAs and specials', { format_in: ['OVA', 'SPECIAL'] }),
  al('ona', 'Made for streaming', { format: 'ONA' }),
];
/** Only on the Browse tab and as pages of their own. */
const BROWSE_ONLY: Theme[] = [
  al('adventure', 'Adventure', genre('Adventure'), { label: 'Adventure' }),
  al('drama', 'Drama', genre('Drama'), { label: 'Drama' }),
  al('supernatural', 'Supernatural', genre('Supernatural'), { label: 'Supernatural' }),
  al('thriller', 'Thrillers', genre('Thriller'), { label: 'Thriller' }),
  al('tv', 'Anime series', { format: 'TV' }, { label: 'TV series' }),
  al('school', 'School life', tag('School')),
  al('2010s', 'Hits of the 2010s', { startDate_greater: 20100000, startDate_lesser: 20200000 }),
  al('80s', 'Hits of the 80s', { startDate_greater: 19800000, startDate_lesser: 19900000 }),
];
const ALL = al('all', 'All anime', {});
const SERVER_ROWS: Record<string, string> = { classics: 'top', films: 'films', ona: 'ona', ova: 'ova' };

/** A row of the MewTV server under our own, plainer name. Its action row is left out: the feed has that section itself. */
export function serverSections(rows: HomeData['rows']): Section[] {
  return rows.flatMap((r): Section[] => {
    const theme = MORE.find((t) => t.key === SERVER_ROWS[r.key]);
    if (theme) return [{ key: `home-${r.key}`, title: theme.title, items: r.items, more: { kind: theme.kind, key: theme.key } }];
    return r.key === 'upcoming' ? [{ key: 'home-upcoming', title: 'Coming soon', subtitle: 'Save them to your list', items: r.items }] : [];
  });
}

export const ANIME_THEMES = [...ANIME, ...MORE, ...BROWSE_ONLY, ALL];
export const ANIME_CHIPS = ANIME.filter((t) => t.label);

const SORT: Record<ThemeSort, string> = { popular: 'POPULARITY_DESC', rating: 'SCORE_DESC', new: 'START_DATE_DESC' };
/** GraphQL enum values go without quotes. */
const ENUMS = new Set(['format', 'format_in', 'status']);

function args(theme: Theme, sort: ThemeSort) {
  const q: Theme['query'] = { ...theme.query };
  // A score from a handful of people says nothing.
  if (sort !== 'popular') q.popularity_greater ??= sort === 'rating' ? 5000 : 500;
  const own = Object.entries(q).map(([k, v]) => `${k}: ${ENUMS.has(k) ? (Array.isArray(v) ? `[${v.join(', ')}]` : v) : JSON.stringify(v)}`);
  return ['type: ANIME', 'isAdult: false', 'genre_not_in: ["Ecchi", "Hentai"]', ...(q.status ? [] : ['status_not: NOT_YET_RELEASED']), `sort: ${SORT[sort]}`, ...own].join(', ');
}

type Media = AlMedia & { description: string | null };
type Result = { pageInfo?: { hasNextPage: boolean }; media: Media[] };
const FIELDS = `${MEDIA} description(asHtml: false)`;
const toItem = (m: Media): MediaItem => ({ ...toMediaItem(m), overview: plain(m.description).replace(/\s*\(Source:[^)]*\)/gi, '') });

/** AniList stops at 5,000 titles per list. */
const PER_PAGE = 50;
const LAST_PAGE = Math.floor(5000 / PER_PAGE);

export async function fetchAnimeTheme(theme: Theme, sort: ThemeSort, page: number): Promise<ThemePage> {
  const d = await gql<{ Page: Result }>(`query { Page(page: ${page}, perPage: ${PER_PAGE}) { pageInfo { hasNextPage } media(${args(theme, sort)}) { ${FIELDS} } } }`);
  return { items: d.Page.media.map(toItem), page, more: !!d.Page.pageInfo?.hasNextPage && page < LAST_PAGE };
}

/** "HAIKYU!!", "HAIKYU!! 2nd Season" and "HAIKYU!! TO THE TOP" are one show: keep the first. */
function oneOfEach(items: MediaItem[]) {
  const seen = new Set<string>();
  return items.filter((m) => {
    const words = m.title
      .toLowerCase()
      .replace(/[:(].*$| -.*$|\b(\d+(st|nd|rd|th)|final|the final) season\b.*$|\bseason \d+.*$|\bpart \d+.*$/g, '')
      .replace(/[^\p{L}\p{N} ]/gu, '')
      .trim();
    const name = words.split(/\s+/).slice(0, 2).join(' ') || m.title;
    return !seen.has(name) && !!seen.add(name);
  });
}

/** One request for a few sections. AniList still counts every list in it: 30 lists a minute. */
async function loadThemes(themes: Theme[]) {
  const parts = themes.map((t, i) => `t${i}: Page(page: 1, perPage: 30) { media(${args(t, t.sort ?? 'popular')}) { ${FIELDS} } }`);
  const d = await gql<Record<string, Result>>(`query { ${parts.join('\n')} }`);
  return themes.map((_, i) => oneOfEach((d[`t${i}`]?.media ?? []).map(toItem)));
}

/** Half of the themes per day (and per refresh); after that one list of 50 titles at a time, which costs little. */
export const animeFeed = makeFeed('anime', ANIME, loadThemes, (page) => fetchAnimeTheme(ALL, 'popular', page), 14);

/** "Because you watched …" */
export async function fetchAnimeSimilar(id: string): Promise<MediaItem[]> {
  const d = await gql<{ Media: { recommendations: { nodes: { mediaRecommendation: (Media & { isAdult: boolean }) | null }[] } } }>(
    `query ($id: Int) { Media(id: $id, type: ANIME) { recommendations(perPage: 16, sort: RATING_DESC) { nodes { mediaRecommendation { ${FIELDS} isAdult } } } } }`,
    { id: Number(id) },
  );
  return d.Media.recommendations.nodes.flatMap((n) => (n.mediaRecommendation && !n.mediaRecommendation.isAdult && n.mediaRecommendation.type === 'ANIME' ? [toItem(n.mediaRecommendation)] : []));
}
