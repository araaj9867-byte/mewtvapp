import { getAppMode, type AppMode } from './mode';
import { queueChange } from './outbox';
import { sideOf } from './side';
import { createStore } from './store';
import type { MediaItem } from './types';
import { noteEpisode } from './watchlist';

/** "Continue Watching": the last episode opened for each show, newest first. */
export type HistoryEntry = Pick<MediaItem, 'id' | 'slug' | 'title' | 'posterUrl' | 'backdropUrl' | 'contentType' | 'format'> & {
  side: AppMode;
  episode: number;
  season: number;
  totalEpisodes?: number;
  watchedAt: number;
  /** Came from the signed-in account, not from this phone. */
  remote?: boolean;
};

const MAX = 100;
const store = createStore<HistoryEntry[]>('mewtv.history.v1', []);
if (store.get().some((e) => !e.side)) store.set(store.get().map((e) => ({ ...e, side: sideOf(e) })));

export const getHistory = store.get;
export const useHistory = store.use;
export const setHistory = (next: HistoryEntry[]) => store.set([...next].sort((a, b) => b.watchedAt - a.watchedAt).slice(0, MAX));

const same = (a: Pick<HistoryEntry, 'id' | 'side'>) => (e: HistoryEntry) => e.id === a.id && e.side === a.side;

export function recordWatch(m: MediaItem, episode: number, season: number, totalEpisodes?: number) {
  const side = getAppMode();
  const prev = store.get();
  const top = prev[0];
  if (top && top.id === m.id && top.side === side && top.episode === episode && top.season === season) return;
  const entry: HistoryEntry = {
    id: m.id,
    slug: m.slug,
    title: m.title,
    posterUrl: m.posterUrl,
    backdropUrl: m.backdropUrl,
    contentType: m.contentType,
    format: m.format,
    side,
    episode,
    season,
    totalEpisodes,
    watchedAt: Date.now(),
  };
  setHistory([entry, ...prev.filter((e) => !same(entry)(e))]);
  if (side !== 'anime') return;
  noteEpisode(m.id, episode);
  queueChange({ list: 'history', id: m.id, contentType: m.contentType });
}

export function removeFromHistory(entry: HistoryEntry) {
  store.set(store.get().filter((e) => !same(entry)(e)));
  if (entry.side === 'anime') queueChange({ list: 'history', id: entry.id, contentType: entry.contentType, remove: true });
}

export function clearHistory() {
  const all = store.get();
  store.set([]);
  all.filter((e) => e.side === 'anime').forEach((e) => queueChange({ list: 'history', id: e.id, contentType: e.contentType, remove: true }));
}
