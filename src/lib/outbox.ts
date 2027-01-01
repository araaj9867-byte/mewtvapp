import { getAccount } from './auth';
import { createStore } from './store';
import type { ContentType } from './types';

/**
 * Changes made on this phone that the signed-in account (AniList or MewTV)
 * doesn't have yet. They wait here while there is no internet; lib/sync.ts
 * sends them. Only what changed is noted; the values are read when sending.
 */
export type Change = {
  list: 'anime' | 'manga' | 'history';
  id: string;
  contentType?: ContentType;
  status?: boolean;
  progress?: boolean;
  /** Progress the user typed in (may go down), not one that came from watching. */
  exact?: boolean;
  remove?: boolean;
  /** AniList's id for the list entry; needed to delete it. */
  entryId?: number;
  tries?: number;
};

const store = createStore<Change[]>('mewtv.outbox.v1', []);

export const getOutbox = store.get;
export const setOutbox = store.set;
export const onOutbox = store.subscribe;
export const keyOf = (c: Pick<Change, 'list' | 'id'>) => `${c.list}:${c.id}`;

export function queueChange(change: Change) {
  const account = getAccount();
  if (!account) return; // a guest's titles are sent when they sign in
  if (change.list === 'manga' && account.provider !== 'anilist') return; // mewtv.cc keeps no manga list
  if (change.list === 'history' && account.provider !== 'google') return; // AniList keeps no history
  const all = store.get();
  const old = all.find((c) => keyOf(c) === keyOf(change));
  const merged = old && !change.remove && !old.remove ? { ...old, ...change, tries: 0 } : change;
  store.set([...all.filter((c) => c !== old), merged]);
}
