import type { MediaItem } from './types';
import { createStore } from './store';

/** "Continue Watching": the last episode opened for each show, newest first. */
export type HistoryEntry = Pick<MediaItem, 'id' | 'slug' | 'title' | 'posterUrl' | 'backdropUrl' | 'contentType' | 'format'> & {
  episode: number;
  season: number;
  totalEpisodes?: number;
  watchedAt: number;
};

const store = createStore<HistoryEntry[]>('mewtv.history.v1', []);

export function recordWatch(m: MediaItem, episode: number, season: number, totalEpisodes?: number) {
  const prev = store.get();
  const top = prev[0];
  if (top && top.id === m.id && top.episode === episode && top.season === season) return;
  const entry: HistoryEntry = {
    id: m.id,
    slug: m.slug,
    title: m.title,
    posterUrl: m.posterUrl,
    backdropUrl: m.backdropUrl,
    contentType: m.contentType,
    format: m.format,
    episode,
    season,
    totalEpisodes,
    watchedAt: Date.now(),
  };
  store.set([entry, ...prev.filter((e) => e.id !== m.id)].slice(0, 60));
}

export const removeFromHistory = (id: string) => store.set(store.get().filter((e) => e.id !== id));
export const clearHistory = () => store.set([]);
export const useHistory = store.use;
