import { ART } from './browse-art';
import type { Theme, ThemeKind } from './feed';
import { findTheme } from './themes';

/** How a shelf on the Browse tab is drawn. */
export type ShelfLook = 'tiles' | 'cards' | 'rows' | 'eras';
export type Shelf = { title: string; look: ShelfLook; themes: Theme[] };

type Plan = [title: string, look: ShelfLook, keys: string];

const PLANS: Record<ThemeKind, Plan[]> = {
  movies: [
    ['Genres', 'tiles', 'action comedy thriller romance horror scifi crime drama adventure fantasy animation mystery family war history docs'],
    ['Studios', 'cards', 'marvel pixar yrf a24 dc disney dreamworks'],
    ['What are you in the mood for?', 'rows', 'true heist survival timetravel short gems top'],
    ['By language', 'tiles', 'hindi south punjabi korean spanish french'],
    ['By decade', 'eras', '2010s 2000s 90s 80s'],
  ],
  series: [
    ['Genres', 'tiles', 'crime comedy drama scifi mystery action docs family animation reality'],
    ['Made by', 'cards', 'netflix hbo prime apple disney'],
    ['What are you in the mood for?', 'rows', 'mini truecrime war western toons gems top'],
    ['By language', 'tiles', 'hindi korean turkish japanese spanish british'],
    ['By decade', 'eras', '2010s 2000s 90s 80s'],
  ],
  anime: [
    ['Genres', 'tiles', 'action romance isekai comedy fantasy sports adventure drama horror scifi supernatural thriller slice mystery'],
    ['Worlds', 'cards', 'samurai cyberpunk vampire martial ruins mecha school magic'],
    ['What are you in the mood for?', 'rows', 'short long calm psychological time detective music gems top'],
    ['More kinds', 'tiles', 'airing tv films ova ona donghua'],
    ['By decade', 'eras', '2010s 2000s 90s 80s'],
  ],
};

export const SHELVES = Object.fromEntries(
  Object.entries(PLANS).map(([kind, plans]) => [kind, plans.map(([title, look, keys]): Shelf => ({ title, look, themes: keys.split(' ').flatMap((k) => findTheme(kind, k) ?? []) }))]),
) as Record<ThemeKind, Shelf[]>;

/** Short names where the page's own title is too long for a tile. */
const SHORT: Record<string, string> = {
  'series-british': 'British',
  'series-spanish': 'Spanish',
  'series-turkish': 'Turkish',
  'series-netflix': 'Netflix',
  'series-hbo': 'HBO',
  'series-prime': 'Prime Video',
  'series-apple': 'Apple TV',
  'series-disney': 'Disney+',
  'series-korean': 'Korean',
  'movies-marvel': 'Marvel',
  'movies-a24': 'A24',
  'movies-disney': 'Disney',
  'movies-yrf': 'Yash Raj',
  'anime-films': 'Films',
  'anime-airing': 'Airing now',
  'anime-ova': 'OVAs',
  'anime-ona': 'Streaming',
  'anime-donghua': 'Donghua',
  'anime-mecha': 'Robots',
  'anime-ruins': 'After the end',
};

const id = (t: Theme) => `${t.kind}-${t.key}`;
export const shortName = (t: Theme) => SHORT[id(t)] ?? t.label ?? t.title;

/** The picture of a theme. Fixed on purpose: the page is complete at once, without a request per tile. */
export function artOf(t: Theme): string | undefined {
  const path = ART[id(t)];
  return path ? `https://image.tmdb.org/t/p/w500${path}` : undefined;
}
