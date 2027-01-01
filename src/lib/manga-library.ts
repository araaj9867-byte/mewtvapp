import { queueChange } from './outbox';
import { createStore } from './store';

/** Manga saved on the device, with the reading list each one is in. Syncs with AniList when signed in there. */
export const MANGA_STATUSES = ['reading', 'planning', 'completed', 'paused', 'dropped'] as const;
export type MangaStatus = (typeof MANGA_STATUSES)[number];
export type SavedManga = {
  id: number;
  title: string;
  cover: string | null;
  format: string | null;
  status: MangaStatus;
  /** Chapters read, and how many there are. */
  progress?: number;
  total?: number | null;
  at: number;
  synced?: boolean;
  entryId?: number;
};

const store = createStore<SavedManga[]>('mewtv.manga-library.v1', []);
if (store.get().some((m) => !m.at)) {
  const now = Date.now();
  store.set(store.get().map((m, n) => ({ ...m, at: m.at || now - n * 1000 })));
}

export const getMangaLibrary = store.get;
export const setMangaLibrary = store.set;
export const useMangaLibrary = store.use;
export const useInMangaLibrary = (id: number) => store.use().some((m) => m.id === id);

export function toggleMangaLibrary(m: Pick<SavedManga, 'id' | 'title' | 'cover' | 'format' | 'total'>) {
  const old = store.get().find((i) => i.id === m.id);
  if (old) return removeFromMangaLibrary(old);
  store.set([{ ...m, status: 'planning', at: Date.now() }, ...store.get()]);
  queueChange({ list: 'manga', id: String(m.id), status: true });
}

function patch(id: number, next: Partial<SavedManga>) {
  const old = store.get().find((m) => m.id === id);
  if (!old) return;
  store.set([{ ...old, ...next, at: Date.now() }, ...store.get().filter((m) => m !== old)]);
  queueChange({ list: 'manga', id: String(id), ...(next.status ? { status: true } : {}), ...(next.progress !== undefined ? { progress: true, exact: true } : {}) });
}

export const setMangaStatus = (m: SavedManga, status: MangaStatus) => patch(m.id, status === 'completed' && m.total ? { status, progress: m.total } : { status });
export const setMangaProgress = (m: SavedManga, progress: number) => patch(m.id, { progress: Math.max(0, m.total ? Math.min(progress, m.total) : progress) });

export function removeFromMangaLibrary(m: SavedManga) {
  store.set(store.get().filter((i) => i.id !== m.id));
  queueChange({ list: 'manga', id: String(m.id), remove: true, entryId: m.entryId });
}
