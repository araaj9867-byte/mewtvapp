import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import * as ScreenOrientation from 'expo-screen-orientation';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppHeader } from '@/components/app-header';
import { ContentCard } from '@/components/cards';
import { CastRow } from '@/components/cast';
import { Icon } from '@/components/icon';
import { NativePlayer } from '@/components/native-player';
import { Player } from '@/components/player';
import { ErrorState, Loading } from '@/components/states';
import { AboutSection, AiringLine, EpisodesPanel, PlayerToolbar, Section, SourcePicker, ToolbarButton, ToolbarDivider } from '@/components/watch-parts';
import { api, embedUrl } from '@/lib/api';
import { isGenericName } from '@/lib/episode-meta';
import { recordWatch } from '@/lib/history';
import { useAppMode } from '@/lib/mode';
import { getPrefs } from '@/lib/prefs';
import type { EpisodeItem } from '@/lib/types';
import { colors } from '@/theme';

type Server = 'anixo' | 'vidcloud';
type Track = 'sub' | 'dub';

/**
 * Mobile watch screen: header and player stay put, everything else scrolls
 * under them (title, controls, episodes, about, cast, more like this).
 * Turning the phone sideways shows just the player.
 */
export default function WatchScreen() {
  const mode = useAppMode();
  const params = useLocalSearchParams<{ id: string; ep?: string; season?: string; fid?: string }>();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const isMobileNative = Platform.OS !== 'web';
  const landscape = isMobileNative || width > height;

  // Auto-rotate to landscape fullscreen immediately when Watch opens on mobile
  useEffect(() => {
    if (!isMobileNative) return;
    ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.LANDSCAPE).catch(() => {});
    return () => {
      ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => {});
    };
  }, [isMobileNative]);

  const [episodeNum, setEpisodeNum] = useState(Math.max(1, Number(params.ep) || 1));
  const [seasonNum, setSeasonNum] = useState(Math.max(1, Number(params.season) || 1));
  const [server, setServer] = useState<Server>(() => getPrefs().server);
  const [track, setTrack] = useState<Track>(() => getPrefs().track);
  const [autoSkip, setAutoSkip] = useState(() => getPrefs().autoSkip);
  const [autoNext, setAutoNext] = useState(() => getPrefs().autoNext);

  const detail = useQuery({ queryKey: ['detail', mode, params.id], queryFn: () => api.detail(params.id, params.fid) });
  const media = detail.data?.media;
  const isTv = !!media && media.contentType !== 'movie' && media.format !== 'MOVIE';
  const useDirectNative = Platform.OS !== 'web' && mode === 'movies' && !!media;

  const directQ = useQuery({
    queryKey: ['direct-streams', media?.id, isTv ? seasonNum : 0, isTv ? episodeNum : 1],
    queryFn: () => api.directStreams(isTv ? 'tv' : 'movie', media!.id, seasonNum, isTv ? episodeNum : 1),
    enabled: useDirectNative,
    staleTime: 10 * 60_000,
  });
  const inline = detail.data?.season?.seasonNumber === seasonNum && detail.data.season.episodes?.length ? detail.data.season : null;
  const seasonQ = useQuery({
    queryKey: ['season', mode, media?.id, seasonNum],
    queryFn: () => api.season(media!.id, seasonNum),
    enabled: !!media && isTv && !inline,
  });

  const season = inline ?? seasonQ.data ?? null;
  const seasonEps = season?.episodes ?? [];
  const total = season?.episodeCount || season?.episodes?.length || media?.numberOfEpisodes;

  // Remember this episode for Library → Continue Watching.
  useEffect(() => {
    if (media) recordWatch(media, isTv ? episodeNum : 1, isTv ? seasonNum : 1, isTv ? total : undefined);
  }, [media, isTv, episodeNum, seasonNum, total]);

  if (detail.isPending)
    return (
      <View style={s.root}>
        <AppHeader back />
        <Loading label="Loading player…" />
      </View>
    );
  if (detail.isError || !media)
    return (
      <View style={s.root}>
        <AppHeader back />
        <ErrorState onRetry={() => detail.refetch()} />
      </View>
    );

  const count = Math.max(season?.episodes?.length ?? 0, season?.episodeCount ?? 0, isTv ? (media.numberOfEpisodes ?? 1) : 0);
  const episodes: EpisodeItem[] = season?.episodes?.length
    ? season.episodes
    : Array.from({ length: count }, (_, i) => ({
        id: String(i + 1),
        episodeNumber: i + 1,
        seasonNumber: seasonNum,
        name: '',
        overview: '',
        stillUrl: null,
        airDate: null,
      }));
  const current = episodes.find((e) => e.episodeNumber === episodeNum);
  const hasPrev = episodes.some((e) => e.episodeNumber === episodeNum - 1);
  const hasNext = episodes.some((e) => e.episodeNumber === episodeNum + 1);
  const uri = embedUrl({
    mode,
    contentType: isTv ? 'tv' : 'movie',
    tmdbId: media.id,
    anilistId: media.anilistId ?? media.id,
    malId: media.malId,
    season: seasonNum,
    episode: isTv ? episodeNum : 1,
    server,
    track,
    autoSkip,
    autoNext,
  });

  const directStreams = directQ.data?.streams ?? [];
  const directCaptions = directQ.data?.captions ?? [];

  const player = (
    <View style={[s.player, landscape ? { flex: 1 } : { aspectRatio: 16 / 9 }]}>
      {useDirectNative && directStreams.length > 0 ? (
        <NativePlayer
          title={isTv ? `${media.title} · S${seasonNum} E${episodeNum}` : media.title}
          streams={directStreams}
          captions={directCaptions}
          seasons={isTv ? (media.seasons ?? []) : []}
          seasonNum={seasonNum}
          episodeNum={episodeNum}
          episodes={isTv ? episodes : []}
          onSelectSeason={(sn) => {
            setSeasonNum(sn);
            setEpisodeNum(1);
          }}
          onSelectEpisode={(sn, ep) => {
            setSeasonNum(sn);
            setEpisodeNum(ep);
          }}
          onBack={() => router.back()}
          onEnded={() => {
            if (autoNext && isTv && hasNext) setEpisodeNum(episodeNum + 1);
          }}
        />
      ) : useDirectNative && directQ.isPending ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator size="large" color="#fff" />
        </View>
      ) : (
        <Player uri={uri} />
      )}
    </View>
  );

  // Mobile native OR rotated phone: direct fullscreen player, edge to edge.
  if (landscape) {
    return (
      <View style={{ flex: 1, backgroundColor: '#000' }}>
        <StatusBar hidden={isMobileNative} />
        {player}
        {(!useDirectNative || !directStreams.length) && isMobileNative && (
          <Pressable
            onPress={() => router.back()}
            style={{
              position: 'absolute',
              top: Math.max(insets.top, 12),
              left: Math.max(insets.left, 14),
              width: 38,
              height: 38,
              borderRadius: 19,
              backgroundColor: 'rgba(0,0,0,0.65)',
              alignItems: 'center',
              justifyContent: 'center',
            }}
            accessibilityLabel="Go back">
            <Icon ios="chevron.left" md="arrow_back" size={20} color="#fff" />
          </Pressable>
        )}
      </View>
    );
  }

  const epLabel = !isTv ? 'the movie' : seasonNum === 0 ? `Special ${episodeNum}` : seasonNum === 99 ? `OVA ${episodeNum}` : `Episode ${episodeNum}`;
  const epName = current && !isGenericName(current.name) ? current.name : null;
  const meta2 = [isTv ? `Season ${seasonNum}` : media.format?.replace('_', ' '), media.quality, media.rating > 0 ? `★ ${media.rating.toFixed(1)}` : null].filter(Boolean).join('  ·  ');

  return (
    <View style={s.root}>
      <AppHeader back />
      {player}
      {(isTv || mode === 'anime') && (
        <PlayerToolbar>
          <ToolbarButton icon={{ ios: 'forward.end.alt.fill', md: 'skip_next' }} label="AutoNext" role="switch" on={autoNext} onPress={() => setAutoNext(!autoNext)} />
          {mode === 'anime' && (
            <ToolbarButton icon={{ ios: 'goforward', md: 'fast_forward' }} label="AutoSkip" role="switch" on={autoSkip} onPress={() => setAutoSkip(!autoSkip)} />
          )}
          {isTv && episodes.length > 1 && (
            <>
              <ToolbarDivider />
              <ToolbarButton icon={{ ios: 'backward.end.fill', md: 'skip_previous' }} label="Prev" disabled={!hasPrev} onPress={() => setEpisodeNum(episodeNum - 1)} />
              <ToolbarButton icon={{ ios: 'forward.end.fill', md: 'skip_next' }} label="Next" disabled={!hasNext} onPress={() => setEpisodeNum(episodeNum + 1)} />
            </>
          )}
        </PlayerToolbar>
      )}

      <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        {mode === 'anime' && (
          <>
            <SourcePicker
              episodeLabel={epLabel}
              track={track}
              onTrack={setTrack}
              server={server}
              servers={[
                { key: 'vidcloud', label: 'SERVER 1' },
                { key: 'anixo', label: 'SERVER 2' },
              ]}
              onServer={(k) => setServer(k as Server)}
            />
            <View style={s.divider} />
          </>
        )}
        <View style={{ gap: 5 }}>
          <Text style={s.title} numberOfLines={2}>
            {media.title}
          </Text>
          {!!epName && (
            <Text style={s.epName} numberOfLines={2}>
              {epLabel}: {epName}
            </Text>
          )}
          {!!meta2 && <Text style={s.meta}>{meta2}</Text>}
          {media.status !== 'FINISHED' && <AiringLine nextAirEp={media.nextAirEp} nextAirTime={media.nextAirTime} />}
        </View>

        {isTv && (
          <EpisodesPanel
            key={`${media.id}-${seasonNum}`}
            media={media}
            episodes={episodes}
            loading={seasonQ.isFetching && !inline}
            seasonNum={seasonNum}
            episodeNum={episodeNum}
            onSeason={(n) => {
              setSeasonNum(n);
              setEpisodeNum(1);
            }}
            onEpisode={setEpisodeNum}
          />
        )}

        <AboutSection media={media} isTv={isTv} />

        {!!media.cast?.length && (
          <View style={s.bleed}>
            <CastRow cast={media.cast} title="Characters" />
          </View>
        )}

        {!!media.similar?.length && (
          <Section title="More like this">
            <FlatList
              data={media.similar}
              keyExtractor={(it, i) => `${it.id}-${i}`}
              horizontal
              showsHorizontalScrollIndicator={false}
              style={s.bleed}
              contentContainerStyle={{ paddingHorizontal: 16 }}
              ItemSeparatorComponent={() => <View style={{ width: 12 }} />}
              renderItem={({ item }) => <ContentCard item={item} width={124} />}
            />
          </Section>
        )}
      </ScrollView>
    </View>
  );
}

const hair = StyleSheet.hairlineWidth;
const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  player: { width: '100%', backgroundColor: '#000' },
  content: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 40, gap: 22 },
  divider: { height: hair, backgroundColor: 'rgba(255,255,255,0.08)', marginVertical: -6 },
  title: { fontSize: 18, lineHeight: 23, fontWeight: '700', letterSpacing: -0.3, color: colors.text },
  epName: { fontSize: 14, lineHeight: 19, fontWeight: '500', color: '#d4d4d8' },
  meta: { fontSize: 13, color: colors.muted },
  bleed: { marginHorizontal: -16 },
});
