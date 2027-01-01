import { createStore } from './store';

/** What was searched for on this phone, newest first. */
const store = createStore<string[]>('mewtv.searches.v1', []);
const MAX = 8;
const same = (a: string) => (b: string) => a.toLowerCase() === b.toLowerCase();

export const useSearches = () => store.use();

export function rememberSearch(text: string) {
  const q = text.trim();
  if (q.length < 2) return;
  const old = store.get();
  if (old[0] === q) return;
  store.set([q, ...old.filter((x) => !same(q)(x))].slice(0, MAX));
}

export const forgetSearch = (q: string) => store.set(store.get().filter((x) => x !== q));
export const clearSearches = () => store.set([]);
