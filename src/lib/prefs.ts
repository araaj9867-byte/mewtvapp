import { createStore } from './store';

/** Player defaults chosen on the Account screen. */
export type Prefs = {
  server: 'anixo' | 'vidcloud';
  track: 'sub' | 'dub';
  autoSkip: boolean;
  autoNext: boolean;
  name: string;
};

const store = createStore<Prefs>('mewtv.prefs.v1', { server: 'vidcloud', track: 'sub', autoSkip: true, autoNext: true, name: '' });

export const getPrefs = store.get;
export const usePrefs = store.use;
export const setPref = <K extends keyof Prefs>(key: K, value: Prefs[K]) => store.set({ ...store.get(), [key]: value });
