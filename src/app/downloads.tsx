import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppHeader } from '@/components/app-header';
import { Icon } from '@/components/icon';
import { EmptyState } from '@/components/states';
import { confirmAction } from '@/lib/confirm';
import {
  formatBytes,
  pauseDownload,
  removeDownload,
  resumeDownload,
  useDownloads,
  type DownloadItem,
} from '@/lib/downloads';
import { colors, radius, type } from '@/theme';

function playDownloaded(item: DownloadItem) {
  router.push({
    pathname: '/watch/[id]',
    params: {
      id: item.slug || item.mediaId,
      ep: String(item.episodeNum),
      season: String(item.seasonNum),
      fid: item.mediaId,
      local: '1',
    },
  });
}

export default function DownloadsScreen() {
  const insets = useSafeAreaInsets();
  const items = useDownloads();

  const active = items.filter((d) => d.status !== 'completed');
  const completed = items.filter((d) => d.status === 'completed');
  const totalBytes = completed.reduce((acc, d) => acc + (d.totalBytes || d.bytesWritten || 0), 0);

  return (
    <View style={s.root}>
      <AppHeader
        back
        title="Downloads"
        subtitle={[completed.length ? `${completed.length} saved` : null, totalBytes > 0 ? formatBytes(totalBytes) : null, active.length ? `${active.length} in progress` : null].filter(Boolean).join(' · ')}
      />

      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 36, gap: 22 }}
        showsVerticalScrollIndicator={false}>
        {items.length === 0 ? (
          <EmptyState
            icon={['arrow.down.circle', 'download_for_offline']}
            title="No downloads yet"
            body="Tap Download on a movie, an episode or a whole season to watch it without internet."
            action="Find something to download"
            onAction={() => router.navigate('/explore')}
          />
        ) : (
          <>
            {active.length > 0 && (
              <View style={s.section}>
                <Text style={s.sectionHdr}>In progress</Text>
                <View style={{ gap: 10 }}>
                  {active.map((item) => (
                    <DownloadCard key={item.id} item={item} />
                  ))}
                </View>
              </View>
            )}

            {completed.length > 0 && (
              <View style={s.section}>
                <Text style={s.sectionHdr}>Ready to watch</Text>
                <View style={{ gap: 10 }}>
                  {completed.map((item) => (
                    <DownloadCard key={item.id} item={item} />
                  ))}
                </View>
              </View>
            )}
          </>
        )}
      </ScrollView>
    </View>
  );
}

function DownloadCard({ item }: { item: DownloadItem }) {
  // A finished file took time and data, so ask first; an unfinished one just stops.
  const remove = () => {
    if (item.status !== 'completed') return void removeDownload(item.id);
    confirmAction('Delete this download?', `“${item.title}” will be removed from this phone. You can download it again later.`, 'Delete', () => void removeDownload(item.id));
  };
  const thumb = item.stillUrl || item.posterUrl;
  const isCompleted = item.status === 'completed';
  const isDownloading = item.status === 'downloading';
  const isPaused = item.status === 'paused';
  const isFailed = item.status === 'failed';
  const pct = Math.round(item.progress * 100);

  const subLabel =
    item.contentType === 'tv'
      ? `S${item.seasonNum} · E${item.episodeNum}${item.episodeTitle ? ` — ${item.episodeTitle}` : ''}`
      : 'Movie';

  const statusLine = isCompleted
    ? [item.quality, item.language, formatBytes(item.totalBytes || item.bytesWritten)].filter(Boolean).join(' · ')
    : isDownloading
      ? `${pct}% · ${formatBytes(item.bytesWritten)}${item.totalBytes > 0 ? ` / ${formatBytes(item.totalBytes)}` : ''}`
      : isPaused
        ? `Paused at ${pct}%`
        : isFailed
          ? item.error || 'Download failed'
          : 'Waiting in queue…';

  return (
    <Pressable
      onPress={() => playDownloaded(item)}
      disabled={!isCompleted}
      accessibilityRole="button"
      accessibilityLabel={isCompleted ? `Play ${item.title}` : item.title}
      style={({ pressed }) => [s.card, isCompleted && pressed && { opacity: 0.86 }]}>
      <View style={s.thumbWrap}>
        {thumb ? (
          <Image source={thumb} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} />
        ) : (
          <Icon ios="film" md="movie" size={22} color="rgba(255,255,255,0.3)" />
        )}
        {isCompleted && (
          <View style={s.playOverlay}>
            <Icon ios="play.fill" md="play_arrow" size={16} color="#fff" />
          </View>
        )}
      </View>

      <View style={s.cardBody}>
        <Text style={s.cardTitle} numberOfLines={1}>
          {item.title}
        </Text>
        <Text style={s.cardSub} numberOfLines={1}>
          {subLabel}
        </Text>
        <Text style={[s.cardStatus, isFailed && { color: '#f87171' }]} numberOfLines={1}>
          {statusLine}
        </Text>

        {!isCompleted && (
          <View style={s.progTrack}>
            <View
              style={[
                s.progFill,
                { width: `${Math.max(item.status === 'queued' ? 4 : 2, pct)}%` },
                isPaused && { backgroundColor: colors.muted },
                isFailed && { backgroundColor: '#f87171' },
              ]}
            />
          </View>
        )}
      </View>

      <View style={s.actions}>
        {isCompleted ? null : isDownloading ? (
          <Pressable onPress={() => void pauseDownload(item.id)} style={s.iconBtn} hitSlop={8} accessibilityLabel="Pause download">
            <Icon ios="pause.fill" md="pause" size={18} color="#fff" />
          </Pressable>
        ) : (
          <Pressable onPress={() => resumeDownload(item.id)} style={s.iconBtn} hitSlop={8} accessibilityLabel={isFailed ? 'Try download again' : 'Resume download'}>
            <Icon ios={isFailed ? 'arrow.clockwise' : 'arrow.down'} md={isFailed ? 'refresh' : 'download'} size={18} color="#fff" />
          </Pressable>
        )}
        <Pressable onPress={remove} style={s.iconBtn} hitSlop={8} accessibilityLabel="Delete download">
          <Icon ios="trash" md="delete_outline" size={18} color="rgba(255,255,255,0.6)" />
        </Pressable>
      </View>
    </Pressable>
  );
}

const hair = StyleSheet.hairlineWidth;
const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  section: { gap: 10 },
  sectionHdr: { ...type.h2, fontSize: 16 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 10,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: hair,
    borderColor: colors.border,
  },
  thumbWrap: {
    width: 96,
    height: 58,
    borderRadius: 9,
    overflow: 'hidden',
    backgroundColor: 'rgba(255,255,255,0.06)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  playOverlay: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(0,0,0,0.62)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardBody: { flex: 1, gap: 3, minWidth: 0 },
  cardTitle: { fontSize: 14, fontWeight: '700', color: colors.text },
  cardSub: { fontSize: 12, fontWeight: '500', color: 'rgba(255,255,255,0.72)' },
  cardStatus: { fontSize: 11.5, fontWeight: '500', color: colors.muted, fontVariant: ['tabular-nums'] },
  progTrack: {
    height: 3.5,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.14)',
    overflow: 'hidden',
    marginTop: 3,
  },
  progFill: { height: '100%', backgroundColor: colors.text, borderRadius: 2 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
