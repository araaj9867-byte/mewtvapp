import { LinearGradient } from 'expo-linear-gradient';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Icon } from '@/components/icon';
import type { EpisodeItem, SeasonItem } from '@/lib/types';
import { formatClock, parseVtt, type VttCue } from '@/lib/vtt';

export interface DirectStreamSource {
  url: string;
  type: 'mp4' | 'hls';
  quality: string;
  language: string;
  headers?: Record<string, string>;
}

export interface DirectCaptionTrack {
  label: string;
  lang: string;
  url: string;
}

type MenuPage = 'main' | 'quality' | 'audio' | 'subtitles' | 'speed' | 'download' | 'episodes';

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];

/**
 * Custom Embed-style Player wrapping expo-video (ExoPlayer / AVPlayer).
 * Streams directly from MovieBox CDN (0% VPS proxy) with the same controls,
 * 10s skip, seek bar, Quality/Audio/Subtitles/Speed/Download menus, and VTT overlay.
 */
export function NativePlayer({
  title,
  streams,
  captions,
  seasons = [],
  seasonNum = 1,
  episodeNum = 1,
  episodes = [],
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
  episodeNum?: number;
  episodes?: EpisodeItem[];
  onSelectSeason?: (season: number) => void;
  onSelectEpisode?: (season: number, episode: number) => void;
  onBack?: () => void;
  onEnded?: () => void;
}) {
  const videoRef = useRef<VideoView>(null);

  const langs = useMemo(() => Array.from(new Set(streams.map((s) => s.language))), [streams]);
  const [selectedLang, setSelectedLang] = useState<string>(() => (langs.includes('English') ? 'English' : langs[0] || 'English'));
  const langStreams = useMemo(() => streams.filter((s) => s.language === selectedLang), [streams, selectedLang]);
  const qualities = useMemo(() => Array.from(new Set(langStreams.map((s) => s.quality))), [langStreams]);
  const [selectedQuality, setSelectedQuality] = useState<string>(() => qualities[0] || '');
  const [dataSaver, setDataSaver] = useState(false);

  const activeSource = useMemo(() => {
    const pool = langStreams.length ? langStreams : streams;
    if (dataSaver) {
      return [...pool].reverse()[0] || pool[0];
    }
    return pool.find((s) => s.quality === selectedQuality) || pool[0];
  }, [langStreams, streams, selectedQuality, dataSaver]);

  const prevUrl = useRef(activeSource.url);
  const player = useVideoPlayer({ uri: activeSource.url, headers: activeSource.headers }, (p) => {
    p.timeUpdateEventInterval = 0.25;
    p.play();
  });
  const playerRef = useRef(player);
  useEffect(() => {
    playerRef.current = player;
  }, [player]);

  const [playing, setPlaying] = useState(true);
  const [muted, setMuted] = useState(false);
  const [buffering, setBuffering] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [rate, setRate] = useState(1);
  const [showHud, setShowHud] = useState(true);
  const [menu, setMenu] = useState<MenuPage | null>(null);
  const [activeSubLabel, setActiveSubLabel] = useState<string | null>(null);
  const [cues, setCues] = useState<VttCue[]>([]);
  const [barWidth, setBarWidth] = useState(1);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Switch stream seamlessly when language / quality / dataSaver changes
  useEffect(() => {
    if (prevUrl.current === activeSource.url) return;
    const p = playerRef.current;
    const at = p.currentTime;
    prevUrl.current = activeSource.url;
    p.replaceAsync({ uri: activeSource.url, headers: activeSource.headers })
      .then(() => {
        if (at > 1) p.currentTime = at;
        p.playbackRate = rate;
        p.play();
      })
      .catch(() => {});
  }, [activeSource.url, activeSource.headers, rate]);

  // Player event listeners
  useEffect(() => {
    const s1 = player.addListener('playingChange', (ev) => setPlaying(ev.isPlaying));
    const s2 = player.addListener('statusChange', (ev) => {
      setBuffering(ev.status === 'loading');
      if (ev.status === 'readyToPlay' && player.duration > 0) {
        setDuration(player.duration);
      }
    });
    const s3 = player.addListener('timeUpdate', (ev) => {
      setCurrentTime(ev.currentTime);
      if (player.duration > 0) setDuration(player.duration);
    });
    const s4 = player.addListener('playToEnd', () => onEnded?.());
    return () => {
      s1.remove();
      s2.remove();
      s3.remove();
      s4.remove();
    };
  }, [player, onEnded]);

  // Fetch & parse selected VTT subtitle track
  useEffect(() => {
    if (!activeSubLabel) return;
    const track = captions.find((c) => c.label === activeSubLabel);
    if (!track) return;
    let cancelled = false;
    fetch(track.url, { headers: { Referer: 'https://goembed.site/', Origin: 'https://goembed.site' } })
      .then((r) => (r.ok ? r.text() : ''))
      .then((txt) => {
        if (!cancelled && txt) setCues(parseVtt(txt));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [activeSubLabel, captions]);

  // Auto-hide HUD after 3.5s while playing
  useEffect(() => {
    if (hideTimer.current) clearTimeout(hideTimer.current);
    if (showHud && playing && !menu) {
      hideTimer.current = setTimeout(() => setShowHud(false), 3500);
    }
    return () => {
      if (hideTimer.current) clearTimeout(hideTimer.current);
    };
  }, [showHud, playing, menu]);

  const activeCue = useMemo(
    () => (activeSubLabel ? cues.find((c) => currentTime >= c.start && currentTime <= c.end)?.text ?? null : null),
    [activeSubLabel, cues, currentTime],
  );

  const togglePlay = () => {
    const p = playerRef.current;
    if (playing) p.pause();
    else p.play();
    setShowHud(true);
  };

  const toggleMute = () => {
    const next = !muted;
    playerRef.current.muted = next;
    setMuted(next);
    setShowHud(true);
  };

  const seekBy = (delta: number) => {
    const next = Math.max(0, Math.min(duration || 99999, currentTime + delta));
    playerRef.current.currentTime = next;
    setCurrentTime(next);
    setShowHud(true);
  };

  const pct = duration > 0 ? Math.min(1, Math.max(0, currentTime / duration)) : 0;

  return (
    <View style={s.root}>
      <VideoView
        ref={videoRef}
        player={player}
        style={StyleSheet.absoluteFill}
        nativeControls={false}
        allowsPictureInPicture
        contentFit="contain"
      />

      {/* Subtitle overlay */}
      {!!activeCue && (
        <View pointerEvents="none" style={[s.subWrap, showHud && { bottom: 62 }]}>
          <Text style={s.subText}>{activeCue}</Text>
        </View>
      )}

      {/* Tap layer to show/hide HUD */}
      <Pressable
        style={StyleSheet.absoluteFill}
        onPress={() => {
          if (menu) setMenu(null);
          else setShowHud((v) => !v);
        }}
      />

      {buffering && (
        <View pointerEvents="none" style={s.centerSpin}>
          <ActivityIndicator size="large" color="#fff" />
        </View>
      )}

      {/* HUD Overlay (1:1 match to GoEmbed / Vid4K Player) */}
      {showHud && (
        <View pointerEvents="box-none" style={s.hud}>
          <LinearGradient
            pointerEvents="none"
            colors={['rgba(0,0,0,0.68)', 'transparent']}
            style={s.topGrad}
          />
          <LinearGradient
            pointerEvents="none"
            colors={['transparent', 'rgba(0,0,0,0.82)']}
            style={s.botGrad}
          />

          {/* Top Bar: Back + Title on left, Episodes button (TV only) on right */}
          <View style={s.topBar}>
            {onBack && (
              <Pressable onPress={onBack} style={s.iconBtn} hitSlop={10} accessibilityLabel="Go back">
                <Icon ios="chevron.left" md="arrow_back" size={21} color="#fff" />
              </Pressable>
            )}
            <Text style={s.topTitle} numberOfLines={1}>
              {title || ''}
            </Text>
            {(episodes.length > 0 || seasons.length > 0) && (
              <Pressable
                onPress={() => setMenu(menu === 'episodes' ? null : 'episodes')}
                style={s.epPillBtn}
                hitSlop={8}>
                <Icon ios="list.bullet" md="playlist_play" size={16} color="#fff" />
                <Text style={s.epPillTxt}>{`S${seasonNum} · E${episodeNum}`}</Text>
              </Pressable>
            )}
          </View>

          {/* Bottom Bar + SeekBar (matches Screenshot 2) */}
          <View style={s.bottomWrap}>
            <Pressable
              style={s.seekTouch}
              onLayout={(e) => setBarWidth(Math.max(1, e.nativeEvent.layout.width))}
              onPress={(e) => {
                if (duration <= 0) return;
                const ratio = Math.min(1, Math.max(0, e.nativeEvent.locationX / barWidth));
                const t = ratio * duration;
                playerRef.current.currentTime = t;
                setCurrentTime(t);
                setShowHud(true);
              }}>
              <View style={s.seekTrack}>
                <View style={[s.seekFill, { width: `${pct * 100}%` }]} />
              </View>
              <View style={[s.seekKnob, { left: `${pct * 100}%` }]} />
            </Pressable>

            <View style={s.bottomRow}>
              <View style={s.leftBtns}>
                <Pressable onPress={togglePlay} style={s.iconBtn} hitSlop={8}>
                  <Icon ios={playing ? 'pause.fill' : 'play.fill'} md={playing ? 'pause' : 'play_arrow'} size={22} color="#fff" />
                </Pressable>
                <Pressable onPress={() => seekBy(-10)} style={s.iconBtn} hitSlop={8}>
                  <Icon ios="gobackward.10" md="replay_10" size={20} color="#fff" />
                </Pressable>
                <Pressable onPress={() => seekBy(10)} style={s.iconBtn} hitSlop={8}>
                  <Icon ios="goforward.10" md="forward_10" size={20} color="#fff" />
                </Pressable>
                <Pressable onPress={toggleMute} style={s.iconBtn} hitSlop={8}>
                  <Icon ios={muted ? 'speaker.slash.fill' : 'speaker.wave.2.fill'} md={muted ? 'volume_off' : 'volume_up'} size={20} color="#fff" />
                </Pressable>
                <Text style={s.clock}>
                  {formatClock(currentTime)} / {formatClock(duration)}
                </Text>
              </View>

              <View style={s.bottomBtns}>
                {captions.length > 0 && (
                  <Pressable onPress={() => setMenu(menu === 'subtitles' ? null : 'subtitles')} style={s.iconBtn} hitSlop={8}>
                    <Icon ios="captions.bubble" md="closed_caption" size={20} color={activeSubLabel ? '#fff' : 'rgba(255,255,255,0.85)'} />
                  </Pressable>
                )}
                <Pressable onPress={() => setMenu(menu === 'download' ? null : 'download')} style={s.iconBtn} hitSlop={8}>
                  <Icon ios="arrow.down.circle" md="download" size={20} color="#fff" />
                </Pressable>
                <Pressable onPress={() => setMenu(menu ? null : 'main')} style={s.iconBtn} hitSlop={8}>
                  <Icon ios="slider.horizontal.3" md="tune" size={20} color="#fff" />
                </Pressable>
                <Pressable onPress={() => videoRef.current?.startPictureInPicture().catch(() => {})} style={s.iconBtn} hitSlop={8}>
                  <Icon ios="pip.enter" md="picture_in_picture_alt" size={19} color="#fff" />
                </Pressable>
                <Pressable onPress={() => videoRef.current?.enterFullscreen()} style={s.iconBtn} hitSlop={8}>
                  <Icon ios="arrow.up.left.and.arrow.down.right" md="fullscreen" size={21} color="#fff" />
                </Pressable>
              </View>
            </View>
          </View>
        </View>
      )}

      {/* Settings / Subtitles / Download Popup Panel */}
      {menu && (
        <View style={s.panel}>
          <View style={s.panelHeader}>
            {menu !== 'main' ? (
              <Pressable onPress={() => setMenu('main')} hitSlop={8}>
                <Text style={s.panelAction}>‹ Back</Text>
              </Pressable>
            ) : (
              <View style={{ width: 44 }} />
            )}
            <Text style={s.panelTitle}>
              {menu === 'main'
                ? 'Settings'
                : menu === 'quality'
                  ? 'Quality'
                  : menu === 'audio'
                    ? 'Audio'
                    : menu === 'subtitles'
                      ? 'Subtitles'
                      : menu === 'speed'
                        ? 'Speed'
                        : menu === 'episodes'
                          ? 'Seasons & Episodes'
                          : 'Download'}
            </Text>
            <Pressable onPress={() => setMenu(null)} hitSlop={8}>
              <Text style={s.panelAction}>Done</Text>
            </Pressable>
          </View>

          <ScrollView style={{ maxHeight: 190 }} showsVerticalScrollIndicator={false}>
            {menu === 'main' && (
              <>
                <MenuRow label="Quality" value={activeSource.quality} onPress={() => setMenu('quality')} />
                <MenuRow label="Audio" value={activeSource.language} onPress={() => setMenu('audio')} />
                {captions.length > 0 && (
                  <MenuRow label="Subtitles" value={activeSubLabel || 'Off'} onPress={() => setMenu('subtitles')} />
                )}
                <MenuRow label="Speed" value={`${rate}x`} onPress={() => setMenu('speed')} />
                <MenuRow label="Data saver" value={dataSaver ? 'On' : 'Off'} onPress={() => setDataSaver(!dataSaver)} />
                <MenuRow label="Download" value="MP4" onPress={() => setMenu('download')} />
              </>
            )}

            {menu === 'quality' &&
              qualities.map((q) => (
                <MenuRow
                  key={q}
                  label={q}
                  active={q === activeSource.quality}
                  onPress={() => {
                    setDataSaver(false);
                    setSelectedQuality(q);
                    setMenu(null);
                  }}
                />
              ))}

            {menu === 'audio' &&
              langs.map((l) => (
                <MenuRow
                  key={l}
                  label={l}
                  active={l === activeSource.language}
                  onPress={() => {
                    setSelectedLang(l);
                    setMenu(null);
                  }}
                />
              ))}

            {menu === 'subtitles' && (
              <>
                <MenuRow
                  label="Off"
                  active={!activeSubLabel}
                  onPress={() => {
                    setActiveSubLabel(null);
                    setCues([]);
                    setMenu(null);
                  }}
                />
                {captions.map((c) => (
                  <MenuRow
                    key={c.label}
                    label={c.label}
                    active={c.label === activeSubLabel}
                    onPress={() => {
                      setActiveSubLabel(c.label);
                      setMenu(null);
                    }}
                  />
                ))}
              </>
            )}

            {menu === 'speed' &&
              SPEEDS.map((sp) => (
                <MenuRow
                  key={sp}
                  label={`${sp}x`}
                  active={sp === rate}
                  onPress={() => {
                    setRate(sp);
                    playerRef.current.playbackRate = sp;
                    setMenu(null);
                  }}
                />
              ))}

            {menu === 'download' &&
              streams.map((st, idx) => (
                <MenuRow
                  key={`${st.language}-${st.quality}-${idx}`}
                  label={`MovieBox · ${st.language}`}
                  value={`MP4 · ${st.quality}`}
                  onPress={() => {
                    Linking.openURL(st.url).catch(() => {});
                    setMenu(null);
                  }}
                />
              ))}

            {menu === 'episodes' && (
              <View style={{ paddingBottom: 6 }}>
                {seasons.length > 0 && (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={{ gap: 6, paddingHorizontal: 10, paddingVertical: 8 }}>
                    {seasons.map((se) => {
                      const active = se.seasonNumber === seasonNum;
                      return (
                        <Pressable
                          key={se.seasonNumber}
                          onPress={() => onSelectSeason?.(se.seasonNumber)}
                          style={[s.seChip, active && s.seChipOn]}>
                          <Text style={[s.seChipTxt, active && { color: '#000' }]}>
                            {se.name || `S${se.seasonNumber}`}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                )}
                {episodes.map((ep) => {
                  const active = ep.episodeNumber === episodeNum;
                  return (
                    <MenuRow
                      key={ep.id || ep.episodeNumber}
                      label={`${ep.episodeNumber}. ${ep.name || `Episode ${ep.episodeNumber}`}`}
                      active={active}
                      onPress={() => {
                        onSelectEpisode?.(seasonNum, ep.episodeNumber);
                        setMenu(null);
                      }}
                    />
                  );
                })}
              </View>
            )}
          </ScrollView>
        </View>
      )}
    </View>
  );
}

function MenuRow({
  label,
  value,
  active,
  onPress,
}: {
  label: string;
  value?: string;
  active?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [s.row, pressed && { backgroundColor: 'rgba(255,255,255,0.08)' }]}>
      <Text style={[s.rowLabel, active && { fontWeight: '800', color: '#fff' }]}>{label}</Text>
      <Text style={s.rowVal}>{active ? '✓' : value || '›'}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000' },
  centerSpin: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  hud: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  topGrad: { position: 'absolute', top: 0, left: 0, right: 0, height: 84 },
  botGrad: { position: 'absolute', bottom: 0, left: 0, right: 0, height: 110 },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  epPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: 'rgba(0,0,0,0.65)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  epPillTxt: { fontSize: 11, fontWeight: '700', color: '#fff' },
  topTitle: { flex: 1, fontSize: 14, fontWeight: '700', color: '#fff' },
  bottomWrap: { gap: 6 },
  seekTouch: { height: 20, justifyContent: 'center', position: 'relative' },
  seekTrack: { height: 3, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.28)', overflow: 'hidden' },
  seekFill: { height: '100%', backgroundColor: '#fff' },
  seekKnob: {
    position: 'absolute',
    width: 11,
    height: 11,
    borderRadius: 6,
    backgroundColor: '#fff',
    marginLeft: -5.5,
  },
  bottomRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  leftBtns: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  clock: { fontSize: 12.5, fontWeight: '600', color: 'rgba(255,255,255,0.9)', marginLeft: 2 },
  bottomBtns: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  iconBtn: { padding: 2 },
  subWrap: {
    position: 'absolute',
    bottom: 24,
    left: 16,
    right: 16,
    alignItems: 'center',
  },
  subText: {
    backgroundColor: 'rgba(0,0,0,0.75)',
    color: '#fff',
    fontSize: 13.5,
    fontWeight: '700',
    textAlign: 'center',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
  },
  panel: {
    position: 'absolute',
    right: 10,
    bottom: 48,
    width: 250,
    borderRadius: 14,
    backgroundColor: '#141416',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    overflow: 'hidden',
  },
  panelHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255,255,255,0.12)',
  },
  panelTitle: { fontSize: 13.5, fontWeight: '800', color: '#fff' },
  panelAction: { fontSize: 12.5, fontWeight: '700', color: '#60a5fa' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255,255,255,0.06)',
  },
  rowLabel: { flex: 1, fontSize: 13, color: 'rgba(255,255,255,0.88)', paddingRight: 8 },
  rowVal: { fontSize: 12, fontWeight: '700', color: 'rgba(255,255,255,0.55)' },
  seChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
  },
  seChipOn: {
    backgroundColor: '#fff',
    borderColor: '#fff',
  },
  seChipTxt: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#fff',
  },
});
