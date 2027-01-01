import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';

export interface DirectStreamSource {
  url: string;
  type: 'mp4' | 'hls';
  quality: string;
  language: string;
  headers?: Record<string, string>;
}

/**
 * Native hardware-accelerated player (ExoPlayer on Android / AVPlayer on iOS)
 * that streams directly from MovieBox CDN using custom Referer/Origin headers,
 * bypassing the VPS proxy (0% server video bandwidth).
 */
export function NativePlayer({
  source,
  onEnded,
}: {
  source: DirectStreamSource;
  onEnded?: () => void;
}) {
  const prevUrl = useRef(source.url);
  const player = useVideoPlayer(
    {
      uri: source.url,
      headers: source.headers,
    },
    (p) => {
      p.play();
    },
  );

  useEffect(() => {
    if (prevUrl.current === source.url) return;
    const at = player.currentTime;
    prevUrl.current = source.url;
    player.replaceAsync({ uri: source.url, headers: source.headers }).then(() => {
      if (at > 1) player.currentTime = at;
      player.play();
    }).catch(() => {});
  }, [source.url, source.headers, player]);

  useEffect(() => {
    if (!onEnded) return;
    const sub = player.addListener('playToEnd', onEnded);
    return () => sub.remove();
  }, [player, onEnded]);

  return (
    <View style={StyleSheet.absoluteFill}>
      <VideoView
        player={player}
        style={StyleSheet.absoluteFill}
        nativeControls
        allowsPictureInPicture
        contentFit="contain"
      />
    </View>
  );
}
