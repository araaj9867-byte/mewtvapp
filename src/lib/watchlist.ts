import { useSyncExternalStore } from 'react';
import type { HistoryEntry } from './history';
import { getAppMode, type AppMode } from './mode';
import { queueChange } from './outbox';
import { sideOf } from './side';
import { createStore } from './store';
import type { MediaItem } from './types';

/** Library lists, as on AniList. */
export const LIBRARY_STATUSES = ['watching', 'planning', 'completed', 'paused', 'dropped'] as const;
export type LibraryStatus = (typeof LIBRARY_STATUSES)[number];

/** A saved film, series or anime. Kept on the phone; anime also syncs with the signed-in account. */
export type LibraryItem = Pick<MediaItem, 'id' | 'slug' | 'title' | 'posterUrl' | 'backdropUrl' | 'contentType' | 'releaseYear' | 'rating' | 'genres' | 'format' | 'subEpisodes' | 'dubEpisodes'> & {
  overview: string;
  side: AppMode;
  /** Set by the user or the account; when missing it is worked out from watch history. */
  status?: LibraryStatus;
  /** Episodes watched, and how many there are. */
  progress?: number;
  total?: number | null;
  /** When it was added or last changed; the list is newest first. */
  at: number;
  /** The signed-in account has this title. */
  synced?: boolean;
  entryId?: number;
};

const store = createStore<LibraryItem[]>('mewtv.watchlist.v1', []);

// Lists saved before titles carried their side and date.
if (store.get().some((i) => !i.side || !i.at)) {
  const now = Date.now();
  store.set(store.get().map((i, n) => ({ ...i, side: sideOf(i), at: i.at || now - n * 1000 })));
}

export const getWatchlist = store.get;
export const setWatchlist = store.set;
export const useWatchlist = store.use;

const same = (side: AppMode, id: string) => (i: LibraryItem) => i.id === id && i.side === side;

export function useInWatchlist(id: string, side: AppMode) {
  const get = () => store.get().some(same(side, id));
  return useSyncExternalStore(store.subscribe, get, get);
}

export function toggleWatchlist(m: MediaItem, side: AppMode = getAppMode()) {
  const old = store.get().find(same(side, m.id));
  if (old) return removeFromLibrary(old);
  const total = (m as { numberOfEpisodes?: number }).numberOfEpisodes;
  const item: LibraryItem = {
    id: m.id,
    slug: m.slug,
    title: m.title,
    overview: '',
    posterUrl: m.posterUrl,
    backdropUrl: m.backdropUrl,
    contentType: m.contentType,
    releaseYear: m.releaseYear,
    rating: m.rating,
    genres: m.genres?.slice(0, 2) ?? [],
    format: m.format,
    subEpisodes: m.subEpisodes,
    dubEpisodes: m.dubEpisodes,
    side,
    total: side === 'anime' ? total : undefined,
    at: Date.now(),
  };
  store.set([item, ...store.get()]);
  if (side === 'anime') queueChange({ list: 'anime', id: item.id, contentType: item.contentType, status: true });
}

/** Changes a title and sends what changed to the account. */
function patch(item: Pick<LibraryItem, 'id' | 'side'>, next: Partial<LibraryItem>, exact = false) {
  const old = store.get().find(same(item.side, item.id));
  if (!old) return;
  store.set([{ ...old, ...next, at: Date.now() }, ...store.get().filter((i) => i !== old)]);
  if (item.side !== 'anime') return;
  queueChange({
    list: 'anime',
    id: old.id,
    contentType: old.contentType,
    ...(next.status ? { status: true } : {}),
    ...(next.progress !== undefined ? { progress: true, exact } : {}),
  });
}

/** Completed also means every episode was watched, as on AniList. */
export const setLibraryStatus = (item: LibraryItem, status: LibraryStatus) => patch(item, status === 'completed' && item.total ? { status, progress: item.total } : { status }, true);

export const setLibraryProgress = (item: LibraryItem, progress: number) => patch(item, { progress: Math.max(0, item.total ? Math.min(progress, item.total) : progress) }, true);

export function removeFromLibrary(item: LibraryItem) {
  store.set(store.get().filter((i) => !same(item.side, item.id)(i)));
  if (item.side === 'anime') queueChange({ list: 'anime', id: item.id, contentType: item.contentType, remove: true, entryId: item.entryId });
}

/** Opening episode 5 means 4 are done. Only moves forward, and only for anime already in the library. */
export function noteEpisode(id: string, episode: number) {
  const item = store.get().find(same('anime', id));
  if (!item) return;
  const progress = episode - 1;
  const more = progress > (item.progress ?? 0);
  const starts = item.status === 'planning';
  if (more || starts) patch(item, { ...(more ? { progress } : {}), ...(starts ? { status: 'watching' as const } : {}) });
}

const entryOf = (item: LibraryItem, history: HistoryEntry[]) => history.find((e) => e.id === item.id && e.side === item.side);

/** The list a title is in: the user's choice, else Watching / Completed from history, else Planning. */
export function statusOf(item: LibraryItem, history: HistoryEntry[]): LibraryStatus {
  if (item.status) return item.status;
  const h = entryOf(item, history);
  if (!h) return 'planning';
  if (h.contentType === 'movie' || h.format === 'MOVIE') return 'watching';
  return item.side === 'anime' && h.totalEpisodes && h.episode >= h.totalEpisodes ? 'completed' : 'watching';
}

/** Episodes watched and how many there are, counting what history knows too. */
export function watchedOf(item: LibraryItem, history: HistoryEntry[]) {
  const h = item.side === 'anime' ? entryOf(item, history) : undefined;
  const total = item.total || h?.totalEpisodes || null;
  const seen = Math.max(item.progress ?? 0, h ? h.episode - 1 : 0);
  return { seen: total ? Math.min(seen, total) : seen, total };
}

/** "4 of 12 watched" for anime, "On S2 · E4" for a series, else "2024 · Movie". */
export function progressLine(item: LibraryItem, history: HistoryEntry[]) {
  const isFilm = item.contentType === 'movie' || item.format === 'MOVIE';
  const h = entryOf(item, history);
  if (!isFilm && item.side === 'anime') {
    const { seen, total } = watchedOf(item, history);
    if (seen) return total ? `${seen} of ${total} watched` : `${seen} watched`;
  }
  if (!isFilm && item.side === 'movies' && h) return `On S${h.season} · E${h.episode}`;
  const kind = isFilm ? 'Movie' : item.side === 'movies' || !item.format || item.format === 'TV' ? 'TV' : item.format.replace('_', ' ');
  return [item.releaseYear, kind].filter(Boolean).join(' · ');
}

/** 0 to 1 when the number of episodes is known. */
export function progressOf(item: LibraryItem, history: HistoryEntry[]) {
  const { seen, total } = watchedOf(item, history);
  return item.side === 'anime' && total ? seen / total : 0;
}
