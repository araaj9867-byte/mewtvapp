import type { ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, radius } from '@/theme';
import { Icon } from './icon';

const hair = StyleSheet.hairlineWidth;

export const STATUS_LABEL: Record<string, string> = {
  all: 'All',
  watching: 'Watching',
  reading: 'Reading',
  planning: 'Planning',
  completed: 'Completed',
  paused: 'Paused',
  dropped: 'Dropped',
};

/** Anime | Manga switch with an underline under the active tab. */
export function UnderlineTabs<T extends string>({ tabs, value, onChange }: { tabs: { key: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <View style={s.tabs} accessibilityRole="tablist">
      {tabs.map((t) => {
        const on = t.key === value;
        return (
          <Pressable key={t.key} onPress={() => onChange(t.key)} style={s.tab} accessibilityRole="tab" accessibilityState={{ selected: on }}>
            <Text style={[s.tabText, on && s.tabOn]}>{t.label}</Text>
            <View style={[s.underline, on && s.underlineOn]} />
          </Pressable>
        );
      })}
    </View>
  );
}

/** Half-width shortcut: icon, name, one line of status. Two of them share a row. */
export function ShortcutTile({ icon, title, subtitle, onPress }: { icon: ReactNode; title: string; subtitle: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [s.tile, pressed && { opacity: 0.8 }]} accessibilityRole="button" accessibilityLabel={`${title}. ${subtitle}`}>
      {icon}
      <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
        <Text style={s.tileTitle} numberOfLines={1}>
          {title}
        </Text>
        <Text style={s.tileSub} numberOfLines={1}>
          {subtitle}
        </Text>
      </View>
    </Pressable>
  );
}

/** One quiet line with leading art and a chevron. */
export function LinkRow({ lead, title, onPress }: { lead: ReactNode; title: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [s.link, pressed && { opacity: 0.7 }]} accessibilityRole="button" accessibilityLabel={title}>
      {lead}
      <Text style={s.linkText} numberOfLines={1}>
        {title}
      </Text>
      <Icon ios="chevron.right" md="chevron_right" size={18} color={colors.muted} />
    </Pressable>
  );
}

/** Horizontal "All · 0  Watching · 0 …" filter chips. */
export function StatusChips<T extends string>({ items, value, counts, onChange }: { items: readonly T[]; value: T; counts: Record<string, number>; onChange: (v: T) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips} style={{ marginHorizontal: -16 }}>
      {items.map((k) => {
        const on = k === value;
        return (
          <Pressable key={k} onPress={() => onChange(k)} style={[s.chip, on && s.chipOn]} accessibilityRole="button" accessibilityState={{ selected: on }}>
            <Text style={[s.chipText, on && s.chipTextOn]}>
              {STATUS_LABEL[k]} · {counts[k] ?? 0}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** Bottom sheet to move a title to another list, or remove it. */
export function StatusSheet<T extends string>({
  title,
  statuses,
  current,
  onPick,
  onRemove,
  onClose,
}: {
  title: string | null;
  statuses: readonly T[];
  current?: T;
  onPick: (v: T) => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={!!title} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={s.scrim} onPress={onClose} accessibilityLabel="Close" />
      <View style={[s.sheet, { paddingBottom: insets.bottom + 12 }]}>
        <View style={s.grabber} />
        <Text style={s.sheetTitle} numberOfLines={1}>
          {title}
        </Text>
        {statuses.map((k) => (
          <Pressable key={k} onPress={() => onPick(k)} style={({ pressed }) => [s.option, pressed && { backgroundColor: 'rgba(255,255,255,0.06)' }]} accessibilityRole="button">
            <Text style={s.optionText}>{STATUS_LABEL[k]}</Text>
            {k === current && <Icon ios="checkmark" md="check" size={18} color={colors.text} />}
          </Pressable>
        ))}
        <Pressable onPress={onRemove} style={({ pressed }) => [s.option, pressed && { backgroundColor: 'rgba(255,255,255,0.06)' }]} accessibilityRole="button">
          <Text style={[s.optionText, { color: '#f87171' }]}>Remove from library</Text>
        </Pressable>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  tabs: { flexDirection: 'row', borderBottomWidth: hair, borderBottomColor: colors.border },
  tab: { flex: 1, alignItems: 'center', paddingTop: 10 },
  tabText: { fontSize: 15, fontWeight: '600', color: colors.muted, paddingBottom: 10 },
  tabOn: { color: colors.text, fontWeight: '700' },
  underline: { height: 2.5, width: 48, borderRadius: 2, backgroundColor: 'transparent' },
  underlineOn: { backgroundColor: colors.text },
  tile: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 60,
    paddingHorizontal: 12,
    borderRadius: radius.md,
    backgroundColor: colors.card,
  },
  tileTitle: { fontSize: 14.5, fontWeight: '700', color: colors.text },
  tileSub: { fontSize: 12, color: colors.muted, fontVariant: ['tabular-nums'] },
  link: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  linkText: { flex: 1, fontSize: 14, fontWeight: '600', color: colors.textDim },
  chips: { gap: 8, paddingHorizontal: 16 },
  chip: { height: 32, paddingHorizontal: 13, borderRadius: radius.pill, justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.06)', borderWidth: hair, borderColor: colors.border },
  chipOn: { backgroundColor: colors.text, borderColor: colors.text },
  chipText: { fontSize: 13, fontWeight: '600', color: colors.text },
  chipTextOn: { color: '#000', fontWeight: '700' },
  scrim: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(0,0,0,0.6)' },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingTop: 8,
    paddingHorizontal: 8,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    backgroundColor: colors.card,
    borderTopWidth: hair,
    borderColor: colors.border,
  },
  grabber: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.25)', marginBottom: 12 },
  sheetTitle: { fontSize: 16, fontWeight: '800', color: colors.text, paddingHorizontal: 12, marginBottom: 6 },
  option: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 50, paddingHorizontal: 12, borderRadius: 10 },
  optionText: { fontSize: 15, fontWeight: '600', color: colors.text },
});
