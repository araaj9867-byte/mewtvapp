import { Image } from 'expo-image';
import { router } from 'expo-router';
import { memo, useMemo, useState, type ComponentProps, type ReactNode } from 'react';
import { Animated, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { confirmAction } from '@/lib/confirm';
import { formatBytes, useDownloads, type DownloadItem } from '@/lib/downloads';
import { clearHistory, useHistory, type HistoryEntry } from '@/lib/history';
import { setAppMode } from '@/lib/mode';
import { colors, layout, radius } from '@/theme';
import { ContinueRow } from './continue-row';
import { DownloadCard } from './download-card';
import { Icon } from './icon';
import { ListBar, StatusChips, STATUS_LABEL } from './library-parts';
import { EmptyState } from './states';

/** Space for the floating header, and its scroll handler. The plain pages (/history, /downloads) leave it out. */
export type Frame = { top?: number; scrollProps?: object; lead?: ReactNode };

function useFrame({ top = 2, scrollProps, lead }: Frame) {
  const insets = useSafeAreaInsets();
  return {
    props: { ...scrollProps, showsVerticalScrollIndicator: false, contentContainerStyle: { paddingHorizontal: layout.gutter, paddingTop: top + 14, paddingBottom: insets.bottom + 40, gap: 12 } },
    lead,
  };
}

// ── Posters: Watchlist, Anime, Manga ───────────────────────────────────
export type Tile = {
  key: string;
  title: string;
  cover: string | null;
  /** "4 of 12 watched" */
  line: string;
  status: string;
  /** 0 to 1, drawn along the bottom of the poster. */
  progress: number;
  at: number;
  open: () => void;
};

type Empty = Pick<ComponentProps<typeof EmptyState>, 'icon' | 'title' | 'body' | 'action' | 'onAction'>;

export function PosterTab({ tiles, statuses, word, empty, onEdit, frame }: { tiles: Tile[]; statuses: readonly string[]; word: [string, string]; empty: Empty; onEdit: (key: string) => void; frame: Frame }) {
  const { width } = useWindowDimensions();
  const [filter, setFilter] = useState('all');
  const [byName, setByName] = useState(false);
  const { props, lead } = useFrame(frame);
  const cols = width >= 700 ? 5 : width >= 520 ? 4 : 3;
  const cardW = Math.floor((width - layout.gutter * 2 - (cols - 1) * layout.grid) / cols);

  const counts: Record<string, number> = { all: tiles.length };
  tiles.forEach((t) => (counts[t.status] = (counts[t.status] ?? 0) + 1));
  const active = counts[filter] ? filter : 'all'; // the last title left this list
  const shown = useMemo(() => {
    const list = active === 'all' ? tiles : tiles.filter((t) => t.status === active);
    return [...list].sort((a, b) => (byName ? a.title.localeCompare(b.title) : b.at - a.at));
  }, [tiles, active, byName]);

  return (
    <Animated.FlatList
      {...props}
      key={cols}
      data={shown}
      numColumns={cols}
      keyExtractor={(t) => t.key}
      columnWrapperStyle={{ gap: layout.grid, marginBottom: 6 }}
      initialNumToRender={cols * 4}
      windowSize={7}
      ListHeaderComponent={
        <View style={s.head}>
          {lead}
          {tiles.length > 0 && (
            <>
              <StatusChips items={['all', ...statuses]} value={active} counts={counts} onChange={setFilter} />
              <ListBar count={`${shown.length} ${shown.length === 1 ? word[0] : word[1]}`} action={byName ? 'A to Z' : 'Latest first'} icon={<Icon ios="arrow.up.arrow.down" md="swap_vert" size={16} color={colors.textDim} />} onAction={() => setByName(!byName)} />
            </>
          )}
        </View>
      }
      ListEmptyComponent={<EmptyState {...empty} />}
      renderItem={({ item }) => <PosterTile tile={item} width={cardW} onEdit={onEdit} />}
    />
  );
}

const PosterTile = memo(function PosterTile({ tile, width, onEdit }: { tile: Tile; width: number; onEdit: (key: string) => void }) {
  const label = STATUS_LABEL[tile.status];
  return (
    <View style={{ width }}>
      <Pressable onPress={tile.open} onLongPress={() => onEdit(tile.key)} style={({ pressed }) => pressed && { opacity: 0.85 }} accessibilityRole="button" accessibilityLabel={`${tile.title}. ${tile.line}`}>
        <View style={[s.cover, { width, height: width * 1.5 }]}>
          {tile.cover ? (
            <Image source={tile.cover} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} recyclingKey={tile.key} />
          ) : (
            <Text style={s.noCover} numberOfLines={4}>
              {tile.title}
            </Text>
          )}
          {tile.progress > 0 && (
            <View style={s.track}>
              <View style={[s.fill, { width: `${Math.round(tile.progress * 100)}%` }]} />
            </View>
          )}
        </View>
        <Text style={s.title} numberOfLines={1}>
          {tile.title}
        </Text>
        <Text style={s.line} numberOfLines={1}>
          {tile.line}
        </Text>
      </Pressable>
      <Pressable onPress={() => onEdit(tile.key)} hitSlop={{ bottom: 6 }} style={({ pressed }) => [s.status, pressed && { opacity: 0.6 }]} accessibilityRole="button" accessibilityLabel={`${tile.title} is in ${label}. Change`}>
        <Text style={s.statusText} numberOfLines={1}>
          {label}
        </Text>
        <Icon ios="chevron.down" md="expand_more" size={15} color={colors.textDim} />
      </Pressable>
    </View>
  );
});

// ── History ────────────────────────────────────────────────────────────
type HistoryRow = { head: string } | { entry: HistoryEntry };
const SIDE_LABELS = ['all', 'movies', 'anime'] as const;

function dayOf(at: number) {
  const midnight = new Date().setHours(0, 0, 0, 0);
  if (at >= midnight) return 'Today';
  if (at >= midnight - 86_400_000) return 'Yesterday';
  if (at >= midnight - 6 * 86_400_000) return 'This week';
  return 'Earlier';
}

export function HistoryTab({ frame, accountName }: { frame: Frame; accountName?: string }) {
  const history = useHistory();
  const [side, setSide] = useState<(typeof SIDE_LABELS)[number]>('all');
  const { props, lead } = useFrame(frame);
  const counts: Record<string, number> = { all: history.length };
  history.forEach((e) => (counts[e.side] = (counts[e.side] ?? 0) + 1));
  const active = counts[side] ? side : 'all';
  const shown = active === 'all' ? history : history.filter((e) => e.side === active);

  const rows: HistoryRow[] = [];
  let day = '';
  shown.forEach((entry) => {
    const d = dayOf(entry.watchedAt);
    if (d !== day) rows.push({ head: (day = d) });
    rows.push({ entry });
  });

  const clear = () =>
    confirmAction(
      'Clear watch history?',
      accountName ? `Everything you watched is removed from this phone, and the anime also from ${accountName}.` : 'Everything you watched is removed from this phone. Your saved titles stay.',
      'Clear',
      clearHistory,
    );

  return (
    <Animated.FlatList
      {...props}
      data={rows}
      keyExtractor={(r) => ('head' in r ? r.head : `${r.entry.side}:${r.entry.id}`)}
      ListHeaderComponent={
        <View style={s.head}>
          {lead}
          {!!counts.movies && !!counts.anime && <StatusChips items={SIDE_LABELS} value={active} counts={counts} onChange={setSide} />}
          {history.length > 0 && <ListBar count={`${shown.length} ${shown.length === 1 ? 'title' : 'titles'}`} action="Clear all" danger onAction={clear} />}
        </View>
      }
      ListEmptyComponent={
        <EmptyState
          icon={['clock.arrow.circlepath', 'history']}
          title="Nothing watched yet"
          body="Everything you play shows up here, so you can carry on where you stopped."
          action="Find something to watch"
          onAction={() => router.navigate('/explore')}
        />
      }
      renderItem={({ item }) => ('head' in item ? <Text style={s.day}>{item.head}</Text> : <ContinueRow entry={item.entry} />)}
    />
  );
}

// ── Downloads ──────────────────────────────────────────────────────────
type DownloadRow = { head: string } | { item: DownloadItem };

export function DownloadsTab({ frame }: { frame: Frame }) {
  const items = useDownloads();
  const { props, lead } = useFrame(frame);
  const ready = items.filter((d) => d.status === 'completed');
  const going = items.filter((d) => d.status !== 'completed');
  const bytes = ready.reduce((n, d) => n + (d.totalBytes || d.bytesWritten || 0), 0);
  const rows: DownloadRow[] = [
    ...(going.length ? [{ head: 'In progress' }, ...going.map((item) => ({ item }))] : []),
    ...(ready.length ? [{ head: 'Ready to watch' }, ...ready.map((item) => ({ item }))] : []),
  ];
  return (
    <Animated.FlatList
      {...props}
      data={rows}
      keyExtractor={(r) => ('head' in r ? r.head : r.item.id)}
      ListHeaderComponent={
        <View style={s.head}>
          {lead}
          {items.length > 0 && <ListBar count={[`${ready.length} ready offline`, bytes > 0 ? `${formatBytes(bytes)} used` : null].filter(Boolean).join(' · ')} />}
        </View>
      }
      ListEmptyComponent={
        <EmptyState
          icon={['arrow.down.circle', 'download_for_offline']}
          title="No downloads yet"
          body="Tap Download on a movie, an episode or a whole season to watch it without internet."
          action="Find something to download"
          onAction={() => {
            setAppMode('movies'); // only films and series can be downloaded
            router.navigate('/explore');
          }}
        />
      }
      renderItem={({ item }) => ('head' in item ? <Text style={s.day}>{item.head}</Text> : <DownloadCard item={item.item} />)}
    />
  );
}

const hair = StyleSheet.hairlineWidth;

const s = StyleSheet.create({
  head: { gap: 12 },
  cover: { borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.card, borderWidth: hair, borderColor: colors.border, justifyContent: 'center' },
  noCover: { padding: 10, textAlign: 'center', fontSize: 12.5, fontWeight: '700', color: colors.muted },
  track: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 4, backgroundColor: 'rgba(0,0,0,0.6)' },
  fill: { height: 4, backgroundColor: colors.text },
  title: { marginTop: 8, fontSize: 13, lineHeight: 17, fontWeight: '600', color: colors.text },
  line: { marginTop: 2, fontSize: 11.5, color: colors.muted, fontVariant: ['tabular-nums'] },
  status: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 2, minHeight: 32, paddingRight: 8 },
  statusText: { fontSize: 12.5, fontWeight: '700', color: colors.textDim },
  day: { marginTop: 8, fontSize: 15, fontWeight: '800', letterSpacing: -0.2, color: colors.text },
});
