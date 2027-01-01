import { LinearGradient } from 'expo-linear-gradient';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Animated, BackHandler, Linking, Platform, Pressable, StyleSheet, Text, View, type GestureResponderEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PillButton } from '@/components/buttons';
import { Icon } from '@/components/icon';
import { PanelEpisodes, PanelGroup, PanelRow, PanelSegment, PanelSwitch, PlayerPanel, type IconPair } from '@/components/player-panel';
import { NO_BROWSER_PAN, Scrubber } from '@/components/player-scrubber';
import { setPlayerPrefs, SUB_STYLE_DEFAULT, usePlayerPrefs, type PlayerPrefs } from '@/lib/player-prefs';
import type { EpisodeItem, SeasonItem } from '@/lib/types';
import { formatClock, parseVtt, type VttCue } from '@/lib/vtt';
import { colors, radius } from '@/theme';

export interface DirectStreamSource {
  url: string;
  type: 'mp4' | 'hls';
  quality: string;
  language: string;
  headers?: Record<string, string>;
  speedTag?: string;
  downloadUrl?: string;
}

export interface DirectCaptionTrack {
  label: string;
  lang: string;
  url: string;
}

type MenuPage = 'main' | 'quality' | 'audio' | 'subtitles' | 'style' | 'speed' | 'download' | 'episodes';

const TITLES: Record<MenuPage, string> = {
  main: 'Settings',
  quality: 'Quality',
  audio: 'Audio',
  subtitles: 'Subtitles',
  style: 'Subtitle style',
  speed: 'Speed',
  download: 'Download',
  episodes: 'Episodes',
};

const WEB = Platform.OS === 'web';
const HUD_MS = 3500;
const DOUBLE_TAP_MS = 270;
/** A swipe across the whole screen moves this many seconds. */
const SWIPE_SECONDS = 120;
const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
const SUB_SIZES = [
  { label: 'S', size: 14 },
  { label: 'M', size: 17 },
  { label: 'L', size: 21 },
  { label: 'XL', size: 26 },
];
const SUB_COLORS = [
  { name: 'White', hex: '#ffffff' },
  { name: 'Yellow', hex: '#fde047' },
  { name: 'Blue', hex: '#7dd3fc' },
  { name: 'Green', hex: '#86efac' },
  { name: 'Pink', hex: '#f9a8d4' },
];
const SUB_BGS = [
  { label: 'Off', bg: 'transparent' },
  { label: 'Soft', bg: 'rgba(0,0,0,0.48)' },
  { label: 'Solid', bg: 'rgba(0,0,0,0.88)' },
];
const SUB_EDGES = ['Shadow', 'Outline', 'Off'] as const;

const qNum = (q: string) => Number(q.match(/(\d{3,4})/)?.[1] || 0);

function qualityTag(q: string): string | undefined {
  const n = qNum(q);
  if (n >= 2160) return '4K';
  if (n >= 1080) return 'Full HD';
  if (n >= 720) return 'HD';
  return undefined;
}

/** `list` goes from best to lowest. */
function startQuality(list: string[], prefs: PlayerPrefs): string {
  const lowest = list[list.length - 1] ?? '';
  if (prefs.dataSaver) return lowest;
  if (!prefs.quality) return list[0] ?? '';
  const wanted = qNum(prefs.quality);
  return list.find((q) => qNum(q) <= wanted) ?? lowest;
}

const clock = (t: number) => formatClock(Math.max(0, t));

type Touch = { x: number; y: number; startX: number; from: number; target: number; spread: number; mode: 'tap' | 'seek' | 'hold' | 'pinch' | 'none' };

/**
 * Player for direct streams (expo-video) with touch controls:
 * tap = show or hide, double tap left / right = 10 s, swipe = seek,
 * hold = 2x speed, pinch = fill the screen, lock = ignore touches.
 */
export function NativePlayer({
  title,
  streams,
  captions,
  seasons = [],
  seasonNum = 1,
  browseSeasonNum,
  episodeNum = 1,
  episodes = [],
  episodesLoading = false,
  autoNext = true,
  onAutoNext,
  rate = 1,
  onRate,
  muted = false,
  onMuted,
  downloadNote,
  onDownload,
  onSelectSeason,
  onSelectEpisode,
  onBack,
  onEnded,
}: {
  title?: string;
  streams: DirectStreamSource[];
  captions: DirectCaptionTrack[];
  seasons?: SeasonItem[];
  seasonNum?: number;
  browseSeasonNum?: number;
  episodeNum?: number;
  episodes?: EpisodeItem[];
  episodesLoading?: boolean;
  autoNext?: boolean;
  onAutoNext?: (on: boolean) => void;
  rate?: number;
  onRate?: (rate: number) => void;
  muted?: boolean;
  onMuted?: (muted: boolean) => void;
  /** e.g. "Downloaded" when this video is already in Downloads. */
  downloadNote?: string;
  /** Saves inside the app. Returns what to tell the user. */
  onDownload?: (stream: DirectStreamSource) => string;
  onSelectSeason?: (season: number) => void;
  onSelectEpisode?: (season: number, episode: number) => void;
  onBack?: () => void;
  onEnded?: () => void;
}) {
  const insets = useSafeAreaInsets();
  const prefs = usePlayerPrefs();
  const videoRef = useRef<VideoView>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });

  /* ───────────── Which file plays ───────────── */

  const langs = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const st of streams) {
      const arr = map.get(st.language) ?? [];
      if (st.quality && !arr.includes(st.quality)) arr.push(st.quality);
      map.set(st.language, arr);
    }
    return [...map.entries()].map(([lang, qs]) => ({ lang, qualities: [...qs].sort((a, b) => qNum(b) - qNum(a)) }));
  }, [streams]);

  // A downloaded copy wins: it is already on the phone.
  const [saved] = useState(() => streams.find((x) => x.speedTag === 'Offline'));
  const [selectedLang, setSelectedLang] = useState<string>(
    () => saved?.language ?? [prefs.language, 'English'].find((l) => l && langs.some((x) => x.lang === l)) ?? langs[0]?.lang ?? 'English',
  );
  const langStreams = useMemo(() => streams.filter((x) => x.language === selectedLang).sort((a, b) => qNum(b.quality) - qNum(a.quality)), [streams, selectedLang]);
  const qualities = useMemo(() => Array.from(new Set(langStreams.map((x) => x.quality))), [langStreams]);
  const [selectedQuality, setSelectedQuality] = useState<string>(() => saved?.quality ?? startQuality(qualities, prefs));

  const activeSource = useMemo(() => {
    const pool = langStreams.length ? langStreams : streams;
    return pool.find((x) => x.quality === selectedQuality) || pool[0];
  }, [langStreams, streams, selectedQuality]);

  const downloadList = useMemo(() => {
    const seen = new Set<string>();
    return [...streams]
      .filter((x) => x.speedTag !== 'Offline')
      .sort((a, b) => {
        const mine = Number(b.language === selectedLang) - Number(a.language === selectedLang);
        return mine || a.language.localeCompare(b.language) || qNum(b.quality) - qNum(a.quality);
      })
      .filter((st) => {
        const k = `${st.language.toLowerCase()}:${qNum(st.quality)}:${st.speedTag || ''}`;
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      });
  }, [streams, selectedLang]);

  /* ───────────── Player ───────────── */

  // The hook only gets the first file. It would restart at 0:00 on every change,
  // so later files are swapped in below, at the same position.
  const [first] = useState(activeSource);
  const player = useVideoPlayer({ uri: first.url, headers: first.headers }, (p) => {
    p.timeUpdateEventInterval = 0.25;
    p.playbackRate = rate;
    p.muted = muted;
    p.play();
  });
  const playerRef = useRef(player);
  useEffect(() => {
    playerRef.current = player;
  }, [player]);

  const [playing, setPlaying] = useState(true);
  const [buffering, setBuffering] = useState(true);
  const [failed, setFailed] = useState(false);
  const [reload, setReload] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [duration, setDuration] = useState(0);
  const posRef = useRef(0);
  const swapping = useRef(false);
  const [showHud, setShowHud] = useState(true);

  const loadedKey = useRef(`${first.url}#0`);
  useEffect(() => {
    const key = `${activeSource.url}#${reload}`;
    if (loadedKey.current === key) return;
    loadedKey.current = key;
    const p = playerRef.current;
    const at = posRef.current;
    swapping.current = true;
    p.replaceAsync({ uri: activeSource.url, headers: activeSource.headers })
      .then(() => {
        if (loadedKey.current !== key) return;
        if (at > 1) p.currentTime = at;
        p.playbackRate = rate;
        p.play();
      })
      .catch(() => setFailed(true))
      .finally(() => {
        if (loadedKey.current === key) swapping.current = false;
      });
  }, [activeSource, reload, rate]);

  useEffect(() => {
    const subs = [
      player.addListener('playingChange', (ev) => setPlaying(ev.isPlaying)),
      player.addListener('statusChange', (ev) => {
        setBuffering(ev.status === 'loading');
        setFailed(ev.status === 'error');
        if (ev.status === 'readyToPlay' && player.duration > 0) setDuration(player.duration);
      }),
      player.addListener('timeUpdate', (ev) => {
        if (swapping.current) return; // a new file reports 0 until it has jumped
        posRef.current = ev.currentTime;
        setCurrentTime(ev.currentTime);
        setBuffered(ev.bufferedPosition);
        if (player.duration > 0) setDuration(player.duration);
      }),
      player.addListener('playToEnd', () => {
        setShowHud(true);
        if (autoNext) onEnded?.();
      }),
    ];
    return () => subs.forEach((x) => x.remove());
  }, [player, onEnded, autoNext]);

  /* ───────────── Controls: shown, hidden, locked ───────────── */

  const [hudTick, setHudTick] = useState(0);
  const [scrubbing, setScrubbing] = useState(false);
  const [locked, setLocked] = useState(false);
  const [showUnlock, setShowUnlock] = useState(false);
  const [menu, setMenu] = useState<MenuPage | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const hudOn = showHud && !locked && !menu && !failed;

  const [hudOpacity] = useState(() => new Animated.Value(1));
  useEffect(() => {
    Animated.timing(hudOpacity, { toValue: hudOn ? 1 : 0, duration: 160, useNativeDriver: true }).start();
  }, [hudOn, hudOpacity]);

  /** Show the controls and start the countdown again. */
  const poke = () => {
    setShowHud(true);
    setHudTick((n) => n + 1);
  };

  useEffect(() => {
    if (!hudOn || !playing || buffering || scrubbing) return;
    const t = setTimeout(() => setShowHud(false), HUD_MS);
    return () => clearTimeout(t);
  }, [hudOn, playing, buffering, scrubbing, hudTick]);

  useEffect(() => {
    if (!showUnlock) return;
    const t = setTimeout(() => setShowUnlock(false), 2500);
    return () => clearTimeout(t);
  }, [showUnlock]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  // Android back: close the panel first; do nothing while locked.
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (locked) setShowUnlock(true);
      else if (menu) setMenu(null);
      else return false;
      return true;
    });
    return () => sub.remove();
  }, [locked, menu]);

  // Slow network: after 8 s of waiting, go one quality down.
  useEffect(() => {
    if (!buffering || !playing || failed) return;
    const idx = qualities.indexOf(activeSource.quality);
    if (idx < 0 || idx >= qualities.length - 1) return;
    const t = setTimeout(() => {
      setSelectedQuality(qualities[idx + 1]);
      setToast(`Slow network. Switched to ${qualities[idx + 1]}`);
    }, 8000);
    return () => clearTimeout(t);
  }, [buffering, playing, failed, qualities, activeSource.quality]);

  /* ───────────── Seeking and touch ───────────── */

  const seekTo = (t: number) => {
    const next = Math.max(0, duration > 0 ? Math.min(duration - 0.5, t) : t);
    playerRef.current.currentTime = next;
    posRef.current = next;
    setCurrentTime(next);
  };

  const [skip, setSkip] = useState<{ dir: 1 | -1; total: number } | null>(null);
  const [swipeTo, setSwipeTo] = useState<number | null>(null);
  const [holding, setHolding] = useState(false);
  const touch = useRef<Touch | null>(null);
  const lastTap = useRef<{ time: number; zone: number }>({ time: 0, zone: 0 });
  const lastSkip = useRef<{ time: number; dir: number }>({ time: 0, dir: 0 });
  const tapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const skipTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      for (const t of [tapTimer, holdTimer, skipTimer]) if (t.current) clearTimeout(t.current);
    },
    [],
  );

  const skipBy = (dir: 1 | -1) => {
    seekTo(posRef.current + dir * 10);
    setSkip((prev) => ({ dir, total: prev?.dir === dir ? prev.total + 10 : 10 }));
    lastSkip.current = { time: Date.now(), dir };
    if (skipTimer.current) clearTimeout(skipTimer.current);
    skipTimer.current = setTimeout(() => setSkip(null), 700);
  };

  const onTap = (x: number) => {
    if (locked) return setShowUnlock(true);
    const zone = x < size.w * 0.36 ? -1 : x > size.w * 0.64 ? 1 : 0;
    const now = Date.now();
    // Keep tapping after a double tap: +10 s each time.
    if (zone && lastSkip.current.dir === zone && now - lastSkip.current.time < 700) return skipBy(zone);
    if (zone && lastTap.current.zone === zone && now - lastTap.current.time < DOUBLE_TAP_MS) {
      if (tapTimer.current) clearTimeout(tapTimer.current);
      lastTap.current.time = 0;
      return skipBy(zone);
    }
    lastTap.current = { time: now, zone };
    const toggle = () => (showHud ? setShowHud(false) : poke());
    if (!zone) return toggle();
    if (tapTimer.current) clearTimeout(tapTimer.current);
    tapTimer.current = setTimeout(toggle, DOUBLE_TAP_MS);
  };

  const spreadOf = (e: GestureResponderEvent) => {
    const [a, b] = e.nativeEvent.touches;
    return a && b ? Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY) : 0;
  };

  const onGrant = (e: GestureResponderEvent) => {
    const { pageX, pageY, locationX } = e.nativeEvent;
    touch.current = { x: pageX, y: pageY, startX: locationX, from: posRef.current, target: posRef.current, spread: 0, mode: 'tap' };
    if (locked || !playing) return;
    holdTimer.current = setTimeout(() => {
      if (touch.current?.mode !== 'tap') return;
      touch.current.mode = 'hold';
      playerRef.current.playbackRate = 2;
      setHolding(true);
    }, 450);
  };

  const onMove = (e: GestureResponderEvent) => {
    const g = touch.current;
    if (!g || locked) return;
    const spread = spreadOf(e);
    if (spread && g.mode !== 'hold') {
      if (holdTimer.current) clearTimeout(holdTimer.current);
      setSwipeTo(null);
      if (g.mode !== 'pinch') {
        g.mode = 'pinch';
        g.spread = spread;
      } else if (spread > g.spread * 1.15 && !prefs.fill) setFill(true);
      else if (spread < g.spread * 0.87 && prefs.fill) setFill(false);
      return;
    }
    const dx = e.nativeEvent.pageX - g.x;
    const dy = e.nativeEvent.pageY - g.y;
    if (g.mode === 'tap' && Math.hypot(dx, dy) > 14) {
      if (holdTimer.current) clearTimeout(holdTimer.current);
      // Swipes that start at the very edge belong to the phone's back gesture.
      const edge = g.startX < 24 || g.startX > size.w - 24;
      g.mode = Math.abs(dx) > Math.abs(dy) * 1.4 && !edge && duration > 0 ? 'seek' : 'none';
    }
    if (g.mode === 'seek') {
      g.target = Math.min(duration, Math.max(0, g.from + (dx / Math.max(1, size.w)) * SWIPE_SECONDS));
      setSwipeTo(g.target);
    }
  };

  const onRelease = (cancelled: boolean) => {
    const g = touch.current;
    touch.current = null;
    if (holdTimer.current) clearTimeout(holdTimer.current);
    if (!g) return;
    if (g.mode === 'hold') {
      playerRef.current.playbackRate = rate;
      setHolding(false);
    } else if (g.mode === 'seek') {
      if (!cancelled) seekTo(g.target);
      setSwipeTo(null);
    } else if (g.mode === 'tap' && !cancelled) onTap(g.startX);
  };

  /* ───────────── Actions ───────────── */

  const togglePlay = () => {
    const p = playerRef.current;
    if (playing) p.pause();
    else if (duration > 0 && posRef.current >= duration - 1) p.replay();
    else p.play();
    poke();
  };

  const setFill = (fill: boolean) => {
    setPlayerPrefs({ fill });
    setToast(fill ? 'Fill screen' : 'Full picture');
  };

  const pickQuality = (q: string) => {
    setPlayerPrefs({ dataSaver: false, quality: q });
    setSelectedQuality(q);
    setMenu(null);
  };

  const setSaver = (on: boolean) => {
    const next = { ...prefs, dataSaver: on };
    setPlayerPrefs(next);
    setSelectedQuality(startQuality(qualities, next));
  };

  const retry = () => {
    setFailed(false);
    setBuffering(true);
    setReload((n) => n + 1);
  };

  const pip = () => {
    const p = videoRef.current?.startPictureInPicture();
    p?.catch(() => setToast('Picture in picture isn’t available here'));
  };

  const download = (st: DirectStreamSource) => {
    setMenu(null);
    if (onDownload && st.type === 'mp4') setToast(onDownload(st));
    else Linking.openURL(st.downloadUrl || st.url).catch(() => setToast('Couldn’t open the download'));
  };

  /* ───────────── Subtitles ───────────── */

  const english = useMemo(() => captions.find((c) => /^en(g|glish)?$/i.test(c.lang.trim()) || /\benglish\b/i.test(c.label))?.label ?? null, [captions]);
  const activeSub = prefs.subtitle === null ? null : (captions.find((c) => c.label === prefs.subtitle)?.label ?? english);
  const subUrl = captions.find((c) => c.label === activeSub)?.url;
  const [loadedCues, setLoadedCues] = useState<{ url: string; cues: VttCue[] } | null>(null);

  useEffect(() => {
    if (!subUrl) return;
    let cancelled = false;
    fetch(subUrl, { headers: { Referer: 'https://goembed.site/', Origin: 'https://goembed.site' } })
      .then((r) => (r.ok ? r.text() : ''))
      .then((txt) => {
        if (!cancelled && txt) setLoadedCues({ url: subUrl, cues: parseVtt(txt) });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [subUrl]);

  const cue = subUrl && loadedCues?.url === subUrl ? loadedCues.cues.find((c) => currentTime >= c.start && currentTime <= c.end)?.text : undefined;
  const edge = SUB_EDGES[prefs.subEdge];
  const subStyle = {
    fontSize: SUB_SIZES[prefs.subSize].size,
    lineHeight: Math.round(SUB_SIZES[prefs.subSize].size * 1.35),
    color: SUB_COLORS[prefs.subColor].hex,
    backgroundColor: SUB_BGS[prefs.subBg].bg,
    fontWeight: prefs.subBold ? ('700' as const) : ('400' as const),
    textShadowColor: edge === 'Off' ? 'transparent' : edge === 'Outline' ? '#000' : 'rgba(0,0,0,0.88)',
    textShadowOffset: { width: 0, height: edge === 'Shadow' ? 1.5 : 0 },
    textShadowRadius: edge === 'Off' ? 0 : edge === 'Outline' ? 3 : 4,
  };

  /* ───────────── Layout ───────────── */

  const narrow = size.w > 0 && size.w < 600;
  const pad = { paddingLeft: insets.left + 12, paddingRight: insets.right + 12 };
  const hasEpisodes = episodes.length > 0 || seasons.length > 0;
  const hit = hudOn ? 'box-none' : 'none'; // on every layer: in a browser, hidden buttons would still take touches
  const openMenu = (page: MenuPage) => () => setMenu(page);

  return (
    <View style={s.root} onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      <VideoView ref={videoRef} player={player} style={StyleSheet.absoluteFill} nativeControls={false} allowsPictureInPicture contentFit={prefs.fill ? 'cover' : 'contain'} />

      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: hudOpacity }]}>
        <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.3)' }]} />
        <LinearGradient colors={['rgba(0,0,0,0.7)', 'transparent']} style={s.topShade} />
        <LinearGradient colors={['transparent', 'rgba(0,0,0,0.8)']} style={s.bottomShade} />
      </Animated.View>

      {!!cue && !failed && !scrubbing && !(hudOn && size.h < 300) && (
        <View pointerEvents="none" style={[s.subWrap, { bottom: insets.bottom + (hudOn ? 92 : narrow ? 12 : 24), left: insets.left + 24, right: insets.right + 24 }]}>
          <Text style={[s.subText, subStyle]}>{cue}</Text>
        </View>
      )}

      {/* Touch surface under the buttons */}
      <View
        style={[StyleSheet.absoluteFill, NO_BROWSER_PAN]}
        onStartShouldSetResponder={() => true}
        onResponderGrant={onGrant}
        onResponderMove={onMove}
        onResponderRelease={() => onRelease(false)}
        onResponderTerminate={() => onRelease(true)}
      />

      {buffering && !hudOn && !failed && (
        <View pointerEvents="none" style={s.center}>
          <ActivityIndicator size="large" color="#fff" />
        </View>
      )}

      {!!skip && (
        <View pointerEvents="none" style={[s.skip, skip.dir < 0 ? s.skipLeft : s.skipRight]}>
          <Icon ios={skip.dir < 0 ? 'backward.fill' : 'forward.fill'} md={skip.dir < 0 ? 'fast_rewind' : 'fast_forward'} size={26} color="#fff" />
          <Text style={s.skipText}>{skip.total} seconds</Text>
        </View>
      )}

      {swipeTo !== null && (
        <View pointerEvents="none" style={s.center}>
          <View style={s.swipe}>
            <Text style={s.swipeTime}>{clock(swipeTo)}</Text>
            <Text style={s.swipeDelta}>{`${swipeTo >= currentTime ? '+' : '−'}${clock(Math.abs(swipeTo - currentTime))}`}</Text>
          </View>
        </View>
      )}

      <Animated.View pointerEvents={hit} style={[StyleSheet.absoluteFill, { opacity: swipeTo === null ? hudOpacity : 0 }]} aria-hidden={!hudOn}>
        <View pointerEvents={hit} style={[s.center, { paddingBottom: narrow ? 0 : 32, opacity: scrubbing || skip ? 0 : 1 }]}>
          <View pointerEvents={hit} style={[s.middle, { gap: narrow ? 28 : 56 }]}>
            <IconButton icon={['gobackward.10', 'replay_10']} size={32} box={56} label="Back 10 seconds" onPress={() => (skipBy(-1), poke())} />
            <Pressable onPress={togglePlay} style={({ pressed }) => [s.play, pressed && s.pressed]} hitSlop={8} accessibilityRole="button" accessibilityLabel={playing ? 'Pause' : 'Play'}>
              {buffering ? <ActivityIndicator color="#fff" /> : <Icon ios={playing ? 'pause.fill' : 'play.fill'} md={playing ? 'pause' : 'play_arrow'} size={40} color="#fff" />}
            </Pressable>
            <IconButton icon={['goforward.10', 'forward_10']} size={32} box={56} label="Forward 10 seconds" onPress={() => (skipBy(1), poke())} />
          </View>
        </View>

        <View pointerEvents={hit} style={[s.top, pad, { paddingTop: insets.top + (narrow ? 4 : 10) }]}>
          {!!onBack && <IconButton icon={['chevron.left', 'arrow_back']} size={24} label="Go back" onPress={onBack} />}
          <View style={{ flex: 1, minWidth: 0 }} pointerEvents="none">
            <Text style={s.title} numberOfLines={1}>
              {title || ''}
            </Text>
            <Text style={s.subtitle} numberOfLines={1}>
              {`${activeSource.quality} · ${activeSource.language}`}
            </Text>
          </View>
          {hasEpisodes && <TextButton icon={['list.bullet', 'playlist_play']} label={narrow ? '' : 'Episodes'} a11y="Episodes" onPress={openMenu('episodes')} />}
          <IconButton
            icon={['lock.fill', 'lock']}
            label="Lock controls"
            onPress={() => {
              setLocked(true);
              setShowUnlock(true);
            }}
          />
          <IconButton icon={['gearshape.fill', 'settings']} label="Settings" onPress={openMenu('main')} />
        </View>

        <View pointerEvents={hit} style={[s.bottom, pad, { paddingBottom: insets.bottom + (narrow ? 0 : 6) }]}>
          <View style={s.timeline}>
            <Text style={s.time}>{clock(currentTime)}</Text>
            <Scrubber
              position={currentTime}
              duration={duration}
              buffered={buffered}
              onSeek={(t) => {
                seekTo(t);
                poke();
              }}
              onScrubbing={setScrubbing}
            />
            <Text style={[s.time, { textAlign: 'right', color: colors.textDim }]}>{duration > 0 ? `-${clock(duration - currentTime)}` : '0:00'}</Text>
          </View>
          <View style={s.actions}>
            <View style={s.side}>
              <TextButton icon={['gauge.with.dots.needle.67percent', 'speed']} label={narrow ? '' : rate === 1 ? 'Speed' : `${rate}x`} a11y={`Speed, ${rate}x`} onPress={openMenu('speed')} />
              {langs.length > 1 && <TextButton icon={['waveform', 'graphic_eq']} label={narrow ? '' : activeSource.language} a11y={`Audio, ${activeSource.language}`} onPress={openMenu('audio')} />}
              {captions.length > 0 && (
                <TextButton icon={['captions.bubble', activeSub ? 'closed_caption' : 'closed_caption_disabled']} label={narrow ? '' : 'Subtitles'} a11y={`Subtitles, ${activeSub ?? 'off'}`} onPress={openMenu('subtitles')} />
              )}
            </View>
            <View style={s.side}>
              <IconButton icon={['arrow.down.circle', 'download']} size={22} label="Download" onPress={openMenu('download')} />
              <IconButton icon={['pip.enter', 'picture_in_picture_alt']} size={22} label="Picture in picture" onPress={pip} />
              <IconButton
                icon={prefs.fill ? ['rectangle.arrowtriangle.2.inward', 'fit_screen'] : ['rectangle.arrowtriangle.2.outward', 'aspect_ratio']}
                size={22}
                label={prefs.fill ? 'Show full picture' : 'Fill screen'}
                onPress={() => (setFill(!prefs.fill), poke())}
              />
              {/* On a phone the player already covers the screen. */}
              {WEB && <IconButton icon={['arrow.up.left.and.arrow.down.right', 'fullscreen']} label="Full screen" onPress={() => void videoRef.current?.enterFullscreen()} />}
            </View>
          </View>
        </View>
      </Animated.View>

      {failed && (
        <View style={s.failed}>
          <Text style={s.failedTitle} accessibilityRole="header">
            This video didn’t load
          </Text>
          <Text style={s.failedText}>Check your internet, or try another quality.</Text>
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
            <PillButton label="Try again" onPress={retry} style={{ height: 44 }} />
            {qualities.length > 1 && <PillButton label="Change quality" variant="glass" onPress={openMenu('quality')} style={{ height: 44 }} />}
          </View>
          {!!onBack && (
            <View style={{ position: 'absolute', top: insets.top + 10, left: insets.left + 12 }}>
              <IconButton icon={['chevron.left', 'arrow_back']} size={24} label="Go back" onPress={onBack} />
            </View>
          )}
        </View>
      )}

      {(!!toast || holding) && (
        <View pointerEvents="none" style={[s.toastWrap, { top: insets.top + (narrow ? 12 : 20) }]}>
          <View style={s.toast}>
            <Text style={s.toastText}>{holding ? '2x speed' : toast}</Text>
          </View>
        </View>
      )}

      {locked && showUnlock && (
        <View pointerEvents="box-none" style={s.center}>
          <Pressable
            onPress={() => {
              setLocked(false);
              setShowUnlock(false);
              poke();
            }}
            style={({ pressed }) => [s.unlock, pressed && { opacity: 0.85 }]}
            accessibilityRole="button"
            accessibilityLabel="Tap to unlock">
            <Icon ios="lock.fill" md="lock" size={18} color="#000" />
            <Text style={s.unlockText}>Tap to unlock</Text>
          </Pressable>
        </View>
      )}

      {!!menu && !locked && (
        <PlayerPanel key={menu} title={TITLES[menu]} onBack={menu === 'main' || menu === 'episodes' ? undefined : openMenu('main')} onClose={() => setMenu(null)} scroll={menu !== 'episodes'}>
          {menu === 'main' && (
            <>
              <PanelGroup>
                <PanelRow icon={['sparkles.tv', 'hd']} label="Quality" value={prefs.dataSaver ? `${activeSource.quality} · Saver` : activeSource.quality} onPress={openMenu('quality')} />
                <PanelRow icon={['waveform', 'graphic_eq']} label="Audio" value={activeSource.language} onPress={openMenu('audio')} />
                <PanelRow icon={['gauge.with.dots.needle.67percent', 'speed']} label="Speed" value={rate === 1 ? 'Normal' : `${rate}x`} onPress={openMenu('speed')} />
                <PanelRow icon={['server.rack', 'dns']} label="Server" value="PIKA" />
              </PanelGroup>
              <PanelGroup>
                {captions.length > 0 && <PanelRow icon={['captions.bubble', 'closed_caption']} label="Subtitles" value={activeSub || 'Off'} onPress={openMenu('subtitles')} />}
                <PanelRow icon={['textformat.size', 'text_fields']} label="Subtitle style" onPress={openMenu('style')} />
              </PanelGroup>
              <PanelGroup>
                {hasEpisodes && !!onAutoNext && <PanelSwitch icon={['forward.end.fill', 'skip_next']} label="Play next episode" value={autoNext} onChange={onAutoNext} />}
                <PanelSwitch
                  icon={['speaker.slash.fill', 'volume_off']}
                  label="Mute"
                  value={muted}
                  onChange={(v) => {
                    playerRef.current.muted = v;
                    onMuted?.(v);
                  }}
                />
                <PanelRow icon={['arrow.down.circle', 'download']} label="Download" value={downloadNote} onPress={openMenu('download')} />
              </PanelGroup>
            </>
          )}

          {menu === 'quality' && (
            <>
              <PanelGroup>
                {qualities.map((q) => (
                  <PanelRow key={q} label={q} hint={qualityTag(q)} selected={q === activeSource.quality} onPress={() => pickQuality(q)} />
                ))}
              </PanelGroup>
              {qualities.length > 1 && (
                <PanelGroup>
                  <PanelSwitch icon={['leaf', 'data_saver_on']} label="Data saver" value={prefs.dataSaver} onChange={setSaver} />
                </PanelGroup>
              )}
              <Text style={s.note}>If the video keeps stopping, the player moves to a lower quality by itself.</Text>
            </>
          )}

          {menu === 'audio' && (
            <PanelGroup>
              {langs.map((item) => (
                <PanelRow
                  key={item.lang}
                  label={item.lang}
                  hint={`Up to ${item.qualities[0]}`}
                  selected={item.lang === activeSource.language}
                  onPress={() => {
                    setPlayerPrefs({ language: item.lang });
                    setSelectedLang(item.lang);
                    // Keep the quality when this language has it.
                    if (!item.qualities.includes(selectedQuality)) setSelectedQuality(startQuality(item.qualities, prefs));
                    setMenu(null);
                  }}
                />
              ))}
            </PanelGroup>
          )}

          {menu === 'subtitles' && (
            <>
              <PanelGroup>
                {[null, ...captions.map((c) => c.label)].map((label) => (
                  <PanelRow
                    key={label ?? 'off'}
                    label={label ?? 'Off'}
                    selected={label === activeSub}
                    onPress={() => {
                      setPlayerPrefs({ subtitle: label });
                      setMenu(null);
                    }}
                  />
                ))}
              </PanelGroup>
              <PanelGroup>
                <PanelRow icon={['textformat.size', 'text_fields']} label="Subtitle style" onPress={openMenu('style')} />
              </PanelGroup>
            </>
          )}

          {menu === 'style' && (
            <>
              <View style={s.preview}>
                <Text style={[s.subText, subStyle]}>This is how it looks</Text>
              </View>
              <PanelGroup>
                <PanelSegment label="Size" options={SUB_SIZES.map((x, key) => ({ key, label: x.label }))} value={prefs.subSize} onChange={(subSize) => setPlayerPrefs({ subSize })} />
                <View style={s.colorRow}>
                  <Text style={s.colorLabel}>Color</Text>
                  {SUB_COLORS.map((c, i) => (
                    <Pressable key={c.hex} onPress={() => setPlayerPrefs({ subColor: i })} style={[s.ring, i === prefs.subColor && s.ringOn]} accessibilityRole="button" accessibilityState={{ selected: i === prefs.subColor }} accessibilityLabel={`Color: ${c.name}`}>
                      <View style={[s.dot, { backgroundColor: c.hex }]} />
                    </Pressable>
                  ))}
                </View>
                <PanelSegment label="Box" options={SUB_BGS.map((x, key) => ({ key, label: x.label }))} value={prefs.subBg} onChange={(subBg) => setPlayerPrefs({ subBg })} />
                <PanelSegment label="Edge" options={SUB_EDGES.map((label, key) => ({ key, label }))} value={prefs.subEdge} onChange={(subEdge) => setPlayerPrefs({ subEdge })} />
                <PanelSwitch label="Bold text" value={prefs.subBold} onChange={(subBold) => setPlayerPrefs({ subBold })} />
              </PanelGroup>
              <PanelGroup>
                <PanelRow icon={['arrow.counterclockwise', 'refresh']} label="Reset style" onPress={() => setPlayerPrefs(SUB_STYLE_DEFAULT)} />
              </PanelGroup>
            </>
          )}

          {menu === 'speed' && (
            <PanelGroup>
              {SPEEDS.map((sp) => (
                <PanelRow
                  key={sp}
                  label={sp === 1 ? 'Normal' : `${sp}x`}
                  selected={sp === rate}
                  onPress={() => {
                    playerRef.current.playbackRate = sp;
                    onRate?.(sp);
                    setMenu(null);
                  }}
                />
              ))}
            </PanelGroup>
          )}

          {menu === 'download' &&
            (downloadList.length ? (
              <>
                {!!downloadNote && <Text style={s.note}>{downloadNote}</Text>}
                {[...new Set(downloadList.map((x) => x.language))].map((lang) => (
                  <PanelGroup key={lang} title={lang}>
                    {downloadList
                      .filter((x) => x.language === lang)
                      .map((st) => (
                        <PanelRow key={`${st.quality}-${st.speedTag ?? ''}`} icon={['arrow.down.circle', 'download']} label={st.quality} hint={st.speedTag === 'Slow' ? 'Slow' : (qualityTag(st.quality) ?? 'Small file')} onPress={() => download(st)} />
                      ))}
                  </PanelGroup>
                ))}
              </>
            ) : (
              <Text style={s.note}>{downloadNote ?? 'No downloads for this video.'}</Text>
            ))}

          {menu === 'episodes' && (
            <PanelEpisodes
              seasons={seasons}
              season={browseSeasonNum ?? seasonNum}
              playingSeason={seasonNum}
              episodes={episodes}
              playingEpisode={episodeNum}
              loading={episodesLoading}
              onSeason={onSelectSeason}
              onPick={(sn, ep) => {
                setMenu(null);
                onSelectEpisode?.(sn, ep);
              }}
            />
          )}
        </PlayerPanel>
      )}
    </View>
  );
}

function IconButton({ icon, size = 23, box = 44, label, onPress }: { icon: IconPair; size?: number; box?: number; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [s.iconBtn, { width: box, height: box, borderRadius: box / 2 }, pressed && s.pressed]} accessibilityRole="button" accessibilityLabel={label}>
      <Icon ios={icon[0]} md={icon[1]} size={size} color="#fff" />
    </Pressable>
  );
}

function TextButton({ icon, label, a11y, onPress }: { icon: IconPair; label: string; a11y: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [s.textBtn, pressed && s.pressed]} accessibilityRole="button" accessibilityLabel={a11y}>
      <Icon ios={icon[0]} md={icon[1]} size={21} color="#fff" />
      {!!label && (
        <Text style={s.textBtnLabel} numberOfLines={1}>
          {label}
        </Text>
      )}
    </Pressable>
  );
}

const fill = { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 } as const;
const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000', overflow: 'hidden' },
  topShade: { position: 'absolute', top: 0, left: 0, right: 0, height: '30%' },
  bottomShade: { position: 'absolute', bottom: 0, left: 0, right: 0, height: '45%' },
  center: { ...fill, alignItems: 'center', justifyContent: 'center' },
  pressed: { backgroundColor: 'rgba(255,255,255,0.18)' },
  iconBtn: { alignItems: 'center', justifyContent: 'center' },
  textBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, minWidth: 44, height: 44, paddingHorizontal: 10, borderRadius: radius.pill },
  textBtnLabel: { fontSize: 13.5, fontWeight: '700', color: '#fff', maxWidth: 110 },
  middle: { flexDirection: 'row', alignItems: 'center' },
  play: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.14)' },
  top: { position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', gap: 4 },
  title: { fontSize: 15.5, fontWeight: '800', letterSpacing: -0.2, color: '#fff' },
  subtitle: { marginTop: 1, fontSize: 12, fontWeight: '500', color: colors.textDim },
  bottom: { position: 'absolute', bottom: 0, left: 0, right: 0 },
  timeline: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 8 },
  time: { minWidth: 42, fontSize: 12.5, fontWeight: '700', color: '#fff', fontVariant: ['tabular-nums'] },
  actions: { flexDirection: 'row', justifyContent: 'space-between' },
  side: { flexDirection: 'row', alignItems: 'center' },
  subWrap: { position: 'absolute', alignItems: 'center' },
  subText: { textAlign: 'center', paddingHorizontal: 10, paddingVertical: 3, borderRadius: 6, overflow: 'hidden' },
  skip: { position: 'absolute', top: 0, bottom: 0, width: '34%', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: 'rgba(255,255,255,0.12)' },
  skipLeft: { left: 0, borderTopRightRadius: 999, borderBottomRightRadius: 999 },
  skipRight: { right: 0, borderTopLeftRadius: 999, borderBottomLeftRadius: 999 },
  skipText: { fontSize: 13, fontWeight: '700', color: '#fff', fontVariant: ['tabular-nums'] },
  swipe: { alignItems: 'center', paddingHorizontal: 22, paddingVertical: 12, borderRadius: radius.lg, backgroundColor: 'rgba(0,0,0,0.7)' },
  swipeTime: { fontSize: 26, fontWeight: '800', color: '#fff', fontVariant: ['tabular-nums'] },
  swipeDelta: { fontSize: 13, fontWeight: '600', color: colors.textDim, fontVariant: ['tabular-nums'] },
  failed: { ...fill, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24, backgroundColor: '#000' },
  failedTitle: { fontSize: 18, fontWeight: '800', color: '#fff', textAlign: 'center' },
  failedText: { marginTop: 6, fontSize: 14, color: colors.muted, textAlign: 'center' },
  toastWrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  toast: { paddingHorizontal: 16, paddingVertical: 9, borderRadius: radius.pill, backgroundColor: 'rgba(0,0,0,0.78)' },
  toastText: { fontSize: 13, fontWeight: '700', color: '#fff' },
  unlock: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 46, paddingHorizontal: 20, borderRadius: radius.pill, backgroundColor: '#fff' },
  unlockText: { fontSize: 14, fontWeight: '800', color: '#000' },
  note: { fontSize: 12.5, lineHeight: 18, color: colors.muted, paddingHorizontal: 4 },
  preview: { height: 84, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', backgroundColor: '#52525b' },
  colorRow: { flexDirection: 'row', alignItems: 'center', minHeight: 48, paddingLeft: 14, paddingRight: 8, gap: 2, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'rgba(255,255,255,0.06)' },
  colorLabel: { flex: 1, fontSize: 14, fontWeight: '600', color: colors.text },
  ring: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'transparent' },
  ringOn: { borderColor: '#fff' },
  dot: { width: 22, height: 22, borderRadius: 11 },
});
