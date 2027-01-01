import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '@/components/icon';
import { NativePlayer } from '@/components/native-player';
import { fetchLiveMatches, type LiveMatch } from '@/lib/live';
import { colors } from '@/theme';

const SPORTS = [
  { key: 'all', label: 'All' },
  { key: 'cricket', label: 'Cricket' },
  { key: 'football', label: 'Football' },
  { key: 'basketball', label: 'Basketball' },
] as const;

function formatKickoff(ms: number): string {
  if (!ms) return '';
  try {
    const d = new Date(ms);
    return d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  } catch {
    return '';
  }
}

export default function LiveSportsScreen() {
  const insets = useSafeAreaInsets();
  const [sport, setSport] = useState<string>('all');
  const [activeMatch, setActiveMatch] = useState<LiveMatch | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const q = useQuery({
    queryKey: ['live-matches', sport],
    queryFn: () => fetchLiveMatches(sport),
    refetchInterval: 60_000,
  });

  const matches = (q.data ?? []).filter((m) => sport === 'all' || m.sport === sport);
  const liveNow = matches.filter((m) => m.status === 'live');
  const upcoming = matches.filter((m) => m.status === 'upcoming');
  const ended = matches.filter((m) => m.status === 'ended');

  const openMatch = (m: LiveMatch) => {
    if (m.streams.length > 0) {
      setNotice(null);
      setActiveMatch(m);
      return;
    }
    setNotice(
      m.status === 'upcoming'
        ? `${m.team1.name} vs ${m.team2.name} hasn't started yet. Stream appears when live.`
        : `No live or replay stream available for ${m.team1.name} vs ${m.team2.name}.`
    );
  };

  if (activeMatch) {
    const directStreams = activeMatch.streams.map((st, i) => ({
      url: st.url,
      type: st.type,
      quality: st.label || `Stream ${i + 1}`,
      language: 'Live',
    }));

    return (
      <View style={s.root}>
        <NativePlayer
          title={`${activeMatch.team1.name} vs ${activeMatch.team2.name}`}
          streams={directStreams}
          captions={[]}
          onBack={() => setActiveMatch(null)}
        />
      </View>
    );
  }

  return (
    <View style={s.root}>
      <View style={[s.header, { paddingTop: insets.top + 8 }]}>
        <Pressable
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
          hitSlop={10}
          style={s.backBtn}
          accessibilityLabel="Go back">
          <Icon ios="chevron.left" md="arrow_back" size={22} color={colors.text} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={s.title}>Live Sports</Text>
            {liveNow.length > 0 && (
              <View style={s.liveBadge}>
                <View style={s.liveDot} />
                <Text style={s.liveBadgeTxt}>{`${liveNow.length} LIVE`}</Text>
              </View>
            )}
          </View>
          <Text style={s.sub}>Cricket, Football & Basketball matches</Text>
        </View>
      </View>

      <View style={s.chipsWrap}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips}>
          {SPORTS.map((sp) => {
            const on = sport === sp.key;
            return (
              <Pressable key={sp.key} onPress={() => setSport(sp.key)} style={[s.chip, on && s.chipOn]}>
                <Text style={[s.chipTxt, on && s.chipTxtOn]}>{sp.label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 36, gap: 22 }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => void q.refetch()} tintColor="#fff" />}>
        {!!notice && (
          <Pressable onPress={() => setNotice(null)} style={s.noticeBar}>
            <Icon ios="info.circle" md="info" size={16} color="#93c5fd" />
            <Text style={s.noticeTxt}>{notice}</Text>
          </Pressable>
        )}
        {q.isPending ? (
          <View style={s.center}>
            <ActivityIndicator size="small" color="#0a84ff" />
            <Text style={s.statusTxt}>Loading live matches…</Text>
          </View>
        ) : q.isError ? (
          <View style={s.center}>
            <Text style={[s.statusTxt, { color: '#fca5a5' }]}>Could not load live matches.</Text>
            <Pressable onPress={() => q.refetch()} style={s.retryBtn}>
              <Text style={s.retryTxt}>Retry</Text>
            </Pressable>
          </View>
        ) : matches.length === 0 ? (
          <View style={s.center}>
            <Text style={s.statusTxt}>No matches available right now.</Text>
          </View>
        ) : (
          <>
            {liveNow.length > 0 && (
              <Section title="LIVE NOW" matches={liveNow} onOpen={openMatch} />
            )}
            {upcoming.length > 0 && (
              <Section title="UPCOMING" matches={upcoming} onOpen={openMatch} />
            )}
            {ended.length > 0 && (
              <Section title="RECENT & REPLAYS" matches={ended} onOpen={openMatch} />
            )}
          </>
        )}
      </ScrollView>
    </View>
  );
}

function Section({ title, matches, onOpen }: { title: string; matches: LiveMatch[]; onOpen: (m: LiveMatch) => void }) {
  return (
    <View style={{ gap: 10 }}>
      <Text style={s.sectionHdr}>{title}</Text>
      <View style={{ gap: 10 }}>
        {matches.map((m) => (
          <MatchCard key={m.id} match={m} onPress={() => onOpen(m)} />
        ))}
      </View>
    </View>
  );
}

function MatchCard({ match, onPress }: { match: LiveMatch; onPress: () => void }) {
  const isLive = match.status === 'live';
  const hasStream = match.streams.length > 0;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [s.card, isLive && s.cardLive, pressed && { opacity: 0.86 }]}>
      <View style={s.cardTop}>
        <Text style={s.league} numberOfLines={1}>
          {[match.sport.toUpperCase(), match.league].filter(Boolean).join(' · ')}
        </Text>
        {isLive ? (
          <View style={s.liveBadge}>
            <View style={s.liveDot} />
            <Text style={s.liveBadgeTxt}>LIVE</Text>
          </View>
        ) : (
          <Text style={s.timeDesc}>
            {match.status === 'upcoming' ? formatKickoff(match.startTime) || match.timeDesc : match.timeDesc || 'Ended'}
          </Text>
        )}
      </View>

      <View style={s.teams}>
        <View style={s.teamRow}>
          {match.team1.avatar ? (
            <Image source={match.team1.avatar} style={s.avatar} contentFit="contain" />
          ) : (
            <View style={[s.avatar, s.avatarEmpty]} />
          )}
          <Text style={s.teamName} numberOfLines={1}>
            {match.team1.name}
          </Text>
          {!!match.team1.score && <Text style={s.score}>{match.team1.score}</Text>}
        </View>

        <View style={s.teamRow}>
          {match.team2.avatar ? (
            <Image source={match.team2.avatar} style={s.avatar} contentFit="contain" />
          ) : (
            <View style={[s.avatar, s.avatarEmpty]} />
          )}
          <Text style={s.teamName} numberOfLines={1}>
            {match.team2.name}
          </Text>
          {!!match.team2.score && <Text style={s.score}>{match.team2.score}</Text>}
        </View>
      </View>

      {(isLive || hasStream) && (
        <View style={s.watchRow}>
          <Icon ios="play.fill" md="play_arrow" size={14} color="#000" />
          <Text style={s.watchTxt}>{isLive ? 'Watch Live' : 'Watch Stream / Replay'}</Text>
        </View>
      )}
    </Pressable>
  );
}

const hair = StyleSheet.hairlineWidth;
const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingBottom: 12,
    borderBottomWidth: hair,
    borderBottomColor: 'rgba(255,255,255,0.08)',
  },
  backBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 20, fontWeight: '800', color: colors.text, letterSpacing: -0.3 },
  sub: { fontSize: 12, fontWeight: '500', color: colors.muted, marginTop: 1 },
  liveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: 'rgba(239,68,68,0.2)',
    borderWidth: 1,
    borderColor: 'rgba(239,68,68,0.45)',
  },
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#ef4444' },
  liveBadgeTxt: { fontSize: 10, fontWeight: '800', color: '#fca5a5', letterSpacing: 0.5 },
  chipsWrap: { borderBottomWidth: hair, borderBottomColor: 'rgba(255,255,255,0.06)' },
  chips: { paddingHorizontal: 16, paddingVertical: 10, gap: 8 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: hair,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  chipOn: { backgroundColor: '#fff', borderColor: '#fff' },
  chipTxt: { fontSize: 12.5, fontWeight: '700', color: 'rgba(255,255,255,0.8)' },
  chipTxtOn: { color: '#000' },
  sectionHdr: { fontSize: 11, fontWeight: '800', letterSpacing: 0.8, color: colors.muted, paddingHorizontal: 2 },
  card: {
    padding: 14,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderWidth: hair,
    borderColor: 'rgba(255,255,255,0.1)',
    gap: 12,
  },
  cardLive: {
    borderColor: 'rgba(239,68,68,0.45)',
    backgroundColor: 'rgba(239,68,68,0.08)',
  },
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  league: { flex: 1, fontSize: 11, fontWeight: '700', color: 'rgba(255,255,255,0.58)', letterSpacing: 0.4 },
  timeDesc: { fontSize: 11.5, fontWeight: '600', color: 'rgba(255,255,255,0.62)' },
  teams: { gap: 8 },
  teamRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatar: { width: 26, height: 26, borderRadius: 13 },
  avatarEmpty: { backgroundColor: 'rgba(255,255,255,0.1)' },
  teamName: { flex: 1, fontSize: 14.5, fontWeight: '700', color: colors.text },
  score: { fontSize: 16, fontWeight: '800', color: '#fff', fontVariant: ['tabular-nums'] },
  watchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#fff',
  },
  watchTxt: { fontSize: 12.5, fontWeight: '800', color: '#000' },
  center: { paddingVertical: 56, alignItems: 'center', gap: 10 },
  statusTxt: { fontSize: 13, color: colors.muted },
  retryBtn: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.12)' },
  retryTxt: { fontSize: 12.5, fontWeight: '700', color: '#fff' },
  noticeBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: 'rgba(10,132,255,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(10,132,255,0.35)',
  },
  noticeTxt: { flex: 1, fontSize: 12.5, fontWeight: '600', color: '#bfdbfe' },
});
