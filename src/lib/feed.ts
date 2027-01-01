import type { MediaItem } from './types';

/**
 * The endless pages (Home, Series, Anime) are built from themes: "Crime series",
 * "Films of the 90s"… A theme is one section in the feed and a page of its own
 * (/browse/[kind]/[key]).
 */
export type ThemeKind = 'movies' | 'series' | 'anime';
export type Theme = {
  kind: ThemeKind;
  key: string;
  title: string;
  /** Set = also a chip on top of the page. */
  label?: string;
  subtitle?: string;
  query: Record<string, string | number | string[]>;
  /** Order the page opens with. */
  sort?: ThemeSort;
};

export const THEME_SORTS = [
  { key: 'popular', label: 'Popular' },
  { key: 'rating', label: 'Top rated' },
  { key: 'new', label: 'Newest' },
] as const;
export type ThemeSort = (typeof THEME_SORTS)[number]['key'];

export type ThemePage = { items: MediaItem[]; page: number; more: boolean };
export type Section = { key: string; title: string; subtitle?: string; items: MediaItem[]; more?: Pick<Theme, 'kind' | 'key'> };
export type FeedPage = { sections: Section[]; rest: MediaItem[]; next?: number };
export type Feed = { id: string; load: (seed: number, page: number) => Promise<FeedPage> };

export const todaySeed = () => Math.floor(Date.now() / 86_400_000);

/** Same seed, same order. The feed uses the date, so it starts differently every day. */
function shuffle<T>(list: T[], seed: number): T[] {
  const out = [...list];
  let a = seed * 2654435761;
  const rnd = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const PER_PAGE = 3;

/**
 * Three themed sections at a time (at most `count` of them in total), and when the themes are used up, one long
 * list of everything else. `loadThemes` gives null for a theme that failed.
 */
export function makeFeed(id: string, themes: Theme[], loadThemes: (themes: Theme[]) => Promise<(MediaItem[] | null)[]>, loadRest: (page: number) => Promise<ThemePage>, count = themes.length): Feed {
  const themePages = Math.ceil(count / PER_PAGE);
  return {
    id,
    async load(seed, page) {
      if (page > themePages) {
        const rest = await loadRest(page - themePages);
        return { sections: [], rest: rest.items, next: rest.more ? page + 1 : undefined };
      }
      const now = shuffle(themes, seed).slice(0, count).slice((page - 1) * PER_PAGE, page * PER_PAGE);
      const lists = await loadThemes(now);
      const sections = now.flatMap((t, i) => {
        const items = lists[i];
        return items ? [{ key: `${t.kind}-${t.key}`, title: t.title, subtitle: t.subtitle, items, more: { kind: t.kind, key: t.key } }] : [];
      });
      if (!sections.length) throw new Error('Could not load more');
      return { sections, rest: [], next: page + 1 };
    },
  };
}
