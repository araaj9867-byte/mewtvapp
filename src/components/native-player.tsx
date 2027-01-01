import { LinearGradient } from 'expo-linear-gradient';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Animated, BackHandler, Easing, Linking, Platform, Pressable, StyleSheet, Text, View, type GestureResponderEvent, type TextStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PillButton } from '@/components/buttons';
import { Fade, NATIVE } from '@/components/fade';
import { Icon } from '@/components/icon';
import { PanelEpisodes, PanelGroup, PanelRow, PanelSegment, PanelSwitch, PlayerPanel, type IconPair } from '@/components/player-panel';
import { NO_BROWSER_PAN, Timeline, type Playhead } from '@/components/player-scrubber';
import { setPlayerPrefs, SUB_STYLE_DEFAULT, usePlayerPrefs, type PlayerPrefs } from '@/lib/player-prefs';
import { createSignal, useSignal, type Signal } from '@/lib/signal';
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
/** A wait shorter than this shows no spinner; it would only flash. */
const SPINNER_MS = 350;
const NO_CUES: VttCue[] = [];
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
    // Land on a picture that is ready to show when one is this close: skipping is much quicker.
    p.seekTolerance = { toleranceBefore: 2, toleranceAfter: 1 };
    p.playbackRate = rate;
    p.muted = muted;
    p.play();
  });
  const playerRef = useRef(player);
  useEffect(() => {
    playerRef.current = player;
  }, [player]);

  const [locked, setLocked] = useState(false);
  const [playing, setPlaying] = useState(true);
  const [buffering, setBuffering] = useState(true);
  const [failed, setFailed] = useState(false);
  const [reload, setReload] = useState(0);
  const [duration, setDuration] = useState(0);
  const [head] = useState(() => createSignal<Playhead>({ time: 0, buffered: 0, swipe: 0 }));
  const jump = useRef({ to: 0, until: 0 });
  const swapping = useRef(false);
  const [showHud, setShowHud] = useState(true);

  const loadedKey = useRef(`${first.url}#0`);
  useEffect(() => {
    const key = `${activeSource.url}#${reload}`;
    if (loadedKey.current === key) return;
    loadedKey.current = key;
    const p = playerRef.current;
    const at = head.get().time;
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
  }, [activeSource, reload, rate, head]);

  useEffect(() => {
    const subs = [
      player.addListener('playingChange', (ev) => setPlaying(ev.isPlaying)),
      player.addListener('statusChange', (ev) => {
        setBuffering(ev.status === 'loading');
        setFailed(ev.status === 'error');
        if (ev.status === 'error') setLocked(false); // the buttons on the error page must work
        if (ev.status === 'readyToPlay' && player.duration > 0) setDuration(player.duration);
      }),
      player.addListener('timeUpdate', (ev) => {
        if (swapping.current) return; // a new file reports 0 until it has jumped
        // Just after a skip the player can still report the old place; the bar would jump back.
        if (Date.now() < jump.current.until && Math.abs(ev.currentTime - jump.current.to) > 4) return;
        head.set({ ...head.get(), time: ev.currentTime, buffered: ev.bufferedPosition });
      }),
      player.addListener('playToEnd', () => {
        setShowHud(true);
        if (autoNext) onEnded?.();
      }),
    ];
    return () => subs.forEach((x) => x.remove());
  }, [player, onEnded, autoNext, head]);

  /* ───────────── Controls: shown, hidden, locked ───────────── */

  const [hudTick, setHudTick] = useState(0);
  const [scrubbing, setScrubbing] = useState(false);
  const [swiping, setSwiping] = useState(false);
  const [showUnlock, setShowUnlock] = useState(false);
  const [menu, setMenu] = useState<MenuPage | null>(null);
  const [menuOpen, setMenuOpen] = useState(false); // false while the panel slides out
  const closeMenu = () => setMenuOpen(false);
  const [toast, setToast] = useState({ text: '', on: false });
  const say = (text: string) => setToast({ text, on: true });
  const [holding, setHolding] = useState(false);
  const hudOn = showHud && !locked && !menu && !failed && !swiping;

  const [hud] = useState(() => new Animated.Value(1));
  useEffect(() => {
    Animated.timing(hud, { toValue: hudOn ? 1 : 0, duration: hudOn ? 180 : 240, easing: Easing.out(Easing.quad), useNativeDriver: NATIVE }).start();
  }, [hudOn, hud]);

  const [slow, setSlow] = useState(true);
  const waiting = buffering && slow;
  useEffect(() => {
    if (!buffering) return;
    const t = setTimeout(() => setSlow(true), SPINNER_MS);
    return () => {
      clearTimeout(t);
      setSlow(false);
    };
  }, [buffering]);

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
    if (!toast.on || holding) return;
    const t = setTimeout(() => setToast((x) => ({ ...x, on: false })), 2600);
    return () => clearTimeout(t);
  }, [toast, holding]);

  // Android back: close the panel first; do nothing while locked.
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (locked) setShowUnlock(true);
      else if (menu) setMenuOpen(false);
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
      setToast({ text: `Slow network. Switched to ${qualities[idx + 1]}`, on: true });
    }, 8000);
    return () => clearTimeout(t);
  }, [buffering, playing, failed, qualities, activeSource.quality]);

  /* ───────────── Seeking and touch ───────────── */

  const seekTo = (t: number) => {
    const next = Math.max(0, duration > 0 ? Math.min(duration - 0.5, t) : t);
    playerRef.current.currentTime = next;
    jump.current = { to: next, until: Date.now() + 1000 };
    head.set({ ...head.get(), time: next });
  };

  const [skip, setSkip] = useState<{ dir: 1 | -1; total: number; on: boolean }>({ dir: 1, total: 10, on: false });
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
    seekTo(head.get().time + dir * 10);
    setSkip((prev) => ({ dir, total: prev.on && prev.dir === dir ? prev.total + 10 : 10, on: true }));
    lastSkip.current = { time: Date.now(), dir };
    if (skipTimer.current) clearTimeout(skipTimer.current);
    skipTimer.current = setTimeout(() => setSkip((prev) => ({ ...prev, on: false })), 700);
  };

  const onTap = (x: number) => {
    if (locked) return setShowUnlock((on) => !on);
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
    touch.current = { x: pageX, y: pageY, startX: locationX, from: head.get().time, target: head.get().time, spread: 0, mode: 'tap' };
    if (locked || !playing) return;
    holdTimer.current = setTimeout(() => {
      if (touch.current?.mode !== 'tap') return;
      touch.current.mode = 'hold';
      playerRef.current.playbackRate = 2;
      setHolding(true);
      say('2x speed');
    }, 450);
  };

  const onMove = (e: GestureResponderEvent) => {
    const g = touch.current;
    if (!g || locked) return;
    const spread = spreadOf(e);
    if (spread && g.mode !== 'hold') {
      if (holdTimer.current) clearTimeout(holdTimer.current);
      if (g.mode === 'seek') setSwiping(false);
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
      if (g.mode === 'seek') setSwiping(true);
    }
    if (g.mode === 'seek') {
      g.target = Math.min(duration, Math.max(0, g.from + (dx / Math.max(1, size.w)) * SWIPE_SECONDS));
      head.set({ ...head.get(), swipe: g.target });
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
      setToast({ text: '2x speed', on: false });
    } else if (g.mode === 'seek') {
      if (!cancelled) seekTo(g.target);
      setSwiping(false);
    } else if (g.mode === 'tap' && !cancelled) onTap(g.startX);
  };

  /* ───────────── Actions ───────────── */

  const togglePlay = () => {
    const p = playerRef.current;
    if (playing) p.pause();
    else if (duration > 0 && head.get().time >= duration - 1) p.replay();
    else p.play();
    poke();
  };

  const setFill = (fill: boolean) => {
    setPlayerPrefs({ fill });
    say(fill ? 'Fill screen' : 'Full picture');
  };

  const pickQuality = (q: string) => {
    setPlayerPrefs({ dataSaver: false, quality: q });
    setSelectedQuality(q);
    closeMenu();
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
    p?.catch(() => say('Picture in picture isn’t available here'));
  };

  const download = (st: DirectStreamSource) => {
    closeMenu();
    if (onDownload && st.type === 'mp4') say(onDownload(st));
    else Linking.openURL(st.downloadUrl || st.url).catch(() => say('Couldn’t open the download'));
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

  const cues = subUrl && loadedCues?.url === subUrl ? loadedCues.cues : NO_CUES;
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
  const openMenu = (page: MenuPage) => () => {
    setMenu(page);
    setMenuOpen(true);
  };
  const barTop = insets.top + (narrow ? 4 : 10);
  /** The bars slide a little while they fade. */
  const slide = (from: number) => ({ transform: [{ translateY: hud.interpolate({ inputRange: [0, 1], outputRange: [from, 0] }) }] });
  const subLow = narrow ? 12 : 24;

  return (
    <View style={s.root} onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      <VideoView ref={videoRef} player={player} style={s.video} nativeControls={false} allowsPictureInPicture contentFit={prefs.fill ? 'cover' : 'contain'} />

      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: hud }]}>
        <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.3)' }]} />
        <LinearGradient colors={['rgba(0,0,0,0.7)', 'transparent']} style={s.topShade} />
        <LinearGradient colors={['transparent', 'rgba(0,0,0,0.8)']} style={s.bottomShade} />
      </Animated.View>

      {cues.length > 0 && !failed && !scrubbing && !(hudOn && size.h < 300) && (
        <Animated.View
          pointerEvents="none"
          style={[s.subWrap, { bottom: insets.bottom + subLow, left: insets.left + 24, right: insets.right + 24, transform: [{ translateY: hud.interpolate({ inputRange: [0, 1], outputRange: [0, subLow - 92] }) }] }]}>
          <SubtitleLine head={head} cues={cues} style={subStyle} />
        </Animated.View>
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

      {waiting && !hudOn && !failed && !swiping && (
        <View pointerEvents="none" style={s.center}>
          <ActivityIndicator size="large" color="#fff" />
        </View>
      )}

      <Fade show={skip.on} style={[s.skip, skip.dir < 0 ? s.skipLeft : s.skipRight]}>
        <Icon ios={skip.dir < 0 ? 'backward.fill' : 'forward.fill'} md={skip.dir < 0 ? 'fast_rewind' : 'fast_forward'} size={26} color="#fff" />
        <Text style={s.skipText}>{skip.total} seconds</Text>
      </Fade>

      <Fade show={swiping} style={s.center}>
        <SwipeTime head={head} on={swiping} />
      </Fade>

      <Animated.View pointerEvents={hit} style={[StyleSheet.absoluteFill, { opacity: hud }]} aria-hidden={!hudOn}>
        {/* Upright, the "10 seconds" note would sit on top of these buttons. */}
        <View pointerEvents={hit} style={[s.center, { paddingBottom: narrow ? 0 : 32, opacity: scrubbing || (skip.on && narrow) ? 0 : 1 }]}>
          <View pointerEvents={hit} style={[s.middle, { gap: narrow ? 28 : 56 }]}>
            <IconButton icon={['gobackward.10', 'replay_10']} size={32} box={56} label="Back 10 seconds" onPress={() => (skipBy(-1), poke())} />
            <Pressable onPress={togglePlay} style={({ pressed }) => [s.play, pressed && s.pressed]} hitSlop={8} accessibilityRole="button" accessibilityLabel={playing ? 'Pause' : 'Play'}>
              {waiting ? <ActivityIndicator color="#fff" /> : <Icon ios={playing ? 'pause.fill' : 'play.fill'} md={playing ? 'pause' : 'play_arrow'} size={40} color="#fff" />}
            </Pressable>
            <IconButton icon={['goforward.10', 'forward_10']} size={32} box={56} label="Forward 10 seconds" onPress={() => (skipBy(1), poke())} />
          </View>
        </View>

        <Animated.View pointerEvents={hit} style={[s.top, pad, { paddingTop: barTop, paddingRight: insets.right + 12 + 48 }, slide(-10)]}>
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
          <IconButton icon={['gearshape.fill', 'settings']} label="Settings" onPress={openMenu('main')} />
        </Animated.View>

        <Animated.View pointerEvents={hit} style={[s.bottom, pad, { paddingBottom: insets.bottom + (narrow ? 0 : 6) }, slide(10)]}>
          <Timeline
            head={head}
            duration={duration}
            active={hudOn}
            onSeek={(t) => {
              seekTo(t);
              poke();
            }}
            onScrubbing={setScrubbing}
          />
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
        </Animated.View>
      </Animated.View>

      {/* Lock and unlock are the same button in the same corner. Locked, a tap on the picture shows it. */}
      <Fade show={hudOn || (locked && showUnlock)} touch style={[s.lock, { top: barTop, right: insets.right + 12 }]}>
        <Pressable
          onPress={() => {
            setLocked(!locked);
            if (locked) poke();
            else setShowUnlock(true);
          }}
          style={({ pressed }) => [s.iconBtn, s.lockBtn, locked && s.lockOn, pressed && s.pressed]}
          accessibilityRole="button"
          accessibilityLabel={locked ? 'Unlock controls' : 'Lock controls'}>
          <Icon ios={locked ? 'lock.fill' : 'lock.open.fill'} md={locked ? 'lock' : 'lock_open'} size={22} color="#fff" />
        </Pressable>
      </Fade>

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

      <Fade show={toast.on} style={[s.toastWrap, { top: insets.top + (narrow ? 12 : 20) }]}>
        <View style={s.toast}>
          <Text style={s.toastText}>{toast.text}</Text>
        </View>
      </Fade>

      {!!menu && !locked && (
        <PlayerPanel title={TITLES[menu]} open={menuOpen} onBack={menu === 'main' || menu === 'episodes' ? undefined : openMenu('main')} onClose={() => setMenu(null)} scroll={menu !== 'episodes'}>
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
                    closeMenu();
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
                      closeMenu();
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
                    closeMenu();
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
                closeMenu();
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

/** What is being said now. Draws again only when the line changes. */
function SubtitleLine({ head, cues, style }: { head: Signal<Playhead>; cues: VttCue[]; style: TextStyle }) {
  const line = useSignal(head, ({ time }) => cues.find((c) => time >= c.start && time <= c.end)?.text ?? '');
  return line ? <Text style={[s.subText, style]}>{line}</Text> : null;
}

/** Where a swipe over the picture would land. */
function SwipeTime({ head, on }: { head: Signal<Playhead>; on: boolean }) {
  const to = useSignal(head, (h) => Math.floor(h.swipe), on);
  const by = useSignal(head, (h) => Math.round(h.swipe - h.time), on);
  return (
    <View style={s.swipe}>
      <Text style={s.swipeTime}>{clock(to)}</Text>
      <Text style={s.swipeDelta}>{`${by >= 0 ? '+' : '−'}${clock(Math.abs(by))}`}</Text>
    </View>
  );
}

const fill = { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 } as const;
const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000', overflow: 'hidden' },
  video: { ...fill, width: '100%', height: '100%' }, // without a size, a browser shows the file's own size, cut off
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
  title: { fontSize: 15.5, fontWeight: '500', letterSpacing: -0.2, color: '#fff' },
  subtitle: { marginTop: 1, fontSize: 12, fontWeight: '500', color: colors.textDim },
  bottom: { position: 'absolute', bottom: 0, left: 0, right: 0 },
  actions: { flexDirection: 'row', justifyContent: 'space-between' },
  side: { flexDirection: 'row', alignItems: 'center' },
  subWrap: { position: 'absolute', alignItems: 'center' },
  subText: { textAlign: 'center', paddingHorizontal: 10, paddingVertical: 3, borderRadius: 6, overflow: 'hidden' },
  skip: { position: 'absolute', top: 0, bottom: 0, width: '30%', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: 'rgba(255,255,255,0.12)' },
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
  lock: { position: 'absolute' },
  lockBtn: { width: 44, height: 44, borderRadius: 22 },
  lockOn: { backgroundColor: 'rgba(0,0,0,0.5)' },
  note: { fontSize: 12.5, lineHeight: 18, color: colors.muted, paddingHorizontal: 4 },
  preview: { height: 84, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', backgroundColor: '#52525b' },
  colorRow: { flexDirection: 'row', alignItems: 'center', minHeight: 48, paddingLeft: 14, paddingRight: 8, gap: 2, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'rgba(255,255,255,0.06)' },
  colorLabel: { flex: 1, fontSize: 14, fontWeight: '600', color: colors.text },
  ring: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'transparent' },
  ringOn: { borderColor: '#fff' },
  dot: { width: 22, height: 22, borderRadius: 11 },
});
