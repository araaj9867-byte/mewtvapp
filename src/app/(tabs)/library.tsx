import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAccount } from '@/lib/auth';
import { formatBytes, useDownloads } from '@/lib/downloads';
import { useHistory } from '@/lib/history';
import { setAppMode } from '@/lib/mode';
import { MANGA_STATUSES, removeFromMangaLibrary, setMangaStatus, useMangaLibrary, type MangaStatus, type SavedManga } from '@/lib/manga-library';
import { LIBRARY_STATUSES, removeFromLibrary, setLibraryStatus, statusOf, useWatchlist, type LibraryItem, type LibraryStatus } from '@/lib/watchlist';
import { colors } from '@/theme';
import { AppHeader, useCollapsibleHeader } from '@/components/app-header';
import { PosterCard } from '@/components/cards';
import { Icon } from '@/components/icon';
import { LinkRow, ShortcutTile, STATUS_LABEL, StatusChips, StatusSheet, UnderlineTabs } from '@/components/library-parts';
import { AniListTile, MalTile } from '@/components/sign-in';
import { EmptyState } from '@/components/states';

type Kind = 'anime' | 'manga';
const ANIME_FILTERS = ['all', ...LIBRARY_STATUSES] as const;
const MANGA_FILTERS = ['all', ...MANGA_STATUSES] as const;
type AnimeFilter = (typeof ANIME_FILTERS)[number];
type MangaFilter = (typeof MANGA_FILTERS)[number];

const TABS_H = 46; // Watchlist / Manga tabs under the header

/** Your lists on this phone: things to watch and manga, sorted into Watching / Planning / … */
export default function LibraryScreen() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const account = useAccount();
  const history = useHistory();
  const downloads = useDownloads();
  const anime = useWatchlist();
  const manga = useMangaLibrary();
  const [kind, setKind] = useState<Kind>('anime');
  const [animeFilter, setAnimeFilter] = useState<AnimeFilter>('all');
  const [mangaFilter, setMangaFilter] = useState<MangaFilter>('all');
  const [editAnime, setEditAnime] = useState<LibraryItem | null>(null);
  const [editManga, setEditManga] = useState<SavedManga | null>(null);
  const hdr = useCollapsibleHeader(TABS_H);
  const { reset } = hdr;
  useEffect(() => reset(), [kind, reset]);

  const cols = width >= 700 ? 5 : width >= 520 ? 4 : 3;
  const cardW = Math.floor((width - 32 - (cols - 1) * 10) / cols);

  // Counts per list
  const animeStatus = new Map(anime.map((a) => [a.id, statusOf(a, history)]));
  const animeCounts: Record<string, number> = { all: anime.length };
  animeStatus.forEach((st) => (animeCounts[st] = (animeCounts[st] ?? 0) + 1));
  const mangaCounts: Record<string, number> = { all: manga.length };
  manga.forEach((m) => (mangaCounts[m.status] = (mangaCounts[m.status] ?? 0) + 1));

  const animeShown = animeFilter === 'all' ? anime : anime.filter((a) => animeStatus.get(a.id) === animeFilter);
  const mangaShown = mangaFilter === 'all' ? manga : manga.filter((m) => m.status === mangaFilter);

  const activeDls = downloads.filter((d) => d.status === 'downloading' || d.status === 'queued').length;
  const savedDls = downloads.filter((d) => d.status === 'completed');
  const savedBytes = savedDls.reduce((acc, d) => acc + (d.totalBytes || d.bytesWritten || 0), 0);
  const dlSubtitle =
    activeDls > 0
      ? `${activeDls} downloading`
      : savedDls.length > 0
        ? `${savedDls.length} saved · ${formatBytes(savedBytes)}`
        : 'Watch offline';

  const top = (
    <View style={s.top}>
      {kind === 'anime' && (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <ShortcutTile
            icon={<Icon ios="clock.arrow.circlepath" md="history" size={22} />}
            title="History"
            subtitle={history.length ? `${history.length} ${history.length === 1 ? 'title' : 'titles'}` : 'Nothing yet'}
            onPress={() => router.push('/history')}
          />
          <ShortcutTile icon={<Icon ios="arrow.down.circle" md="download_for_offline" size={22} />} title="Downloads" subtitle={dlSubtitle} onPress={() => router.push('/downloads')} />
        </View>
      )}
      {!account && (
        <LinkRow
          lead={
            <View style={{ flexDirection: 'row', gap: 4 }}>
              <AniListTile size={22} />
              <MalTile size={22} />
            </View>
          }
          title="Sync with AniList or MyAnimeList"
          onPress={() => router.push('/account')}
        />
      )}
      {/* Nothing saved: no lists to filter yet. */}
      {kind === 'anime'
        ? anime.length > 0 && <StatusChips items={ANIME_FILTERS} value={animeFilter} counts={animeCounts} onChange={setAnimeFilter} />
        : manga.length > 0 && <StatusChips items={MANGA_FILTERS} value={mangaFilter} counts={mangaCounts} onChange={setMangaFilter} />}
    </View>
  );

  const listProps = {
    ...hdr.scrollProps,
    numColumns: cols,
    contentContainerStyle: { paddingHorizontal: 16, paddingTop: hdr.height + 14, paddingBottom: insets.bottom + 40, gap: 16 },
    ListHeaderComponent: top,
  };

  return (
    <View style={s.root}>
      {kind === 'anime' ? (
        <Animated.FlatList
          {...listProps}
          key={`anime-${cols}`}
          data={animeShown}
          keyExtractor={(m) => m.id}
          columnWrapperStyle={animeShown.length ? { gap: 10 } : undefined}
          ListEmptyComponent={
            <EmptyState
              icon={['books.vertical', 'collections_bookmark']}
              title={anime.length ? `Nothing in ${STATUS_LABEL[animeFilter]}` : 'Your watchlist is empty'}
              body={anime.length ? 'Tap the list name under a title to move it here.' : 'Tap “Add to library” on any movie, show or anime to save it here.'}
              action={anime.length ? 'Show all' : 'Find something to watch'}
              onAction={() => (anime.length ? setAnimeFilter('all') : router.navigate('/explore'))}
            />
          }
          renderItem={({ item }) => (
            <View style={{ width: cardW, gap: 6 }}>
              <PosterCard item={item as Parameters<typeof PosterCard>[0]['item']} width={cardW} lines={1} />
              <StatusPill label={STATUS_LABEL[animeStatus.get(item.id) ?? 'planning']} onPress={() => setEditAnime(item)} />
            </View>
          )}
        />
      ) : (
        <Animated.FlatList
          {...listProps}
          key={`manga-${cols}`}
          data={mangaShown}
          keyExtractor={(m) => String(m.id)}
          columnWrapperStyle={mangaShown.length ? { gap: 10 } : undefined}
          ListEmptyComponent={
            <EmptyState
              icon={['book', 'menu_book']}
              title={manga.length ? `Nothing in ${STATUS_LABEL[mangaFilter]}` : 'Your reading list is empty'}
              body={manga.length ? 'Tap the list name under a title to move it here.' : 'Tap “Add to library” on any manga to save it here.'}
              action={manga.length ? 'Show all' : 'Browse manga'}
              onAction={() => {
                if (manga.length) return setMangaFilter('all');
                setAppMode('anime'); // the Manga tab belongs to Anime mode
                router.navigate('/manga');
              }}
            />
          }
          renderItem={({ item }) => <MangaCard item={item} width={cardW} onStatus={() => setEditManga(item)} />}
        />
      )}

      <AppHeader title="Library" collapse={hdr}>
        <UnderlineTabs
          tabs={[
            { key: 'anime', label: 'Watchlist' },
            { key: 'manga', label: 'Manga' },
          ]}
          value={kind}
          onChange={setKind}
        />
      </AppHeader>

      <StatusSheet<LibraryStatus>
        title={editAnime?.title ?? null}
        statuses={LIBRARY_STATUSES}
        current={editAnime ? animeStatus.get(editAnime.id) : undefined}
        onPick={(st) => {
          if (editAnime) setLibraryStatus(editAnime.id, st);
          setEditAnime(null);
        }}
        onRemove={() => {
          if (editAnime) removeFromLibrary(editAnime.id);
          setEditAnime(null);
        }}
        onClose={() => setEditAnime(null)}
      />
      <StatusSheet<MangaStatus>
        title={editManga?.title ?? null}
        statuses={MANGA_STATUSES}
        current={editManga?.status}
        onPick={(st) => {
          if (editManga) setMangaStatus(editManga.id, st);
          setEditManga(null);
        }}
        onRemove={() => {
          if (editManga) removeFromMangaLibrary(editManga.id);
          setEditManga(null);
        }}
        onClose={() => setEditManga(null)}
      />
    </View>
  );
}

function StatusPill({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} hitSlop={4} style={({ pressed }) => [s.pill, pressed && { opacity: 0.7 }]} accessibilityRole="button" accessibilityLabel={`List: ${label}. Change`}>
      <Text style={s.pillText} numberOfLines={1}>
        {label}
      </Text>
      <Icon ios="chevron.down" md="expand_more" size={14} color={colors.muted} />
    </Pressable>
  );
}

function MangaCard({ item, width, onStatus }: { item: SavedManga; width: number; onStatus: () => void }) {
  return (
    <View style={{ width, gap: 6 }}>
      <Pressable onPress={() => router.push({ pathname: '/manga/[id]', params: { id: String(item.id) } })} style={({ pressed }) => pressed && { opacity: 0.85 }} accessibilityRole="button" accessibilityLabel={item.title}>
        <View style={[s.cover, { width, height: width * 1.5 }]}>
          <Image source={item.cover ?? undefined} style={StyleSheet.absoluteFill} contentFit="cover" transition={180} recyclingKey={String(item.id)} />
        </View>
        <Text style={s.mangaTitle} numberOfLines={1}>
          {item.title}
        </Text>
      </Pressable>
      <StatusPill label={STATUS_LABEL[item.status]} onPress={onStatus} />
    </View>
  );
}

const hair = StyleSheet.hairlineWidth;

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  top: { gap: 12, marginBottom: 6 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 28,
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: colors.surface,
    borderWidth: hair,
    borderColor: colors.border,
  },
  pillText: { flexShrink: 1, fontSize: 12, fontWeight: '600', color: colors.textDim },
  cover: { borderRadius: 12, overflow: 'hidden', backgroundColor: colors.card },
  mangaTitle: { marginTop: 8, fontSize: 13, fontWeight: '600', lineHeight: 17, color: colors.text },
});
