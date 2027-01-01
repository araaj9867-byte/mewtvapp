import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { AppHeader, useCollapsibleHeader } from '@/components/app-header';
import { AniListMark, GoogleMark } from '@/components/brand-marks';
import { openDetail } from '@/components/cards';
import { Icon } from '@/components/icon';
import { DownloadsTab, HistoryTab, PosterTab, type Tile } from '@/components/library-lists';
import { StatusSheet, UnderlineTabs } from '@/components/library-parts';
import { PROVIDER_NAME, useAccount, useIsGuest } from '@/lib/auth';
import { useHistory } from '@/lib/history';
import { MANGA_STATUSES, removeFromMangaLibrary, setMangaProgress, setMangaStatus, useMangaLibrary, type MangaStatus } from '@/lib/manga-library';
import { setAppMode, useAppMode } from '@/lib/mode';
import { enterSide } from '@/lib/side';
import { syncNow, useSync } from '@/lib/sync';
import { LIBRARY_STATUSES, progressLine, progressOf, removeFromLibrary, setLibraryProgress, setLibraryStatus, statusOf, useWatchlist, watchedOf, type LibraryStatus } from '@/lib/watchlist';
import { colors, radius } from '@/theme';

const TABS = [
  { key: 'watchlist', label: 'Watchlist' },
  { key: 'anime', label: 'Anime' },
  { key: 'manga', label: 'Manga' },
  { key: 'history', label: 'History' },
  { key: 'downloads', label: 'Downloads' },
] as const;
type Tab = (typeof TABS)[number]['key'];
const TABS_H = 44;

/** Everything that is yours: films and series, anime, manga, what you watched and what is on the phone. */
export default function LibraryScreen() {
  const mode = useAppMode();
  const account = useAccount();
  const history = useHistory();
  const titles = useWatchlist();
  const manga = useMangaLibrary();
  const sub = useStatusLine();
  const [tab, setTab] = useState<Tab>(mode === 'anime' ? 'anime' : 'watchlist');
  const [editing, setEditing] = useState<string | null>(null);

  // Switching Movies / Anime elsewhere turns this page to the matching list.
  const [lastMode, setLastMode] = useState(mode);
  if (lastMode !== mode) {
    setLastMode(mode);
    if (tab === 'watchlist' || tab === 'anime') setTab(mode === 'anime' ? 'anime' : 'watchlist');
  }

  const hdr = useCollapsibleHeader(TABS_H);
  const { reset } = hdr;
  useEffect(() => reset(), [tab, reset]);

  const tiles = useMemo(
    () =>
      titles.map(
        (i): Tile & { side: string } => ({
          key: `${i.side}:${i.id}`,
          side: i.side,
          title: i.title,
          cover: i.posterUrl,
          line: progressLine(i, history),
          status: statusOf(i, history),
          progress: progressOf(i, history),
          at: i.at,
          open: () => {
            enterSide(i);
            openDetail(i);
          },
        }),
      ),
    [titles, history],
  );
  const mangaTiles = useMemo(
    () =>
      manga.map(
        (m): Tile => ({
          key: `manga:${m.id}`,
          title: m.title,
          cover: m.cover,
          line: m.progress ? (m.total ? `${m.progress} of ${m.total} read` : `${m.progress} read`) : m.total ? `${m.total} chapters` : 'Manga',
          status: m.status,
          progress: m.total && m.progress ? Math.min(1, m.progress / m.total) : 0,
          at: m.at,
          open: () => router.push({ pathname: '/manga/[id]', params: { id: String(m.id) } }),
        }),
      ),
    [manga],
  );

  const title = titles.find((i) => `${i.side}:${i.id}` === editing);
  const book = manga.find((m) => `manga:${m.id}` === editing);
  const close = () => setEditing(null);
  const frame = { top: hdr.height, scrollProps: hdr.scrollProps, lead: <AccountNote tab={tab} /> };
  const browse = (side: 'movies' | 'anime', to: '/explore' | '/manga') => () => {
    setAppMode(side);
    router.navigate(to);
  };

  return (
    <View style={s.root}>
      {tab === 'watchlist' && (
        <PosterTab
          key="watchlist"
          tiles={tiles.filter((t) => t.side === 'movies')}
          statuses={LIBRARY_STATUSES}
          word={['title', 'titles']}
          onEdit={setEditing}
          frame={frame}
          empty={{ icon: ['bookmark', 'bookmark_add'], title: 'Your watchlist is empty', body: 'Tap “Add to library” on a movie or series and it waits for you here.', action: 'Find something to watch', onAction: browse('movies', '/explore') }}
        />
      )}
      {tab === 'anime' && (
        <PosterTab
          key="anime"
          tiles={tiles.filter((t) => t.side === 'anime')}
          statuses={LIBRARY_STATUSES}
          word={['anime', 'anime']}
          onEdit={setEditing}
          frame={frame}
          empty={{ icon: ['play.tv', 'live_tv'], title: 'No anime saved yet', body: account ? `Anime you add here or on ${account.provider === 'anilist' ? 'AniList' : 'mewtv.cc'} shows up in this list.` : 'Tap “Add to library” on an anime to follow it here.', action: 'Browse anime', onAction: browse('anime', '/explore') }}
        />
      )}
      {tab === 'manga' && (
        <PosterTab
          key="manga"
          tiles={mangaTiles}
          statuses={MANGA_STATUSES}
          word={['manga', 'manga']}
          onEdit={setEditing}
          frame={frame}
          empty={{ icon: ['book', 'menu_book'], title: 'No manga saved yet', body: 'Tap “Add to library” on a manga to keep track of what you read.', action: 'Browse manga', onAction: browse('anime', '/manga') }}
        />
      )}
      {tab === 'history' && <HistoryTab frame={frame} accountName={account?.provider === 'google' ? 'your MewTV account' : undefined} />}
      {tab === 'downloads' && <DownloadsTab frame={frame} />}

      <AppHeader title="Library" subtitle={sub} collapse={hdr}>
        <UnderlineTabs tabs={[...TABS]} value={tab} onChange={setTab} />
      </AppHeader>

      <StatusSheet<LibraryStatus>
        title={title?.title ?? null}
        statuses={LIBRARY_STATUSES}
        current={title && statusOf(title, history)}
        counter={title && title.side === 'anime' && title.contentType !== 'movie' ? { label: 'Episodes watched', value: watchedOf(title, history).seen, total: watchedOf(title, history).total, onChange: (v) => setLibraryProgress(title, v) } : undefined}
        onPick={(st) => {
          if (title) setLibraryStatus(title, st);
          close();
        }}
        onRemove={() => {
          if (title) removeFromLibrary(title);
          close();
        }}
        onClose={close}
      />
      <StatusSheet<MangaStatus>
        title={book?.title ?? null}
        statuses={MANGA_STATUSES}
        current={book?.status}
        counter={book && { label: 'Chapters read', value: book.progress ?? 0, total: book.total, onChange: (v) => setMangaProgress(book, v) }}
        onPick={(st) => {
          if (book) setMangaStatus(book, st);
          close();
        }}
        onRemove={() => {
          if (book) removeFromMangaLibrary(book);
          close();
        }}
        onClose={close}
      />
    </View>
  );
}

/** Under "Library": whose it is and whether it is up to date. */
function useStatusLine() {
  const account = useAccount();
  const { busy, at, problem } = useSync();
  if (!account) return 'Saved on this phone';
  const name = PROVIDER_NAME[account.provider];
  if (account.expired) return `${name} sign-in ran out`;
  if (busy) return `Syncing with ${name}…`;
  if (problem) return problem === 'offline' ? 'Offline. Changes are sent later' : `Couldn’t sync with ${name}`;
  return at ? `Synced with ${name}` : `Signed in with ${name}`;
}

/** One line above the list, only when there is something to do about the account. */
function AccountNote({ tab }: { tab: Tab }) {
  const account = useAccount();
  const guest = useIsGuest();
  const { problem, busy } = useSync();
  if (account?.expired) return <Note title="Sign in again to keep syncing" onPress={() => router.push('/account')} />;
  if (account && problem === 'failed' && !busy) return <Note title="Last sync didn’t work" action="Try again" onPress={() => void syncNow()} />;
  if (account || guest || tab === 'downloads') return null;
  return (
    <Note
      title="Sync your library"
      body="Sign in with AniList or Google"
      lead={
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <AniListMark size={20} />
          <GoogleMark size={19} />
        </View>
      }
      onPress={() => router.push('/account')}
    />
  );
}

function Note({ title, body, lead, action, onPress }: { title: string; body?: string; lead?: React.ReactNode; action?: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [s.note, pressed && { backgroundColor: colors.cardHigh }]} accessibilityRole="button">
      {lead}
      <View style={{ flex: 1, gap: 1 }}>
        <Text style={s.noteTitle}>{title}</Text>
        {!!body && <Text style={s.noteBody}>{body}</Text>}
      </View>
      {action ? <Text style={s.noteAction}>{action}</Text> : <Icon ios="chevron.right" md="chevron_right" size={18} color={colors.muted} />}
    </Pressable>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  note: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingHorizontal: 14, paddingVertical: 10, borderRadius: radius.md, backgroundColor: colors.card },
  noteTitle: { fontSize: 14, fontWeight: '500', color: colors.text },
  noteBody: { fontSize: 12.5, color: colors.muted },
  noteAction: { fontSize: 13, fontWeight: '500', color: colors.text },
});
