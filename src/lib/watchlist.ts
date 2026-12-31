import { useSyncExternalStore } from 'react';
import type { HistoryEntry } from './history';
import type { MediaItem } from './types';
import { kv } from './storage';

/** Watchlist saved on the device (the website's list needs a login; the app keeps its own). */
const KEY = 'mewtv.watchlist.v1';
type Saved = Pick<MediaItem, 'id' | 'slug' | 'title' | 'posterUrl' | 'backdropUrl' | 'contentType' | 'releaseYear' | 'rating' | 'genres' | 'format' | 'subEpisodes' | 'dubEpisodes'> & {
  overview: string;
  /** Set by the user; when missing it is worked out from watch history. */
  status?: LibraryStatus;
};

/** Library lists, as on AniList / MAL. */
export const LIBRARY_STATUSES = ['watching', 'planning', 'completed', 'paused', 'dropped'] as const;
export type LibraryStatus = (typeof LIBRARY_STATUSES)[number];
export type LibraryItem = Saved;

let items: Saved[] = load();
const listeners = new Set<() => void>();

function load(): Saved[] {
  try {
    const raw = kv.get(KEY);
    return raw ? (JSON.parse(raw) as Saved[]) : [];
  } catch {
    return [];
  }
}

function commit(next: Saved[]) {
  items = next;
  kv.set(KEY, JSON.stringify(next));
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export function toggleWatchlist(m: MediaItem) {
  if (items.some((i) => i.id === m.id)) return commit(items.filter((i) => i.id !== m.id));
  const saved: Saved = {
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
  };
  commit([saved, ...items]);
}

export const useWatchlist = () => useSyncExternalStore(subscribe, () => items, () => items);
export const useInWatchlist = (id: string) => useWatchlist().some((i) => i.id === id);

export function setLibraryStatus(id: string, status: LibraryStatus) {
  commit(items.map((i) => (i.id === id ? { ...i, status } : i)));
}

export const removeFromLibrary = (id: string) => commit(items.filter((i) => i.id !== id));

/** The list a title is in: the user's choice, else Watching / Completed from history, else Planning. */
export function statusOf(item: Saved, history: HistoryEntry[]): LibraryStatus {
  if (item.status) return item.status;
  const h = history.find((e) => e.id === item.id);
  if (!h) return 'planning';
  return h.totalEpisodes && h.episode >= h.totalEpisodes ? 'completed' : 'watching';
}
