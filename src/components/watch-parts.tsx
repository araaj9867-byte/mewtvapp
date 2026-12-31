import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import type { EpisodeItem, MediaDetail } from '@/lib/types';
import { colors } from '@/theme';
import { EpisodeRow, EpisodesHeader, ROW_GAP, SeasonTabs } from './episodes-viewer';
import { Icon } from './icon';
import { CYAN, ExpandableText } from './site';

const PER_CHUNK = 50;
const SEARCH_FROM = 25;
const hair = StyleSheet.hairlineWidth;

type IconPair = { ios: React.ComponentProps<typeof Icon>['ios']; md: React.ComponentProps<typeof Icon>['md'] };

/* ───────────── Player toolbar: AutoNext · AutoSkip | Prev · Next (one line) ───────────── */

export function PlayerToolbar({ children }: { children: ReactNode }) {
  return (
    <View style={s.toolbar}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.toolbarRow}>
        {children}
      </ScrollView>
    </View>
  );
}

export function ToolbarButton({ icon, label, on = true, disabled, onPress, role = 'button' }: { icon: IconPair; label: string; on?: boolean; disabled?: boolean; onPress: () => void; role?: 'button' | 'switch' }) {
  const color = disabled ? 'rgba(255,255,255,0.28)' : on ? colors.text : 'rgba(255,255,255,0.45)';
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={6}
      style={({ pressed }) => [s.tool, pressed && { opacity: 0.6 }]}
      accessibilityRole={role}
      accessibilityState={role === 'switch' ? { checked: on } : { disabled: !!disabled }}
      accessibilityLabel={label}>
      <Icon ios={icon.ios} md={icon.md} size={15} color={color} />
      <Text style={[s.toolText, { color }]}>{label}</Text>
    </Pressable>
  );
}

export const ToolbarDivider = () => <View style={s.toolDivider} />;

/* ───────────── "You are watching Episode 1" + SUB/DUB + servers (one line) ───────────── */

export function SourcePicker({
  episodeLabel,
  track,
  onTrack,
  server,
  servers,
  onServer,
}: {
  episodeLabel: string;
  track: 'sub' | 'dub';
  onTrack: (t: 'sub' | 'dub') => void;
  server: string;
  servers: { key: string; label: string }[];
  onServer: (k: string) => void;
}) {
  return (
    <View style={s.source}>
      <View style={{ gap: 3 }}>
        <Text style={s.watching}>
          You are watching <Text style={s.watchingEp}>{episodeLabel}</Text>
        </Text>
        <Text style={s.hint}>SWITCH SERVERS IF THE CURRENT LINK IS UNSTABLE.</Text>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={s.sourceRow}>
        <View style={s.subdub}>
          {(['sub', 'dub'] as const).map((t) => {
            const on = track === t;
            return (
              <Pressable key={t} onPress={() => onTrack(t)} style={[s.subdubBtn, on && s.subdubOn]} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={t === 'sub' ? 'Subtitled' : 'Dubbed'}>
                <Icon ios={t === 'sub' ? 'captions.bubble.fill' : 'mic.fill'} md={t === 'sub' ? 'chat_bubble' : 'mic'} size={12} color={on ? colors.text : colors.muted} />
                <Text style={[s.subdubText, on && { color: colors.text }]}>{t.toUpperCase()}</Text>
              </Pressable>
            );
          })}
        </View>
        {servers.map((sv) => {
          const on = sv.key === server;
          return (
            <Pressable key={sv.key} onPress={() => onServer(sv.key)} style={[s.server, on && s.serverOn]} accessibilityRole="tab" accessibilityState={{ selected: on }}>
              <Text style={[s.serverText, on && { color: colors.text }]}>{sv.label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

/* ───────────── Section shell ───────────── */

export function Section({ title, right, children }: { title: string; right?: ReactNode; children: ReactNode }) {
  return (
    <View style={{ gap: 12 }}>
      <View style={s.sectionHead}>
        <Text style={s.h2}>{title}</Text>
        {right}
      </View>
      {children}
    </View>
  );
}

/* ───────────── Next episode line ───────────── */

export function AiringLine({ nextAirEp, nextAirTime }: { nextAirEp?: number | null; nextAirTime?: string | number | null }) {
  const target = useMemo(() => {
    if (!nextAirTime) return null;
    const n = Number(nextAirTime);
    if (!Number.isNaN(n) && n > 0) return n < 1e10 ? n * 1000 : n;
    const p = new Date(nextAirTime).getTime();
    return Number.isNaN(p) ? null : p;
  }, [nextAirTime]);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!target) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [target]);
  if (!target || target <= now) return null;

  const diff = target - now;
  const d = Math.floor(diff / 86400000);
  const h = Math.floor((diff % 86400000) / 3600000);
  const m = Math.floor((diff % 3600000) / 60000);
  const sec = Math.floor((diff % 60000) / 1000);
  const countdown = `${d > 0 ? `${d}d ` : ''}${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  const date = new Date(target).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  return (
    <View style={s.airing}>
      <Icon ios="bell.fill" md="notifications" size={13} color={CYAN} />
      <Text style={s.airingText} numberOfLines={1}>
        {nextAirEp ? `Episode ${nextAirEp}` : 'Next episode'} · {date} · <Text style={{ color: CYAN }}>{countdown}</Text>
      </Text>
    </View>
  );
}

/* ───────────── Episodes (page scroll, no inner box) ───────────── */

export function EpisodesPanel({
  media,
  episodes,
  loading,
  seasonNum,
  episodeNum,
  onSeason,
  onEpisode,
}: {
  media: MediaDetail;
  episodes: EpisodeItem[];
  loading: boolean;
  seasonNum: number;
  episodeNum: number;
  onSeason: (n: number) => void;
  onEpisode: (n: number) => void;
}) {
  const [search, setSearch] = useState('');
  const [asc, setAsc] = useState(true);
  const [chunk, setChunk] = useState(() => Math.floor((episodeNum - 1) / PER_CHUNK));
  const ordered = asc ? episodes : [...episodes].reverse();
  const chunks = Math.ceil(ordered.length / PER_CHUNK);
  const safe = Math.min(chunk, Math.max(0, chunks - 1));
  const q = search.trim().toLowerCase();
  const shown = q
    ? ordered.filter((e) => String(e.episodeNumber).includes(q) || (e.name || '').toLowerCase().includes(q))
    : chunks > 1
      ? ordered.slice(safe * PER_CHUNK, (safe + 1) * PER_CHUNK)
      : ordered;

  return (
    <View style={{ gap: 14 }}>
      <EpisodesHeader
        count={episodes.length}
        asc={asc}
        onSort={() => {
          setAsc((v) => !v);
          setChunk(0);
        }}
      />
      <SeasonTabs seasons={(media.seasons ?? []).filter((x) => x.seasonNumber >= 0)} selected={seasonNum} onSelect={onSeason} />

      {episodes.length > SEARCH_FROM && (
        <View style={s.searchBox}>
          <Icon ios="magnifyingglass" md="search" size={16} color={colors.muted} />
          <TextInput value={search} onChangeText={setSearch} placeholder="Find an episode by number or name" placeholderTextColor={colors.muted} style={s.searchInput} autoCorrect={false} returnKeyType="search" />
          {!!search && (
            <Pressable onPress={() => setSearch('')} hitSlop={10} accessibilityLabel="Clear search">
              <Icon ios="xmark.circle.fill" md="cancel" size={16} color={colors.muted} />
            </Pressable>
          )}
        </View>
      )}

      {chunks > 1 && !q && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={s.chipRow}>
          {Array.from({ length: chunks }, (_, i) => {
            const part = ordered.slice(i * PER_CHUNK, (i + 1) * PER_CHUNK);
            return (
              <Pressable key={i} onPress={() => setChunk(i)} style={[s.chip, i === safe && s.chipOn]}>
                <Text style={[s.chipText, i === safe && s.chipTextOn]}>
                  {part[0]?.episodeNumber}–{part[part.length - 1]?.episodeNumber}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      )}

      {loading ? (
        <View style={{ gap: ROW_GAP }}>
          {[0, 1, 2].map((i) => (
            <View key={i} style={s.skeletonRow} />
          ))}
        </View>
      ) : !shown.length ? (
        <View style={s.empty}>
          <Text style={s.muted}>{q ? `No episode matches “${search}”.` : 'No episodes yet.'}</Text>
          {!!q && (
            <Pressable onPress={() => setSearch('')} hitSlop={8}>
              <Text style={s.link}>Clear search</Text>
            </Pressable>
          )}
        </View>
      ) : (
        <View style={{ gap: ROW_GAP }}>
          {shown.map((ep) => (
            <EpisodeRow key={`${ep.seasonNumber}-${ep.episodeNumber}`} ep={ep} playing={ep.episodeNumber === episodeNum} onPress={() => onEpisode(ep.episodeNumber)} />
          ))}
        </View>
      )}
    </View>
  );
}

/* ───────────── About ───────────── */

export function AboutSection({ media, isTv }: { media: MediaDetail; isTv: boolean }) {
  const facts = [media.format?.replace('_', ' '), media.releaseYear ? String(media.releaseYear) : null, media.studios?.[0], isTv && media.numberOfEpisodes ? `${media.numberOfEpisodes} eps` : null].filter(Boolean) as string[];
  return (
    <Section title="About">
      <Pressable
        onPress={() => router.push({ pathname: '/detail/[slug]', params: { slug: media.slug || media.id, id: String(media.anilistId ?? media.id) } })}
        style={({ pressed }) => [s.aboutCard, pressed && { opacity: 0.85 }]}
        accessibilityRole="button"
        accessibilityLabel={`Open ${media.title} details`}>
        {!!media.posterUrl && <Image source={media.posterUrl} style={s.miniPoster} contentFit="cover" />}
        <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
          <Text style={s.aboutTitle} numberOfLines={2}>
            {media.title}
          </Text>
          {!!facts.length && (
            <Text style={s.muted} numberOfLines={1}>
              {facts.join(' · ')}
            </Text>
          )}
        </View>
        <Icon ios="chevron.right" md="chevron_right" size={18} color={colors.muted} />
      </Pressable>
      {!!media.overview && <ExpandableText text={media.overview} lines={3} style={s.body} />}
      {!!media.genres?.length && (
        <View style={s.wrapRow}>
          {media.genres.map((g) => (
            <Pressable key={g} onPress={() => router.push({ pathname: '/explore', params: { q: g } })} style={s.genre} accessibilityRole="button">
              <Text style={s.genreText}>{g}</Text>
            </Pressable>
          ))}
        </View>
      )}
    </Section>
  );
}

const s = StyleSheet.create({
  toolbar: { backgroundColor: '#0c0c0e', borderBottomWidth: hair, borderBottomColor: 'rgba(255,255,255,0.08)' },
  toolbarRow: { alignItems: 'center', height: 42, paddingHorizontal: 12, gap: 16 },
  tool: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 42 },
  toolText: { fontSize: 13, fontWeight: '600' },
  toolDivider: { width: hair, height: 16, backgroundColor: 'rgba(255,255,255,0.18)' },

  source: { gap: 12 },
  watching: { fontSize: 15, fontWeight: '600', color: colors.text },
  watchingEp: { fontWeight: '700', textDecorationLine: 'underline' },
  hint: { fontSize: 10.5, fontWeight: '600', letterSpacing: 0.8, color: '#71717a' },
  sourceRow: { alignItems: 'center', gap: 8, paddingHorizontal: 16 },
  subdub: { flexDirection: 'row', height: 34, padding: 3, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.04)', borderWidth: hair, borderColor: 'rgba(255,255,255,0.12)' },
  subdubBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, borderRadius: 7 },
  subdubOn: { backgroundColor: 'rgba(255,255,255,0.14)' },
  subdubText: { fontSize: 12, fontWeight: '700', letterSpacing: 0.4, color: colors.muted },
  server: { height: 34, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.03)', borderWidth: hair, borderColor: 'rgba(255,255,255,0.12)' },
  serverOn: { backgroundColor: 'rgba(255,255,255,0.12)', borderColor: 'rgba(255,255,255,0.4)' },
  serverText: { fontSize: 11.5, fontWeight: '700', letterSpacing: 0.6, color: '#a1a1aa' },

  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  h2: { fontSize: 20, fontWeight: '700', letterSpacing: -0.3, color: colors.text },
  muted: { fontSize: 13, color: colors.muted },
  link: { fontSize: 13, fontWeight: '600', color: colors.text, textDecorationLine: 'underline' },
  body: { fontSize: 14, lineHeight: 21, color: '#d4d4d8' },

  airing: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  airingText: { flex: 1, fontSize: 13, color: colors.muted },

  chipRow: { gap: 8, paddingHorizontal: 16 },
  chip: { height: 32, justifyContent: 'center', paddingHorizontal: 13, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.05)', borderWidth: hair, borderColor: 'rgba(255,255,255,0.12)' },
  chipOn: { backgroundColor: colors.text, borderColor: colors.text },
  chipText: { fontSize: 12.5, fontWeight: '500', color: '#d4d4d8' },
  chipTextOn: { color: '#000', fontWeight: '700' },
  searchBox: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 42, paddingHorizontal: 12, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.05)', borderWidth: hair, borderColor: 'rgba(255,255,255,0.1)' },
  searchInput: { flex: 1, height: '100%', fontSize: 14, color: colors.text },
  skeletonRow: { height: 96, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.05)' },
  empty: { paddingVertical: 28, alignItems: 'center', gap: 10, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.02)', borderWidth: hair, borderColor: 'rgba(255,255,255,0.06)' },

  aboutCard: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.03)', borderWidth: hair, borderColor: 'rgba(255,255,255,0.1)' },
  miniPoster: { width: 52, height: 78, borderRadius: 8, backgroundColor: colors.card },
  aboutTitle: { fontSize: 15, fontWeight: '600', color: colors.text },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  genre: { height: 30, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.05)', borderWidth: hair, borderColor: 'rgba(255,255,255,0.12)' },
  genreText: { fontSize: 12.5, fontWeight: '500', color: '#d4d4d8' },
});
