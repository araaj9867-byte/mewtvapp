import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Animated, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '@/lib/api';
import { Icon } from './icon';
import type { DirectStreamSource } from './native-player';

const BLUE = '#0a84ff';

const qNum = (q: string) => Number(q.match(/(\d{3,4})/)?.[1] || 0);

function qualityLabel(q: string): string {
  const n = qNum(q);
  if (n >= 2160) return `${q} · 4K`;
  if (n >= 1080) return `${q} · Full HD`;
  if (n >= 720) return `${q} · HD`;
  return q;
}

export interface DownloadPickerChoice {
  language: string;
  quality: string;
  url?: string;
  headers?: Record<string, string>;
}

export function DownloadPickerSheet({
  visible,
  onClose,
  title,
  contentType,
  mediaId,
  seasonNum = 1,
  episodeNum = 1,
  isBatch = false,
  onPick,
}: {
  visible: boolean;
  onClose: () => void;
  title: string;
  contentType: 'movie' | 'tv';
  mediaId: string;
  seasonNum?: number;
  episodeNum?: number;
  isBatch?: boolean;
  onPick: (choice: DownloadPickerChoice) => void;
}) {
  const insets = useSafeAreaInsets();
  const [anim] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!visible) {
      anim.setValue(0);
      return;
    }
    anim.setValue(0.15);
    Animated.spring(anim, {
      toValue: 1,
      damping: 14,
      stiffness: 185,
      mass: 0.85,
      useNativeDriver: true,
    }).start();
  }, [visible, anim]);

  const q = useQuery({
    queryKey: ['direct-streams', mediaId, contentType === 'movie' ? 0 : seasonNum, contentType === 'movie' ? 1 : episodeNum],
    queryFn: () => api.directStreams(contentType, mediaId, seasonNum, episodeNum),
    enabled: visible && !!mediaId,
    staleTime: 10 * 60_000,
  });

  // Group streams by language, sorted highest quality first, deduplicated by (language, quality)
  const groups = useMemo(() => {
    const raw = q.data?.streams ?? [];
    const map = new Map<string, DirectStreamSource[]>();
    const sorted = [...raw].sort((a, b) => {
      const fastA = a.speedTag === 'Slow' ? 1 : 0;
      const fastB = b.speedTag === 'Slow' ? 1 : 0;
      if (fastA !== fastB) return fastA - fastB;
      return qNum(b.quality) - qNum(a.quality);
    });
    for (const st of sorted) {
      const lang = st.language || 'Default';
      const arr = map.get(lang) ?? [];
      if (!arr.some((x) => x.quality === st.quality)) {
        arr.push(st);
        map.set(lang, arr);
      }
    }
    return Array.from(map.entries());
  }, [q.data?.streams]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={s.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <Animated.View
          style={[
            s.sheet,
            { paddingBottom: Math.max(18, insets.bottom + 12) },
            {
              opacity: anim,
              transform: [
                { translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [36, 0] }) },
                { scale: anim.interpolate({ inputRange: [0, 1], outputRange: [0.95, 1] }) },
              ],
            },
          ]}>
          <View style={s.header}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={s.title}>Choose Language & Quality</Text>
              <Text style={s.sub} numberOfLines={1}>
                {title}
              </Text>
            </View>
            <Pressable onPress={onClose} hitSlop={10} style={s.closeBtn}>
              <Text style={s.closeTxt}>Cancel</Text>
            </Pressable>
          </View>

          {q.isPending ? (
            <View style={s.center}>
              <ActivityIndicator size="small" color={BLUE} />
              <Text style={s.statusTxt}>Loading available languages & qualities…</Text>
            </View>
          ) : q.isError ? (
            <View style={s.center}>
              <Text style={[s.statusTxt, { color: '#fca5a5' }]}>Could not load download options.</Text>
              <Pressable onPress={() => q.refetch()} style={s.retryBtn}>
                <Text style={s.retryTxt}>Retry</Text>
              </Pressable>
            </View>
          ) : groups.length === 0 ? (
            <View style={s.center}>
              <Text style={s.statusTxt}>No downloadable streams available for this title.</Text>
            </View>
          ) : (
            <ScrollView style={{ maxHeight: 380 }} contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
              {groups.map(([lang, items]) => (
                <View key={lang} style={{ gap: 6 }}>
                  <Text style={s.groupHdr}>{`PIKA · ${lang.toUpperCase()}`}</Text>
                  <View style={s.group}>
                    {items.map((st, idx) => {
                      const isSlow = st.speedTag === 'Slow';
                      return (
                        <Pressable
                          key={`${lang}-${st.quality}`}
                          onPress={() => {
                            onPick({
                              language: lang,
                              quality: st.quality,
                              url: isBatch ? undefined : st.url,
                              headers: isBatch ? undefined : st.headers,
                            });
                            onClose();
                          }}
                          style={({ pressed }) => [
                            s.row,
                            idx < items.length - 1 && s.rowBorder,
                            pressed && { backgroundColor: 'rgba(255,255,255,0.08)' },
                          ]}>
                          <View style={s.rowLeft}>
                            <Icon ios="arrow.down.circle" md="download" size={18} color={BLUE} />
                            <Text style={s.rowLabel}>{qualityLabel(st.quality)}</Text>
                          </View>
                          <View style={s.rowRight}>
                            <View style={[s.badge, isSlow && s.badgeSlow]}>
                              <Text style={[s.badgeTxt, isSlow && s.badgeSlowTxt]}>
                                {isSlow ? 'Slow · HLS' : 'Fast · MP4'}
                              </Text>
                            </View>
                            <Icon ios="chevron.right" md="chevron_right" size={16} color="rgba(255,255,255,0.35)" />
                          </View>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              ))}
            </ScrollView>
          )}
        </Animated.View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.62)',
    justifyContent: 'flex-end',
    padding: 12,
  },
  sheet: {
    backgroundColor: '#1c1c1e',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255,255,255,0.1)',
  },
  title: { fontSize: 16, fontWeight: '700', color: '#fff' },
  sub: { fontSize: 12.5, fontWeight: '500', color: 'rgba(255,255,255,0.55)' },
  closeBtn: { paddingHorizontal: 4, paddingVertical: 4 },
  closeTxt: { fontSize: 14.5, fontWeight: '600', color: BLUE },
  center: { paddingVertical: 36, paddingHorizontal: 20, alignItems: 'center', gap: 10 },
  statusTxt: { fontSize: 13, color: 'rgba(255,255,255,0.7)', textAlign: 'center' },
  retryBtn: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  retryTxt: { fontSize: 12.5, fontWeight: '700', color: '#fff' },
  scroll: { padding: 14, gap: 14 },
  groupHdr: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.7,
    color: 'rgba(255,255,255,0.48)',
    paddingHorizontal: 4,
  },
  group: { backgroundColor: '#2c2c2e', borderRadius: 13, overflow: 'hidden' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  rowBorder: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'rgba(255,255,255,0.08)' },
  rowLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  rowLabel: { fontSize: 14, fontWeight: '600', color: '#fff' },
  rowRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    backgroundColor: 'rgba(16,185,129,0.2)',
  },
  badgeTxt: { fontSize: 10.5, fontWeight: '700', color: '#6ee7b7' },
  badgeSlow: { backgroundColor: 'rgba(245,158,11,0.18)' },
  badgeSlowTxt: { color: '#fcd34d' },
});
