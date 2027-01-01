import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import * as Haptics from 'expo-haptics';
import { Animated, Easing, Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import type { HostInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, formatLabel } from '@/lib/api';
import { downloadIdFor, enqueueDownload, pauseDownload, resumeDownload, useDownloadItem } from '@/lib/downloads';
import { useHistory } from '@/lib/history';
import { usePageBottom } from '@/lib/insets';
import { useAppMode } from '@/lib/mode';
import { getPreview, takeHero, type Hero, type Rect } from '@/lib/transition';
import type { MediaDetail } from '@/lib/types';
import { toggleWatchlist, useInWatchlist } from '@/lib/watchlist';
import { colors, layout } from '@/theme';
import { CastRow } from '@/components/cast';
import { DownloadPickerSheet } from '@/components/download-picker';
import { EpisodesViewer } from '@/components/episodes-viewer';
import { openWatch } from '@/components/hero';
import { Icon } from '@/components/icon';
import { Rail } from '@/components/rails';
import { goBack } from '@/components/site';
import { ErrorState, Skeleton } from '@/components/states';
import { Tap } from '@/components/tap';

const STATUS: Record<string, string> = {
  RELEASING: 'Ongoing',
  FINISHED: 'Finished',
  NOT_YET_RELEASED: 'Upcoming',
  CANCELLED: 'Cancelled',
  HIATUS: 'Hiatus',
};

function seasonLabel(m: Pick<MediaDetail, 'releaseDate' | 'releaseYear'>) {
  const d = m.releaseDate ? new Date(m.releaseDate) : null;
  if (!d || Number.isNaN(d.getTime())) return m.releaseYear ? String(m.releaseYear) : null;
  const month = d.getMonth();
  const name = month <= 1 || month === 11 ? 'Winter' : month <= 4 ? 'Spring' : month <= 7 ? 'Summer' : 'Fall';
  // December premieres belong to the next year's winter season.
  return `${name} ${month === 11 ? d.getFullYear() + 1 : d.getFullYear()}`;
}

function airTarget(v: MediaDetail['nextAirTime']) {
  if (!v) return null;
  const n = Number(v);
  if (!Number.isNaN(n) && n > 0) return n < 1e10 ? n * 1000 : n;
  const t = new Date(v).getTime();
  return Number.isNaN(t) ? null : t;
}

export default function DetailScreen() {
  const mode = useAppMode();
  const queryClient = useQueryClient();
  const { slug, id: fallbackId } = useLocalSearchParams<{ slug: string; id?: string }>();
  const insets = useSafeAreaInsets();
  const pageBottom = usePageBottom();
  const { width } = useWindowDimensions();
  const { data, isPending, isError, refetch } = useQuery({ queryKey: ['detail', mode, slug], queryFn: () => api.detail(slug, fallbackId) });

  // The tapped card's data draws the top of the page instantly; full details replace it.
  const [preview] = useState(() => getPreview(slug));
  const media: MediaDetail | undefined = data?.media ?? preview;
  const isMovieMedia = !!media && (media.contentType === 'movie' || media.format === 'MOVIE');
  const movieDl = useDownloadItem(media && isMovieMedia ? downloadIdFor('movie', media.id) : '');
  const saved = useInWatchlist(media?.id ?? '', mode);
  const resume = useHistory().find((h) => h.id === media?.id && h.side === mode);

  // Card → detail flight.
  const [hero, setHero] = useState<Hero | null>(() => takeHero(slug));
  const [target, setTarget] = useState<Rect | null>(null);
  const rootRef = useRef<HostInstance>(null);
  const posterRef = useRef<HostInstance>(null);
  const bannerRef = useRef<HostInstance>(null);
  const endFlight = useCallback(() => setHero(null), []);
  const measureTarget = () => {
    if (!hero || target) return;
    const node = hero.kind === 'banner' ? bannerRef.current : posterRef.current;
    rootRef.current?.measureInWindow((rx, ry) => {
      node?.measureInWindow((x, y, w, h) => {
        if (w > 0 && h > 0) setTarget({ x: x - rx, y: y - ry, width: w, height: h });
      });
    });
  };
  const flying = !!hero;

  // Episodes, cast and the rest are heavy to build; they wait until the page has finished arriving.
  const [settled, setSettled] = useState(false);
  const [arrival] = useState(hero ? 520 : 300);
  useEffect(() => {
    const t = setTimeout(() => setSettled(true), arrival);
    return () => clearTimeout(t);
  }, [arrival]);

  const [scrollY] = useState(() => new Animated.Value(0));
  const [dlPickerOpen, setDlPickerOpen] = useState(false);

  // Pre-scrape streams as soon as the detail page opens so "Watch now" starts instantly
  const prefetchSeason = resume?.season ?? media?.seasons?.[0]?.seasonNumber ?? 1;
  const prefetchEp = resume?.episode ?? 1;
  useEffect(() => {
    if (mode !== 'movies' || !media?.id) return;
    void queryClient.prefetchQuery({
      queryKey: ['direct-streams', media.id, isMovieMedia ? 0 : prefetchSeason, isMovieMedia ? 1 : prefetchEp],
      queryFn: () =>
        api.directStreams(isMovieMedia ? 'movie' : 'tv', media.id, prefetchSeason, isMovieMedia ? 1 : prefetchEp),
      staleTime: 10 * 60_000,
    });
  }, [mode, media?.id, isMovieMedia, prefetchSeason, prefetchEp, queryClient]);
  const bannerH = Math.round(Math.min(Math.max(width * 0.62, 230), 360));
  const barOpacity = scrollY.interpolate({ inputRange: [bannerH - 110, bannerH - 50], outputRange: [0, 1], extrapolate: 'clamp' });

  if (!media && isPending) return <DetailSkeleton bannerH={bannerH} />;
  if (!media)
    return (
      <View style={s.root}>
        <ErrorState onRetry={() => refetch()} />
        <BackButton top={insets.top} />
      </View>
    );

  const key = media.slug || media.id;
  const isMovie = media.contentType === 'movie' || media.format === 'MOVIE';
  const seasons = media.seasons ?? [];
  const eps = media.numberOfEpisodes || media.subEpisodes;
  const runtime = media.runtimeMinutes ? `${media.runtimeMinutes}m` : null;
  const facts = [formatLabel(media) === 'MOVIE' ? 'Movie' : formatLabel(media), media.status ? (STATUS[media.status] ?? media.status) : null, seasonLabel(media), !isMovie && eps ? `${eps} episodes` : null, runtime].filter(Boolean) as string[];
  const startEp = resume?.episode ?? 1;
  const startSeason = resume?.season ?? seasons[0]?.seasonNumber ?? 1;
  const airing = media.status === 'FINISHED' ? null : airTarget(media.nextAirTime);

  return (
    <View ref={rootRef} style={s.root}>
      <Animated.ScrollView
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: true })}
        scrollEventThrottle={16}
        contentContainerStyle={{ paddingBottom: pageBottom + 28 }}
        showsVerticalScrollIndicator={false}>
        {/* Banner with title logo */}
        <View ref={bannerRef} onLayout={measureTarget} style={{ height: bannerH + insets.top }}>
          <Image
            source={media.bannerUrl || media.backdropUrl || media.posterUrl || undefined}
            style={[StyleSheet.absoluteFill, flying && hero?.kind === 'banner' && { opacity: 0 }]}
            contentFit="cover"
            transition={flying ? 0 : 250}
            priority="high"
          />
          <LinearGradient colors={['rgba(0,0,0,0.55)', 'transparent']} style={[s.fadeTop, { height: insets.top + 70 }]} />
          <LinearGradient colors={['transparent', 'rgba(0,0,0,0.45)', '#000']} locations={[0.35, 0.7, 1]} style={StyleSheet.absoluteFill} />
          <TitleArt media={media} />
        </View>

        {/* Poster + quick facts */}
        <View style={s.infoRow}>
          <View ref={posterRef} onLayout={measureTarget} style={s.poster}>
            <Image
              source={media.posterUrl ?? undefined}
              style={[StyleSheet.absoluteFill, flying && hero?.kind === 'poster' && { opacity: 0 }]}
              contentFit="cover"
              transition={flying ? 0 : 200}
            />
          </View>
          <View style={{ flex: 1, gap: 8, justifyContent: 'center' }}>
            {media.rating > 0 && (
              <View style={s.score}>
                <Icon ios="star.fill" md="star" size={15} />
                <Text style={s.scoreText}>{media.rating.toFixed(1)}</Text>
              </View>
            )}
            <Text style={s.facts}>{facts.map((f) => f.replace(/ /g, '\u00a0')).join('  ·  ')}</Text>
            {!!media.titleRomaji && media.titleRomaji.toLowerCase() !== media.title.toLowerCase() && (
              <Text style={s.romaji} numberOfLines={2}>
                {media.titleRomaji}
              </Text>
            )}
            {!!media.genres?.length && (
              <View style={s.genres}>
                {media.genres.slice(0, 4).map((g) => (
                  <Tap
                    key={g}
                    onPress={() => router.push({ pathname: '/search', params: { q: g } })}
                    hitSlop={4}
                    style={s.genre}
                    accessibilityRole="button">
                    <Text style={s.genreText}>{g}</Text>
                  </Tap>
                ))}
              </View>
            )}
          </View>
        </View>

        <View style={s.body}>
          {!!airing && <AiringBox target={airing} episode={media.nextAirEp} />}

          <Tap
            onPress={() => openWatch(key, isMovie ? 1 : startEp, startSeason, media.id)}
            scale={0.98}
            style={s.watch}
            accessibilityRole="button">
            <Icon ios="play.fill" md="play_arrow" size={18} color="#000" />
            <Text style={s.watchText}>{isMovie ? 'Watch now' : `${resume ? 'Continue' : 'Watch now'}  ·  EP ${startEp}`}</Text>
          </Tap>

          <View style={s.row}>
            {isMovie && (
              <OutlineButton
                icon={
                  <Icon
                    ios={movieDl?.status === 'completed' ? 'checkmark.circle.fill' : movieDl?.status === 'paused' ? 'pause.circle' : 'arrow.down.circle'}
                    md={movieDl?.status === 'completed' ? 'check_circle' : movieDl?.status === 'paused' ? 'pause_circle' : 'download'}
                    size={18}
                    color={movieDl?.status === 'completed' ? '#34c759' : movieDl?.status === 'downloading' ? '#0a84ff' : colors.text}
                  />
                }
                label={
                  movieDl?.status === 'completed'
                    ? 'Downloaded'
                    : movieDl?.status === 'downloading'
                      ? `${Math.round(movieDl.progress * 100)}%`
                      : movieDl?.status === 'queued'
                        ? 'Queued'
                        : movieDl?.status === 'paused'
                          ? 'Paused'
                          : movieDl?.status === 'failed'
                            ? 'Try again'
                            : 'Download'
                }
                onPress={() => {
                  if (!movieDl || movieDl.status === 'failed') {
                    setDlPickerOpen(true);
                  } else if (movieDl.status === 'downloading') {
                    void pauseDownload(movieDl.id);
                  } else if (movieDl.status === 'paused') {
                    resumeDownload(movieDl.id);
                  } else if (movieDl.status === 'completed') {
                    openWatch(key, 1, 1, media.id);
                  }
                }}
              />
            )}
            <OutlineButton
              icon={<Icon ios={saved ? 'checkmark' : 'plus'} md={saved ? 'check' : 'add'} size={18} />}
              label={saved ? 'In library' : 'Add to library'}
              onPress={() => {
                if (Platform.OS !== 'web') Haptics.selectionAsync().catch(() => {});
                toggleWatchlist(media);
              }}
            />
          </View>

          {!!media.overview && <Synopsis text={media.overview} />}

          {isError && !data && (
            <Pressable onPress={() => refetch()} style={s.loadingMore} accessibilityRole="button">
              <Icon ios="arrow.clockwise" md="refresh" size={16} color={colors.muted} />
              <Text style={s.loadingText}>Could not load details. Tap to retry.</Text>
            </Pressable>
          )}
        </View>

        {settled && !(isPending && !data) ? (
          <FadeUp>
          {!isMovie && seasons.length > 0 && (
            <EpisodesViewer
              tvId={media.id}
              anilistId={media.anilistId}
              media={media}
              seasons={seasons}
              initial={data?.season ?? null}
              onPlay={(ep) => openWatch(key, ep.episodeNumber, ep.seasonNumber, media.id)}
              onSeeAll={(n) => router.push({ pathname: '/episodes/[slug]', params: { slug, season: String(n), ...(fallbackId ? { id: fallbackId } : {}) } })}
            />
          )}
          {!!media.cast?.length && <CastRow cast={media.cast} title={mode === 'anime' ? 'Characters' : 'Cast'} />}
          {!!media.similar?.length && (
            <Rail flush title="More like this" subtitle={`Fans of ${media.title} also enjoyed`} items={media.similar} />
          )}
          </FadeUp>
        ) : (
          <View style={s.below}>
            <View style={{ paddingHorizontal: layout.gutter, gap: 10 }}>
              <Skeleton width={130} height={22} radius={6} />
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} width="100%" height={96} />
              ))}
            </View>
          </View>
        )}
      </Animated.ScrollView>

      {/* Solid bar with the title fades in once the banner scrolls away */}
      <Animated.View pointerEvents="none" style={[s.bar, { height: insets.top + 56, paddingTop: insets.top, opacity: barOpacity }]}>
        <Text style={s.barTitle} numberOfLines={1}>
          {media.title}
        </Text>
      </Animated.View>
      <BackButton top={insets.top} />

      {hero && target && <FlyingImage hero={hero} target={target} onDone={endFlight} />}
      {isMovie && (
        <DownloadPickerSheet
          visible={dlPickerOpen}
          onClose={() => setDlPickerOpen(false)}
          title={media.title}
          contentType="movie"
          mediaId={media.id}
          onPick={(choice) => {
            enqueueDownload({
              mediaId: media.id,
              slug: key,
              contentType: 'movie',
              title: media.title,
              posterUrl: media.posterUrl,
              language: choice.language,
              quality: choice.quality,
              url: choice.url,
              headers: choice.headers,
            });
          }}
        />
      )}
    </View>
  );
}

/** The lower half of the page, easing in once it is ready. */
function FadeUp({ children }: { children: ReactNode }) {
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [v]);
  return <Animated.View style={[s.below, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }] }]}>{children}</Animated.View>;
}

/** The card's image travelling from where it was tapped to its place on this page. */
function FlyingImage({ hero, target, onDone }: { hero: Hero; target: Rect; onDone: () => void }) {
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const anim = Animated.timing(t, { toValue: 1, duration: 480, easing: Easing.bezier(0.22, 1, 0.36, 1), useNativeDriver: true });
    anim.start(() => onDone());
    return () => anim.stop();
  }, [t, onDone]);

  const from = hero.rect;
  const dx = from.x + from.width / 2 - (target.x + target.width / 2);
  const dy = from.y + from.height / 2 - (target.y + target.height / 2);
  const style = {
    left: target.x,
    top: target.y,
    width: target.width,
    height: target.height,
    borderRadius: hero.kind === 'poster' ? 10 : 0,
    transform: [
      { translateX: t.interpolate({ inputRange: [0, 1], outputRange: [dx, 0] }) },
      { translateY: t.interpolate({ inputRange: [0, 1], outputRange: [dy, 0] }) },
      { scaleX: t.interpolate({ inputRange: [0, 1], outputRange: [from.width / target.width, 1] }) },
      { scaleY: t.interpolate({ inputRange: [0, 1], outputRange: [from.height / target.height, 1] }) },
    ],
  };
  return (
    <Animated.View pointerEvents="none" style={[s.flying, style]}>
      <Image source={hero.uri} style={StyleSheet.absoluteFill} contentFit="cover" />
    </Animated.View>
  );
}

function TitleArt({ media }: { media: MediaDetail }) {
  const [failed, setFailed] = useState(false);
  return (
    <View style={s.titleArt} pointerEvents="none">
      {media.logoUrl && !failed ? (
        <Image source={media.logoUrl} style={s.logo} contentFit="contain" onError={() => setFailed(true)} />
      ) : (
        <Text style={s.bigTitle} numberOfLines={2}>
          {media.title}
        </Text>
      )}
    </View>
  );
}

function Synopsis({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const long = text.length > 160;
  return (
    <View style={{ gap: 4 }}>
      <Text style={s.synopsis} numberOfLines={open || !long ? undefined : 3}>
        {text}
      </Text>
      {long && (
        <Pressable onPress={() => setOpen((v) => !v)} hitSlop={8} accessibilityRole="button">
          <Text style={s.readMore}>{open ? 'Show less' : 'Read more'}</Text>
        </Pressable>
      )}
    </View>
  );
}

function AiringBox({ target, episode }: { target: number; episode?: number | null }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);
  const diff = target - now;
  // Stale air time from the server: nothing upcoming to show.
  if (diff <= 0) return null;
  const d = Math.floor(diff / 86_400_000);
  const h = Math.floor((diff % 86_400_000) / 3_600_000);
  const m = Math.floor((diff % 3_600_000) / 60_000);
  const left = d > 0 ? `in ${d}d ${h}h` : h > 0 ? `in ${h}h ${m}m` : `in ${m}m`;
  const when = new Date(target).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' });
  return (
    <View style={s.airing}>
      <Icon ios="clock" md="schedule" size={18} />
      <Text style={s.airingText} numberOfLines={1}>
        {episode ? `Episode ${episode}` : 'Next episode'} airs {left}
      </Text>
      <Text style={s.airingWhen}>{when}</Text>
    </View>
  );
}

function OutlineButton({ icon, label, onPress }: { icon: ReactNode; label: string; onPress: () => void }) {
  return (
    <Tap onPress={onPress} style={s.outline} accessibilityRole="button" accessibilityLabel={label}>
      {icon}
      {/* Always one line: on a narrow phone or with large text it gets a little smaller instead of leaving the box. */}
      <Text style={s.outlineText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} maxFontSizeMultiplier={1.25}>
        {label}
      </Text>
    </Tap>
  );
}

function BackButton({ top }: { top: number }) {
  return (
    <Pressable onPress={goBack} hitSlop={8} style={({ pressed }) => [s.back, { top: top + 8 }, pressed && s.pressed]} accessibilityRole="button" accessibilityLabel="Go back">
      <Icon ios="chevron.left" md="arrow_back" size={20} />
    </Pressable>
  );
}

function DetailSkeleton({ bannerH }: { bannerH: number }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={s.root}>
      <Skeleton width="100%" height={bannerH + insets.top} radius={0} />
      <View style={s.infoRow}>
        <Skeleton width={120} height={180} radius={10} />
        <View style={{ flex: 1, gap: 10 }}>
          <Skeleton width="80%" height={28} radius={8} />
          <Skeleton width="60%" height={28} radius={8} />
          <Skeleton width="100%" height={80} radius={8} />
        </View>
      </View>
      <View style={[s.body, { marginTop: 18 }]}>
        <Skeleton width="100%" height={54} radius={12} />
        <Skeleton width="100%" height={50} radius={12} />
      </View>
      <BackButton top={insets.top} />
    </View>
  );
}

const hair = StyleSheet.hairlineWidth;
const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  fadeTop: { position: 'absolute', top: 0, left: 0, right: 0 },
  titleArt: { position: 'absolute', left: 20, right: 20, bottom: 14, alignItems: 'center' },
  logo: { width: '78%', height: 92 },
  bigTitle: {
    fontSize: 30,
    lineHeight: 34,
    fontWeight: '600',
    letterSpacing: -0.4,
    color: colors.text,
    textAlign: 'center',
    textShadowColor: 'rgba(0,0,0,0.7)',
    textShadowRadius: 12,
  },
  infoRow: { flexDirection: 'row', gap: 14, paddingHorizontal: layout.gutter, marginTop: 6 },
  poster: { width: 120, height: 180, borderRadius: 10, overflow: 'hidden', backgroundColor: colors.card, borderWidth: hair, borderColor: 'rgba(255,255,255,0.16)' },
  romaji: { fontSize: 14, color: colors.muted },
  facts: { fontSize: 14, lineHeight: 21, color: colors.textDim },
  score: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  scoreText: { fontSize: 16, fontWeight: '600', color: colors.text, fontVariant: ['tabular-nums'] },
  synopsis: { fontSize: 14.5, lineHeight: 21, color: 'rgba(229,231,235,0.86)' },
  readMore: { fontSize: 14, fontWeight: '500', color: colors.text },
  body: { paddingHorizontal: layout.gutter, gap: 14, marginTop: 16 },
  genres: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  genre: { paddingHorizontal: 11, paddingVertical: 6, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.08)' },
  genreText: { fontSize: 12.5, fontWeight: '500', color: colors.text },
  airing: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 50, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(255,255,255,0.16)' },
  airingText: { flex: 1, fontSize: 14.5, fontWeight: '500', color: colors.text },
  airingWhen: { fontSize: 13, color: colors.muted },
  watch: { height: 54, borderRadius: 12, backgroundColor: colors.text, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  watchText: { fontSize: 16.5, fontWeight: '600', color: '#000' },
  row: { flexDirection: 'row', gap: 12 },
  outline: { flex: 1, minWidth: 0, height: 50, paddingHorizontal: 8, borderRadius: 12, overflow: 'hidden', backgroundColor: colors.card, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  below: { gap: 34, marginTop: 30 },
  outlineText: { flexShrink: 1, fontSize: 14.5, fontWeight: '500', color: colors.text },
  loadingMore: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, paddingVertical: 10 },
  loadingText: { fontSize: 12.5, color: colors.muted },
  bar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(0,0,0,0.96)',
    borderBottomWidth: hair,
    borderBottomColor: colors.border,
    justifyContent: 'center',
    paddingLeft: 64,
    paddingRight: 16,
  },
  barTitle: { fontSize: 17, fontWeight: '400', color: colors.text },
  back: {
    position: 'absolute',
    left: 12,
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.5)',
    borderWidth: hair,
    borderColor: 'rgba(255,255,255,0.2)',
    zIndex: 40,
  },
  flying: { position: 'absolute', overflow: 'hidden', backgroundColor: colors.card, zIndex: 35 },
  pressed: { opacity: 0.8 },
});
