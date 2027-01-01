import { createStore } from './store';

/** Choices made inside the player; they stay for the next episode and the next start. */
export type PlayerPrefs = {
  subSize: number;
  subColor: number;
  subBg: number;
  subEdge: number;
  subBold: boolean;
  /** Caption label, null = off, undefined = not chosen yet (English when there is one). */
  subtitle?: string | null;
  language?: string;
  dataSaver: boolean;
  /** Last quality picked by hand; undefined = the best one. */
  quality?: string;
  /** Crop the picture to fill the screen instead of showing black bars. */
  fill: boolean;
};

export const SUB_STYLE_DEFAULT = { subSize: 1, subColor: 0, subBg: 0, subEdge: 0, subBold: true };

const store = createStore<PlayerPrefs>('mewtv.player.v1', { ...SUB_STYLE_DEFAULT, dataSaver: false, fill: false });

export const usePlayerPrefs = store.use;
export const setPlayerPrefs = (patch: Partial<PlayerPrefs>) => store.set({ ...store.get(), ...patch });
