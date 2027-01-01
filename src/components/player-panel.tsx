import { Image } from 'expo-image';
import { useEffect, useEffectEvent, useState, type ComponentProps, type ReactNode } from 'react';
import { ActivityIndicator, Animated, Easing, FlatList, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { isGenericName } from '@/lib/episode-meta';
import type { EpisodeItem, SeasonItem } from '@/lib/types';
import { colors, radius } from '@/theme';
import { NATIVE } from './fade';
import { Icon } from './icon';

export type IconPair = [ComponentProps<typeof Icon>['ios'], ComponentProps<typeof Icon>['md']];

const hair = StyleSheet.hairlineWidth;

/**
 * Everything the player opens on top of the video: a full-height drawer on the
 * right when the phone is sideways, a bottom sheet when it is upright.
 * Tapping the video closes it. It slides out first: `onClose` comes when it is
 * gone. Set `open` to false to close it from outside.
 */
export function PlayerPanel({ title, open = true, onBack, onClose, scroll = true, children }: { title: string; open?: boolean; onBack?: () => void; onClose: () => void; scroll?: boolean; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const win = useWindowDimensions();
  const [box, setBox] = useState({ w: win.width, h: win.height });
  const [anim] = useState(() => new Animated.Value(0));
  const side = box.w > box.h;

  const [leaving, setLeaving] = useState(false);
  const shown = open && !leaving;
  const leave = () => setLeaving(true);
  const gone = useEffectEvent(onClose);

  useEffect(() => {
    const move = Animated.timing(anim, { toValue: shown ? 1 : 0, duration: shown ? 240 : 150, easing: shown ? Easing.out(Easing.cubic) : Easing.in(Easing.quad), useNativeDriver: NATIVE });
    move.start(({ finished }) => {
      if (finished && !shown) gone();
    });
    return () => move.stop();
  }, [anim, shown]);

  const shape = side
    ? { top: 0, bottom: 0, right: 0, width: Math.min(box.w - 56, Math.max(300, Math.min(380, box.w * 0.46)) + insets.right), paddingRight: insets.right, paddingTop: insets.top, borderTopLeftRadius: 18, borderBottomLeftRadius: 18 }
    : { left: 0, right: 0, bottom: 0, maxHeight: box.h * 0.75, borderTopLeftRadius: 18, borderTopRightRadius: 18 };
  const from = anim.interpolate({ inputRange: [0, 1], outputRange: [48, 0] });
  const pad = { paddingBottom: insets.bottom + 16 };

  return (
    <View pointerEvents={shown ? 'auto' : 'none'} style={StyleSheet.absoluteFill} onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: anim }]}>
        <Pressable style={[StyleSheet.absoluteFill, s.scrim]} onPress={leave} accessibilityLabel="Close panel" />
      </Animated.View>
      <Animated.View style={[s.panel, shape, { opacity: anim, transform: side ? [{ translateX: from }] : [{ translateY: from }] }]}>
        <View style={s.head}>
          {!!onBack && (
            <Pressable onPress={onBack} style={s.headBtn} accessibilityRole="button" accessibilityLabel="Back to settings">
              <Icon ios="chevron.left" md="arrow_back" size={20} />
            </Pressable>
          )}
          <Text style={[s.title, !onBack && { marginLeft: 12 }]} numberOfLines={1} accessibilityRole="header">
            {title}
          </Text>
          <Pressable onPress={leave} style={s.headBtn} accessibilityRole="button" accessibilityLabel="Close">
            <Icon ios="xmark" md="close" size={20} />
          </Pressable>
        </View>
        <PanelPage key={title}>
          {scroll ? (
            <ScrollView contentContainerStyle={[s.content, pad]} showsVerticalScrollIndicator={false}>
              {children}
            </ScrollView>
          ) : (
            children
          )}
        </PanelPage>
      </Animated.View>
    </View>
  );
}

/** Going from one page to the next, only the content changes; the panel stays where it is. */
function PanelPage({ children }: { children: ReactNode }) {
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: 180, easing: Easing.out(Easing.quad), useNativeDriver: NATIVE }).start();
  }, [v]);
  return <Animated.View style={[s.page, { opacity: v, transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }] }]}>{children}</Animated.View>;
}

export function PanelGroup({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <View style={{ gap: 8 }}>
      {!!title && <Text style={s.groupTitle}>{title}</Text>}
      <View style={s.group}>{children}</View>
    </View>
  );
}

/** With `onPress` it opens or picks something; without, it only shows a value. */
export function PanelRow({ icon, label, value, hint, selected, onPress }: { icon?: IconPair; label: string; value?: string; hint?: string; selected?: boolean; onPress?: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [s.row, pressed && s.rowPressed]}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityState={selected === undefined ? undefined : { selected }}
      accessibilityLabel={[label, value, hint].filter(Boolean).join(', ')}>
      {!!icon && <Icon ios={icon[0]} md={icon[1]} size={19} color={colors.textDim} />}
      <Text style={[s.rowLabel, selected && { fontWeight: '800' }]} numberOfLines={1}>
        {label}
      </Text>
      {!!(hint || value) && (
        <Text style={s.rowValue} numberOfLines={1}>
          {hint || value}
        </Text>
      )}
      {selected ? <Icon ios="checkmark" md="check" size={19} /> : selected === undefined && onPress ? <Icon ios="chevron.right" md="chevron_right" size={18} color={colors.muted} /> : null}
    </Pressable>
  );
}

export function PanelSwitch({ icon, label, value, onChange }: { icon?: IconPair; label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <Pressable onPress={() => onChange(!value)} style={({ pressed }) => [s.row, pressed && s.rowPressed]} accessibilityRole="switch" accessibilityState={{ checked: value }} accessibilityLabel={label}>
      {!!icon && <Icon ios={icon[0]} md={icon[1]} size={19} color={colors.textDim} />}
      <Text style={s.rowLabel} numberOfLines={1}>
        {label}
      </Text>
      <View style={[s.switch, value && s.switchOn]}>
        <View style={[s.thumb, value && s.thumbOn]} />
      </View>
    </Pressable>
  );
}

/** Label with a few short choices next to it. */
export function PanelSegment<T extends string | number>({ label, options, value, onChange }: { label?: string; options: { key: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <View style={[s.segRow, !label && { padding: 4 }]}>
      {!!label && <Text style={s.segLabel}>{label}</Text>}
      <View style={[s.seg, !label && { flex: 1 }]}>
        {options.map((o) => {
          const on = o.key === value;
          return (
            <Pressable key={o.key} onPress={() => onChange(o.key)} style={[s.segBtn, !label && { flex: 1 }, on && s.segOn]} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={label ? `${label}: ${o.label}` : o.label}>
              <Text style={[s.segText, on && s.segTextOn]}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const CARD_H = 76;
const CARD_GAP = 8;

/** Seasons and their episodes; opens at the one that is playing. Use inside a `scroll={false}` panel. */
export function PanelEpisodes({
  seasons,
  season,
  playingSeason,
  episodes,
  playingEpisode,
  loading,
  onSeason,
  onPick,
}: {
  seasons: SeasonItem[];
  season: number;
  playingSeason: number;
  episodes: EpisodeItem[];
  playingEpisode: number;
  loading?: boolean;
  onSeason?: (n: number) => void;
  onPick: (season: number, episode: number) => void;
}) {
  const insets = useSafeAreaInsets();
  const at = season === playingSeason ? episodes.findIndex((e) => e.episodeNumber === playingEpisode) : 0;
  const list = loading ? [] : episodes;
  return (
    <>
      {seasons.length > 1 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, flexShrink: 0 }} contentContainerStyle={s.seasons}>
          {seasons.map((se) => {
            const on = se.seasonNumber === season;
            return (
              <Pressable key={se.seasonNumber} onPress={() => onSeason?.(se.seasonNumber)} style={[s.season, on && s.seasonOn]} accessibilityRole="tab" accessibilityState={{ selected: on }}>
                <Text style={[s.seasonText, on && { color: '#000' }]}>{se.name || `Season ${se.seasonNumber}`}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      )}
      <FlatList
        key={`${season}-${loading ? 0 : 1}`}
        data={list}
        keyExtractor={(e) => String(e.episodeNumber)}
        contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: insets.bottom + 16 }}
        showsVerticalScrollIndicator={false}
        initialScrollIndex={at > 0 ? at : undefined}
        getItemLayout={(_, i) => ({ length: CARD_H + CARD_GAP, offset: (CARD_H + CARD_GAP) * i, index: i })}
        ListEmptyComponent={
          loading ? <ActivityIndicator color={colors.text} style={{ marginVertical: 32 }} /> : <Text style={s.empty}>No episodes listed for this season yet.</Text>
        }
        renderItem={({ item }) => <EpisodeCard ep={item} playing={season === playingSeason && item.episodeNumber === playingEpisode} onPress={() => onPick(season, item.episodeNumber)} />}
      />
    </>
  );
}

function EpisodeCard({ ep, playing, onPress }: { ep: EpisodeItem; playing: boolean; onPress: () => void }) {
  const name = isGenericName(ep.name) ? `Episode ${ep.episodeNumber}` : `${ep.episodeNumber}. ${ep.name}`;
  const meta = playing ? 'Now playing' : [ep.duration, ep.airDate?.slice(0, 10)].filter(Boolean).join(' · ');
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [s.card, playing && s.cardOn, pressed && { opacity: 0.75 }]} accessibilityRole="button" accessibilityState={{ selected: playing }} accessibilityLabel={`${playing ? 'Now playing' : 'Play'} ${name}`}>
      {!!ep.stillUrl && (
        <View style={s.thumbBox}>
          <Image source={ep.stillUrl} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} recyclingKey={ep.stillUrl} />
        </View>
      )}
      <View style={{ flex: 1, minWidth: 0, gap: 3, paddingLeft: ep.stillUrl ? 0 : 6 }}>
        <Text style={s.cardTitle} numberOfLines={2}>
          {name}
        </Text>
        {!!meta && (
          <Text style={[s.cardMeta, playing && { color: colors.text }]} numberOfLines={1}>
            {meta}
          </Text>
        )}
      </View>
      {playing && <Icon ios="play.fill" md="play_arrow" size={18} />}
    </Pressable>
  );
}

const s = StyleSheet.create({
  scrim: { backgroundColor: 'rgba(0,0,0,0.35)' },
  panel: { position: 'absolute', overflow: 'hidden', backgroundColor: 'rgba(12,12,14,0.97)' },
  head: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 6, paddingTop: 6, paddingBottom: 4 },
  headBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, fontSize: 17, fontWeight: '500', letterSpacing: -0.3, color: colors.text },
  page: { flexGrow: 1, flexShrink: 1, minHeight: 0 },
  content: { paddingHorizontal: 12, gap: 14 },
  groupTitle: { fontSize: 13, fontWeight: '700', color: colors.muted, paddingLeft: 4 },
  group: { borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.card },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48, paddingHorizontal: 14, borderBottomWidth: hair, borderBottomColor: 'rgba(255,255,255,0.06)' },
  rowPressed: { backgroundColor: 'rgba(255,255,255,0.08)' },
  rowLabel: { flex: 1, fontSize: 14.5, fontWeight: '600', color: colors.text },
  rowValue: { flexShrink: 1, fontSize: 13.5, color: colors.muted, fontVariant: ['tabular-nums'] },
  switch: { width: 44, height: 26, borderRadius: 13, padding: 3, backgroundColor: '#3f3f46' },
  switchOn: { backgroundColor: colors.text },
  thumb: { width: 20, height: 20, borderRadius: 10, backgroundColor: '#d4d4d8' },
  thumbOn: { alignSelf: 'flex-end', backgroundColor: '#000' },
  segRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 48, paddingLeft: 14, paddingRight: 6, gap: 8, borderBottomWidth: hair, borderBottomColor: 'rgba(255,255,255,0.06)' },
  segLabel: { flexShrink: 1, fontSize: 14, fontWeight: '600', color: colors.text },
  seg: { flexDirection: 'row', gap: 2 },
  segBtn: { minWidth: 36, height: 36, paddingHorizontal: 9, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: colors.text },
  segText: { fontSize: 12.5, fontWeight: '600', color: colors.textDim },
  segTextOn: { color: '#000', fontWeight: '800' },
  seasons: { gap: 8, paddingHorizontal: 12, paddingBottom: 10 },
  season: { height: 36, justifyContent: 'center', paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: colors.card },
  seasonOn: { backgroundColor: colors.text },
  seasonText: { fontSize: 13, fontWeight: '700', color: colors.textDim },
  empty: { paddingVertical: 32, fontSize: 13.5, color: colors.muted, textAlign: 'center' },
  card: { height: CARD_H, marginBottom: CARD_GAP, flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 6, paddingRight: 10, borderRadius: radius.md, backgroundColor: colors.card, borderWidth: 1, borderColor: 'transparent' },
  cardOn: { borderColor: 'rgba(255,255,255,0.7)' },
  thumbBox: { width: 112, height: 62, borderRadius: 8, overflow: 'hidden', backgroundColor: '#27272a' },
  cardTitle: { fontSize: 13.5, lineHeight: 17, fontWeight: '700', color: colors.text },
  cardMeta: { fontSize: 12, color: colors.muted, fontVariant: ['tabular-nums'] },
});
