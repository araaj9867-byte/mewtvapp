import { createStore } from './store';

/** Manga saved on the device, with the reading list each one is in. */
export const MANGA_STATUSES = ['reading', 'planning', 'completed', 'paused', 'dropped'] as const;
export type MangaStatus = (typeof MANGA_STATUSES)[number];
export type SavedManga = { id: number; title: string; cover: string | null; format: string | null; status: MangaStatus };

const store = createStore<SavedManga[]>('mewtv.manga-library.v1', []);

export const useMangaLibrary = store.use;
export const useInMangaLibrary = (id: number) => store.use().some((m) => m.id === id);

export function toggleMangaLibrary(m: Omit<SavedManga, 'status'>) {
  const list = store.get();
  if (list.some((i) => i.id === m.id)) return store.set(list.filter((i) => i.id !== m.id));
  store.set([{ ...m, status: 'planning' }, ...list]);
}

export const setMangaStatus = (id: number, status: MangaStatus) => store.set(store.get().map((m) => (m.id === id ? { ...m, status } : m)));
export const removeFromMangaLibrary = (id: number) => store.set(store.get().filter((m) => m.id !== id));
