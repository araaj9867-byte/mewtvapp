import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAccount } from '@/lib/auth';
import { useHistory } from '@/lib/history';
import { MANGA_STATUSES, removeFromMangaLibrary, setMangaStatus, useMangaLibrary, type MangaStatus, type SavedManga } from '@/lib/manga-library';
import { LIBRARY_STATUSES, removeFromLibrary, setLibraryStatus, statusOf, useWatchlist, type LibraryItem, type LibraryStatus } from '@/lib/watchlist';
import { colors } from '@/theme';
import { AppHeader, useCollapsibleHeader } from '@/components/app-header';
import { PosterCard } from '@/components/cards';
import { Icon } from '@/components/icon';
import { LibraryEmpty, ShortcutCard, STATUS_LABEL, StatusChips, StatusSheet, UnderlineTabs } from '@/components/library-parts';
import { AniListTile, MalTile } from '@/components/sign-in';

type Kind = 'anime' | 'manga';
const ANIME_FILTERS = ['all', ...LIBRARY_STATUSES] as const;
const MANGA_FILTERS = ['all', ...MANGA_STATUSES] as const;
type AnimeFilter = (typeof ANIME_FILTERS)[number];
type MangaFilter = (typeof MANGA_FILTERS)[number];

const TABS_H = 46; // Anime / Manga tabs under the header

/** Your lists on this phone: anime and manga, sorted into Watching / Planning / … */
export default function LibraryScreen() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const account = useAccount();
  const history = useHistory();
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

  const top = (
    <View style={s.top}>
      {!account && (
        <ShortcutCard
          lead={
            <View style={{ flexDirection: "row", gap: 5 }}>
              <AniListTile size={28} />
              <MalTile size={28} />
            </View>
          }
          title="Sync with AniList or MAL"
          subtitle="Sign in once for anime and manga lists"
          onPress={() => router.push('/account')}
        />
      )}
      {kind === 'anime' ? (
        <>
          <ShortcutCard
            lead={<Icon ios="clock.arrow.circlepath" md="history" size={24} color={colors.text} />}
            title="Watch history"
            subtitle={`${history.length} ${history.length === 1 ? 'title' : 'titles'}`}
            onPress={() => router.push('/history')}
          />
          <ShortcutCard
            lead={<Icon ios="arrow.down.circle.fill" md="download_for_offline" size={24} color={colors.text} />}
            title="Downloads"
            subtitle="Save episodes to watch offline"
            trailing={
              <View style={s.soon}>
                <Text style={s.soonText}>SOON</Text>
              </View>
            }
          />
          <StatusChips items={ANIME_FILTERS} value={animeFilter} counts={animeCounts} onChange={setAnimeFilter} />
        </>
      ) : (
        <StatusChips items={MANGA_FILTERS} value={mangaFilter} counts={mangaCounts} onChange={setMangaFilter} />
      )}
    </View>
  );

  const listProps = {
    ...hdr.scrollProps,
    numColumns: cols,
    contentContainerStyle: { paddingHorizontal: 16, paddingTop: hdr.height + 14, paddingBottom: insets.bottom + 40, gap: 14 },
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
            <LibraryEmpty
              title={animeFilter === 'all' ? 'Your library is empty' : `Nothing in ${STATUS_LABEL[animeFilter]}`}
              body={animeFilter === 'all' ? 'Tap "Add to library" on any anime to save it here.' : 'Tap the list name under a title to move it here.'}
            />
          }
          renderItem={({ item }) => (
            <View style={{ width: cardW, gap: 6 }}>
              <PosterCard item={item as Parameters<typeof PosterCard>[0]['item']} width={cardW} />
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
            <LibraryEmpty
              title={mangaFilter === 'all' ? 'Your library is empty' : `Nothing in ${STATUS_LABEL[mangaFilter]}`}
              body={mangaFilter === 'all' ? 'Tap "Add to library" on any manga to save it here.' : 'Tap the list name under a title to move it here.'}
            />
          }
          renderItem={({ item }) => <MangaCard item={item} width={cardW} onStatus={() => setEditManga(item)} />}
        />
      )}

      <AppHeader title="Library" collapse={hdr}>
        <UnderlineTabs
          tabs={[
            { key: 'anime', label: 'Anime' },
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
        <Text style={s.mangaTitle} numberOfLines={2}>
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
  soon: { paddingHorizontal: 8, height: 22, borderRadius: 6, justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.1)' },
  soonText: { fontSize: 10, fontWeight: '800', letterSpacing: 0.8, color: colors.textDim },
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
  cover: { borderRadius: 10, overflow: 'hidden', backgroundColor: colors.card },
  mangaTitle: { marginTop: 6, fontSize: 12.5, fontWeight: '700', lineHeight: 16, color: colors.text },
});
