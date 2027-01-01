import { useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { AniListError, coverOf, gql, MEDIA, titleOf, type AlMedia } from './anilist';
import { ANIME_API_BASE } from './api';
import { getAccount, getToken, markExpired, onAccount, signOut, type Account } from './auth';
import { getHistory, setHistory, type HistoryEntry } from './history';
import { getMangaLibrary, setMangaLibrary, type MangaStatus, type SavedManga } from './manga-library';
import { getOutbox, keyOf, onOutbox, queueChange, setOutbox, type Change } from './outbox';
import { createStore } from './store';
import type { ContentType } from './types';
import { getWatchlist, setWatchlist, statusOf, type LibraryItem, type LibraryStatus } from './watchlist';

/**
 * Keeps the library and the signed-in account the same.
 *
 *   AniList: anime and manga lists, both ways, straight from the phone.
 *   Google:  the MewTV account on mewtv.cc: anime list and anime history.
 *
 * Order: send this phone's changes, read the account's lists, then send titles
 * only this phone has. The account wins for titles both have, except for
 * changes still waiting to be sent. Films and series stay on the phone, because
 * neither account has a list for them.
 */

const STALE_MS = 10 * 60_000;

// ── State for the screens ──────────────────────────────────────────────
type Problem = 'offline' | 'failed' | null;
type SyncState = { busy: boolean; at: number; problem: Problem };
const saved = createStore<{ at: number; user: string }>('mewtv.sync.v1', { at: 0, user: '' });
let state: SyncState = { busy: false, at: saved.get().at, problem: null };
const listeners = new Set<() => void>();
function setState(next: Partial<SyncState>) {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};
export const useSync = () => useSyncExternalStore(subscribe, () => state, () => state);

class SignedOut extends Error {}
class Refused extends Error {} // the account said no to this one change

// ── AniList ────────────────────────────────────────────────────────────
type AlStatus = 'CURRENT' | 'PLANNING' | 'COMPLETED' | 'PAUSED' | 'DROPPED' | 'REPEATING';
type AlEntry = { id: number; status: AlStatus | null; progress: number | null; updatedAt: number | null; media: AlMedia | null };

const FROM_AL = { CURRENT: 'watching', REPEATING: 'watching', PLANNING: 'planning', COMPLETED: 'completed', PAUSED: 'paused', DROPPED: 'dropped' } as const;
const TO_AL: Record<LibraryStatus | MangaStatus, AlStatus> = { watching: 'CURRENT', reading: 'CURRENT', planning: 'PLANNING', completed: 'COMPLETED', paused: 'PAUSED', dropped: 'DROPPED' };

async function al<T>(token: string, query: string, variables: Record<string, unknown>) {
  try {
    return await gql<T>(query, variables, token);
  } catch (e) {
    if (e instanceof AniListError) {
      if (e.status === 401) throw new SignedOut();
      if (e.status >= 400 && e.status < 500 && e.status !== 429) throw new Refused(e.message);
    }
    throw e;
  }
}

async function aniListEntries(userId: string, token: string, type: 'ANIME' | 'MANGA') {
  const q = `query ($userId: Int, $type: MediaType, $chunk: Int) { MediaListCollection(userId: $userId, type: $type, chunk: $chunk, perChunk: 500) {
    hasNextChunk lists { entries { id status progress updatedAt media { ${MEDIA} } } }
  } }`;
  const out = new Map<number, AlEntry>(); // a title can be in several custom lists
  for (let chunk = 1; chunk <= 20; chunk++) {
    const d = await al<{ MediaListCollection: { hasNextChunk: boolean | null; lists: { entries: AlEntry[] | null }[] | null } | null }>(token, q, { userId: Number(userId), type, chunk });
    // No list at all is a fault, not an empty list: taking it as empty would clear the library.
    if (!d.MediaListCollection?.lists) throw new Error('AniList sent no list');
    d.MediaListCollection.lists.forEach((l) => l.entries?.forEach((e) => e.media && out.set(e.media.id, e)));
    if (!d.MediaListCollection.hasNextChunk) break;
  }
  return [...out.values()];
}

async function aniListEntry(token: string, mediaId: number) {
  const d = await al<{ Media: { mediaListEntry: { id: number; progress: number | null } | null } | null }>(token, 'query ($id: Int) { Media(id: $id) { mediaListEntry { id progress } } }', { id: mediaId });
  return d.Media?.mediaListEntry ?? null;
}

/** Sends one change; resolves to AniList's entry id. */
async function sendToAniList(token: string, c: Change): Promise<number | undefined> {
  const mediaId = Number(c.id);
  if (c.remove) {
    const entryId = c.entryId ?? (await aniListEntry(token, mediaId))?.id;
    if (entryId) await al(token, 'mutation ($id: Int) { DeleteMediaListEntry(id: $id) { deleted } }', { id: entryId });
    return undefined;
  }
  const item = c.list === 'manga' ? getMangaLibrary().find((m) => m.id === mediaId) : getWatchlist().find((i) => i.side === 'anime' && i.id === c.id);
  if (!item) return undefined;
  const status = c.list === 'manga' ? (item as SavedManga).status : statusToSend(item as LibraryItem);
  let progress = c.progress ? item.progress : undefined;
  // Watching here never lowers a number that is further along on AniList.
  if (progress !== undefined && !c.exact) {
    const there = (await aniListEntry(token, mediaId))?.progress ?? 0;
    if (there >= progress) progress = undefined;
  }
  if (!c.status && progress === undefined) return item.entryId;
  const d = await al<{ SaveMediaListEntry: { id: number } }>(token, 'mutation ($mediaId: Int, $status: MediaListStatus, $progress: Int) { SaveMediaListEntry(mediaId: $mediaId, status: $status, progress: $progress) { id } }', {
    mediaId,
    ...(c.status ? { status: TO_AL[status] } : {}),
    ...(progress !== undefined ? { progress } : {}),
  });
  return d.SaveMediaListEntry.id;
}

// ── MewTV account (Google) ─────────────────────────────────────────────
async function mew<T>(token: string, path: string, method = 'GET', body?: object): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 20000);
  try {
    const res = await fetch(`${ANIME_API_BASE}${path}`, {
      method,
      signal: ctrl.signal,
      headers: { Accept: 'application/json', Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    if (res.status === 401) throw new SignedOut();
    if (res.status >= 400 && res.status < 500 && res.status !== 429) throw new Refused(`MewTV answered ${res.status}`);
    if (!res.ok) throw new Error(`MewTV answered ${res.status}`);
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

type MewTitle = { contentId: string; contentType: ContentType; title: string; posterUrl: string | null; backdropUrl: string | null; releaseYear: number | null; rating: number };
type MewListItem = MewTitle & { status?: string; progress?: number | null; createdAt: string; totalEpisodes?: number | null };
type MewHistoryItem = MewTitle & { season: number | null; episode: number | null; lastWatched: string };

async function sendToMew(token: string, c: Change) {
  const id = { contentId: c.id, contentType: c.contentType ?? 'tv' };
  const path = c.list === 'history' ? '/api/library/history' : '/api/library/watchlist';
  if (c.remove) return void (await mew(token, path, 'DELETE', id));
  if (c.list === 'history') {
    const e = getHistory().find((h) => h.side === 'anime' && h.id === c.id);
    if (e) await mew(token, path, 'POST', { ...id, season: e.season, episode: e.episode, progress: 0, duration: 0 });
    return;
  }
  const item = getWatchlist().find((i) => i.side === 'anime' && i.id === c.id);
  if (!item) return;
  await mew(token, path, 'POST', { ...id, ...(c.status ? { status: statusToSend(item) } : {}), ...(c.progress && item.progress !== undefined ? { progress: item.progress } : {}) });
}

// ── Both ───────────────────────────────────────────────────────────────
/** A list worked out from history is a guess, so a guess never says "completed". */
function statusToSend(item: LibraryItem): LibraryStatus {
  if (item.status) return item.status;
  return statusOf(item, getHistory()) === 'planning' ? 'planning' : 'watching';
}

const isCurrent = (account: Account) => getAccount()?.userId === account.userId && getAccount()?.provider === account.provider;

async function sendChanges(account: Account, token: string) {
  while (isCurrent(account)) {
    const change = getOutbox()[0];
    if (!change) return;
    const done = () => setOutbox(getOutbox().filter((c) => c !== change));
    try {
      if (account.provider === 'anilist') {
        const entryId = await sendToAniList(token, change);
        if (!change.remove) markSynced(change, entryId);
      } else {
        await sendToMew(token, change);
        if (!change.remove) markSynced(change);
      }
      done();
    } catch (e) {
      if (!(e instanceof Refused)) throw e;
      done(); // e.g. the title no longer exists there; trying again won't help
    }
  }
}

function markSynced(c: Change, entryId?: number) {
  const mark = <T extends { synced?: boolean; entryId?: number }>(i: T): T => ({ ...i, synced: true, entryId: entryId ?? i.entryId });
  if (c.list === 'anime') setWatchlist(getWatchlist().map((i) => (i.side === 'anime' && i.id === c.id ? mark(i) : i)));
  if (c.list === 'manga') setMangaLibrary(getMangaLibrary().map((m) => (String(m.id) === c.id ? mark(m) : m)));
}

const waiting = () => new Map(getOutbox().map((c) => [keyOf(c), c]));
const newest = <T extends { at: number }>(list: T[]) => list.sort((a, b) => b.at - a.at);

/** The account's anime list over this phone's. */
function mergeAnime(remote: LibraryItem[]) {
  const pending = waiting();
  const local = getWatchlist();
  const mine = new Map(local.filter((i) => i.side === 'anime').map((i) => [i.id, i]));
  const merged = remote
    .filter((r) => !pending.get(`anime:${r.id}`)?.remove)
    .map((r) => {
      const old = mine.get(r.id);
      const change = pending.get(`anime:${r.id}`);
      if (!old) return r;
      return {
        ...r,
        slug: old.slug ?? r.slug,
        backdropUrl: r.backdropUrl ?? old.backdropUrl,
        posterUrl: r.posterUrl ?? old.posterUrl,
        total: r.total ?? old.total,
        ...(change ? { at: old.at } : {}),
        ...(change?.status ? { status: old.status } : {}),
        ...(change?.progress ? { progress: old.progress } : {}),
      };
    });
  const there = new Set(remote.map((r) => r.id));
  // Gone from the account: gone here too. Never sent: keep, it goes up next.
  const onlyHere = local.filter((i) => i.side !== 'anime' || (!there.has(i.id) && (!i.synced || pending.has(`anime:${i.id}`))));
  setWatchlist(newest([...merged, ...onlyHere]));
}

function mergeManga(remote: SavedManga[]) {
  const pending = waiting();
  const local = getMangaLibrary();
  const mine = new Map(local.map((m) => [m.id, m]));
  const merged = remote
    .filter((r) => !pending.get(`manga:${r.id}`)?.remove)
    .map((r) => {
      const old = mine.get(r.id);
      const change = pending.get(`manga:${r.id}`);
      if (!old || !change) return r;
      return { ...r, at: old.at, ...(change.status ? { status: old.status } : {}), ...(change.progress ? { progress: old.progress } : {}) };
    });
  const there = new Set(remote.map((r) => r.id));
  setMangaLibrary(newest([...merged, ...local.filter((m) => !there.has(m.id) && (!m.synced || pending.has(`manga:${m.id}`)))]));
}

/** For each title, whichever side watched it last. */
function mergeHistory(remote: HistoryEntry[]) {
  const pending = waiting();
  const there = new Map(remote.filter((r) => !pending.get(`history:${r.id}`)?.remove).map((r) => [r.id, r]));
  const local = getHistory().filter((e) => e.side !== 'anime' || there.has(e.id) || !e.remote);
  const kept = local.map((e) => {
    const r = e.side === 'anime' ? there.get(e.id) : undefined;
    if (!r) return e;
    there.delete(e.id);
    return r.watchedAt > e.watchedAt && !pending.has(`history:${e.id}`) ? { ...e, season: r.season, episode: r.episode, watchedAt: r.watchedAt } : e;
  });
  setHistory([...kept, ...there.values()]);
}

async function readAniList(account: Account, token: string) {
  const anime = await aniListEntries(account.userId, token, 'ANIME');
  const manga = await aniListEntries(account.userId, token, 'MANGA');
  if (!isCurrent(account)) return;
  mergeAnime(
    anime.map(({ media, ...e }) => ({
      id: String(media!.id),
      title: titleOf(media!),
      overview: '',
      posterUrl: coverOf(media!),
      backdropUrl: media!.bannerImage,
      contentType: media!.format === 'MOVIE' ? 'movie' : 'tv',
      releaseYear: media!.startDate?.year ?? null,
      rating: media!.averageScore ? media!.averageScore / 10 : 0,
      genres: media!.genres.slice(0, 2),
      format: media!.format ?? undefined,
      side: 'anime',
      status: FROM_AL[e.status ?? 'PLANNING'],
      progress: e.progress ?? 0,
      total: media!.episodes,
      at: (e.updatedAt ?? 0) * 1000,
      synced: true,
      entryId: e.id,
    })),
  );
  mergeManga(
    manga.map(({ media, ...e }) => {
      const status = FROM_AL[e.status ?? 'PLANNING'];
      return {
        id: media!.id,
        title: titleOf(media!),
        cover: coverOf(media!),
        format: media!.format,
        status: status === 'watching' ? 'reading' : status,
        progress: e.progress ?? 0,
        total: media!.chapters,
        at: (e.updatedAt ?? 0) * 1000,
        synced: true,
        entryId: e.id,
      };
    }),
  );
}

/** mewtv.cc answers before every title's name is loaded; such titles keep what the phone knows. */
const named = (t: MewTitle) => t.title !== 'Loading…' && !t.title.startsWith('Title #');

async function readMew(account: Account, token: string) {
  let list = await mew<{ watchlist: MewListItem[]; pending?: number }>(token, '/api/library/watchlist');
  if (list.pending) {
    await new Promise((done) => setTimeout(done, 3000));
    list = await mew(token, '/api/library/watchlist');
  }
  const { history } = await mew<{ history: MewHistoryItem[] }>(token, '/api/library/history');
  if (!isCurrent(account)) return;
  // This address also answers "empty" when the server has a fault, so ask the export before clearing a library.
  if (!list.watchlist.length && getWatchlist().some((i) => i.synced)) {
    const all = await mew<{ watchlist?: unknown[] }>(token, '/api/library/export');
    if (all.watchlist?.length !== 0) throw new Error('MewTV sent no list');
  }
  const known = new Map(getWatchlist().filter((i) => i.side === 'anime').map((i) => [i.id, i]));
  const base = (t: MewTitle) => ({ id: t.contentId, contentType: t.contentType, title: named(t) ? t.title : (known.get(t.contentId)?.title ?? t.title), posterUrl: t.posterUrl, backdropUrl: t.backdropUrl, side: 'anime' as const });
  mergeAnime(
    list.watchlist.map((t) => ({
      ...base(t),
      overview: '',
      releaseYear: t.releaseYear,
      rating: t.rating,
      genres: [],
      format: t.contentType === 'movie' ? 'MOVIE' : undefined,
      status: t.status === 'rewatching' ? 'watching' : ((t.status as LibraryStatus | undefined) ?? 'planning'),
      progress: t.progress ?? 0,
      total: t.totalEpisodes ?? null,
      at: known.get(t.contentId)?.at ?? Date.parse(t.createdAt),
      synced: true,
    })),
  );
  if (history.length) mergeHistory(history.map((t) => ({ ...base(t), format: t.contentType === 'movie' ? 'MOVIE' : undefined, season: t.season ?? 1, episode: t.episode ?? 1, watchedAt: Date.parse(t.lastWatched), remote: true })));
}

/** Titles saved before signing in, or while this phone was a guest. */
function queueOnlyHere(account: Account) {
  getWatchlist().forEach((i) => {
    if (i.side === 'anime' && !i.synced) queueChange({ list: 'anime', id: i.id, contentType: i.contentType, status: true, ...(i.progress ? { progress: true } : {}) });
  });
  if (account.provider === 'anilist') getMangaLibrary().forEach((m) => !m.synced && queueChange({ list: 'manga', id: String(m.id), status: true, ...(m.progress ? { progress: true } : {}) }));
}

let running: Promise<void> | null = null;

/** Sends and reads everything. `quiet`: only if the last time was a while ago. */
export function syncNow(quiet = false): Promise<void> {
  const account = getAccount();
  if (!account || account.expired) return Promise.resolve();
  if (quiet && Date.now() - state.at < STALE_MS && !getOutbox().length) return Promise.resolve();
  running ??= run(account).finally(() => (running = null));
  return running;
}

async function run(account: Account) {
  const token = getToken();
  if (!token) return markExpired();
  setState({ busy: true, problem: null });
  try {
    await sendChanges(account, token);
    await (account.provider === 'anilist' ? readAniList(account, token) : readMew(account, token));
    if (isCurrent(account)) {
      queueOnlyHere(account);
      await sendChanges(account, token);
      const at = Date.now();
      saved.set({ at, user: `${account.provider}:${account.userId}` });
      setState({ at });
    }
  } catch (e) {
    if (e instanceof SignedOut) {
      if (isCurrent(account)) markExpired();
    } else {
      // fetch fails with a TypeError (or an abort) when there is no connection.
      const offline = e instanceof TypeError || (e as Error).name === 'AbortError';
      setState({ problem: offline ? 'offline' : 'failed' });
    }
  } finally {
    setState({ busy: false });
  }
}

/** Signs out, after a last try (4 s at most) to send what is still waiting. */
export async function leaveAccount() {
  if (getOutbox().length) await Promise.race([syncNow(), new Promise((done) => setTimeout(done, 4000))]);
  await signOut();
}

/** After signing out, titles that belong to the account leave the phone; guest titles, films and history stay. */
function forgetAccount() {
  setOutbox([]);
  setWatchlist(getWatchlist().filter((i) => !i.synced));
  setMangaLibrary(getMangaLibrary().filter((m) => !m.synced));
  setHistory(getHistory().filter((e) => !e.remote));
  saved.set({ at: 0, user: '' });
  setState({ at: 0, problem: null });
}

/** Mounted once, in the root layout: on start, on coming back to the app, after signing in and after each change. */
export function useAutoSync() {
  useEffect(() => {
    const who = () => {
      const a = getAccount();
      return a ? `${a.provider}:${a.userId}` : '';
    };
    const check = () => {
      if (saved.get().user && saved.get().user !== who()) forgetAccount();
      if (!who()) return;
      if (!saved.get().user) {
        saved.set({ at: 0, user: who() });
        void syncNow();
      } else void syncNow(true);
    };
    check();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const offOutbox = onOutbox(() => {
      if (!getOutbox().length || running) return;
      clearTimeout(timer);
      timer = setTimeout(() => void sendSoon(), 1500); // several taps, one go
    });
    const offAccount = onAccount(check);
    const app = AppState.addEventListener('change', (s) => s === 'active' && check());
    return () => {
      clearTimeout(timer);
      offOutbox();
      offAccount();
      app.remove();
    };
  }, []);
}

/** Only sends; reading the whole account again after every tap would use up AniList's limit. */
async function sendSoon() {
  const account = getAccount();
  const token = getToken();
  if (!account || account.expired || !token || running) return;
  running = sendChanges(account, token)
    .then(() => setState({ problem: null }))
    .catch((e: unknown) => {
      if (e instanceof SignedOut) markExpired();
      else setState({ problem: e instanceof TypeError ? 'offline' : 'failed' });
    })
    .finally(() => (running = null));
  await running;
}
