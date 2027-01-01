import { ANIME_THEMES, fetchAnimeTheme } from './anime-themes';
import type { Theme, ThemeSort } from './feed';
import { fetchTmdbTheme, TMDB_THEMES } from './tmdb-themes';

export const findTheme = (kind: string, key: string): Theme | undefined => [...TMDB_THEMES, ...ANIME_THEMES].find((t) => t.kind === kind && t.key === key);

export const fetchTheme = (theme: Theme, sort: ThemeSort, page: number) => (theme.kind === 'anime' ? fetchAnimeTheme : fetchTmdbTheme)(theme, sort, page);
