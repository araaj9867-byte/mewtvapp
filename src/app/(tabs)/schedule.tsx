import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useEffect, useMemo, useState } from 'react';
import { Animated, Pressable, RefreshControl, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { formatName, openAl } from '@/components/al-cards';
import { AppHeader, useCollapsibleHeader } from '@/components/app-header';
import { SectionHeading } from '@/components/bits';
import { ToggleChip } from '@/components/buttons';
import { PosterCard } from '@/components/cards';
import { EmptyState, ErrorState, Skeleton } from '@/components/states';
import { airing, coverOf, titleOf, type AlAiring } from '@/lib/anilist';
import { useAppMode } from '@/lib/mode';
import { fetchReleases } from '@/lib/tmdb';
import { colors, radius, type } from '@/theme';

const KINDS = [
  { key: 'upcoming', label: 'Upcoming Movies', title: 'Upcoming Movies', sub: 'Arriving soon in theaters' },
  { key: 'now_playing', label: 'In Theaters', title: 'Now Playing', sub: 'Latest cinema releases' },
  { key: 'tv_airing', label: 'TV On Air', title: 'TV Series Airing', sub: 'New episodes this week' },
] as const;

type ReleaseKind = (typeof KINDS)[number]['key'];

const DAY = 24 * 60 * 60 * 1000;
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const CHIPS_H = 44;

function startOfDay(d: Date) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

const timeOf = (unix: number) => new Date(unix * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

function countdown(unix: number, now: number) {
  const diff = unix * 1000 - now;
  if (diff <= 0) return 'Aired';
  const h = Math.floor(diff / 3_600_000);
  const m = Math.floor((diff % 3_600_000) / 60_000);
  return h > 0 ? `in ${h}h ${m}m` : `in ${m}m`;
}

export default function ScheduleOrReleasesScreen() {
  const mode = useAppMode();
  return mode === 'anime' ? <AnimeScheduleView /> : <ReleasesView />;
}

function ReleasesView() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [kind, setKind] = useState<ReleaseKind>('upcoming');
  const hdr = useCollapsibleHeader(CHIPS_H);

  const q = useQuery({
    queryKey: ['releases', kind],
    queryFn: () => fetchReleases(kind),
    staleTime: 10 * 60_000,
  });

  const cols = width >= 700 ? 5 : width >= 520 ? 4 : 3;
  const cardW = Math.floor((width - 32 - (cols - 1) * 10) / cols);
  const meta = KINDS.find((k) => k.key === kind) || KINDS[0];

  return (
    <View style={s.root}>
      {q.isPending ? (
        <View style={{ padding: 16, paddingTop: hdr.height + 12, flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} width={cardW} height={cardW * 1.48} />
          ))}
        </View>
      ) : q.isError ? (
        <View style={{ flex: 1, paddingTop: hdr.height }}>
          <ErrorState message="Failed to load releases." onRetry={() => q.refetch()} />
        </View>
      ) : (
        <Animated.FlatList
          {...hdr.scrollProps}
          data={q.data ?? []}
          key={cols}
          numColumns={cols}
          keyExtractor={(item) => `${item.contentType}-${item.id}`}
          columnWrapperStyle={q.data?.length ? { gap: 10 } : undefined}
          contentContainerStyle={{ padding: 16, paddingTop: hdr.height + 8, paddingBottom: insets.bottom + 84, gap: 16 }}
          refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} tintColor={colors.text} />}
          ListHeaderComponent={<SectionHeading flush title={meta.title} subtitle={meta.sub} />}
          ListEmptyComponent={<EmptyState icon={['calendar', 'event_busy']} title="No releases listed" body="Pull down to refresh, or try another tab." />}
          renderItem={({ item }) => <PosterCard item={item} width={cardW} />}
        />
      )}

      <AppHeader collapse={hdr}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips}>
          {KINDS.map((k) => (
            <ToggleChip key={k.key} label={k.label} active={kind === k.key} onPress={() => setKind(k.key)} />
          ))}
        </ScrollView>
      </AppHeader>
    </View>
  );
}

function AnimeScheduleView() {
  const insets = useSafeAreaInsets();
  const [today] = useState(() => startOfDay(new Date()));
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => new Date(today.getTime() + i * DAY)), [today]);
  const [selected, setSelected] = useState(0);
  const hdr = useCollapsibleHeader(CHIPS_H);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);

  const from = Math.floor(days[selected].getTime() / 1000);
  const q = useQuery({
    queryKey: ['airing', from],
    queryFn: () => airing(from - 1, from + 24 * 3600),
    staleTime: 10 * 60_000,
  });

  return (
    <View style={s.root}>
      {q.isPending ? (
        <View style={{ padding: 16, paddingTop: hdr.height + 8, gap: 12 }}>
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} width="100%" height={92} />
          ))}
        </View>
      ) : q.isError ? (
        <View style={{ flex: 1, paddingTop: hdr.height }}>
          <ErrorState message="Failed to load schedule. Please check your internet." onRetry={() => q.refetch()} />
        </View>
      ) : (
        <Animated.FlatList
          {...hdr.scrollProps}
          data={q.data ?? []}
          keyExtractor={(item: AlAiring) => String(item.id)}
          contentContainerStyle={{ padding: 16, paddingTop: hdr.height + 8, paddingBottom: insets.bottom + 84, gap: 10 }}
          refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} tintColor={colors.text} />}
          ListHeaderComponent={<SectionHeading flush title="Airing Schedule" subtitle="Episode release times in your timezone" />}
          ListEmptyComponent={<EmptyState icon={['calendar', 'event_busy']} title="Nothing airs on this day" body="Pick another day above to see what’s coming." />}
          renderItem={({ item }: { item: AlAiring }) => (
            <Pressable
              onPress={() => openAl(item.media)}
              style={({ pressed }) => [s.row, pressed && { opacity: 0.85 }]}
              accessibilityRole="button">
              <Image source={coverOf(item.media) ?? undefined} style={s.thumb} contentFit="cover" />
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={type.title} numberOfLines={2}>
                  {titleOf(item.media)}
                </Text>
                <Text style={type.small}>
                  {formatName(item.media)} · Ep {item.episode}
                </Text>
              </View>
              <View style={{ alignItems: 'flex-end', gap: 3 }}>
                <Text style={s.time}>{timeOf(item.airingAt)}</Text>
                <Text style={s.cd}>{countdown(item.airingAt, now)}</Text>
              </View>
            </Pressable>
          )}
        />
      )}

      <AppHeader collapse={hdr}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips}>
          {days.map((d, i) => (
            <ToggleChip
              key={d.toISOString()}
              label={i === 0 ? 'Today' : `${WEEKDAYS[d.getDay()]} ${d.getDate()}`}
              active={selected === i}
              onPress={() => setSelected(i)}
            />
          ))}
        </ScrollView>
      </AppHeader>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  chips: { paddingHorizontal: 16, paddingBottom: 8, gap: 8, alignItems: 'center' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 10,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  thumb: { width: 52, height: 74, borderRadius: radius.sm, backgroundColor: colors.surface },
  time: { fontVariant: ['tabular-nums'], fontSize: 14, fontWeight: '700', color: colors.text },
  cd: { fontVariant: ['tabular-nums'], fontSize: 12, color: colors.muted },
});
