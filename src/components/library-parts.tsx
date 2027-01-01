import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useDeviceBottom } from '@/lib/insets';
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
  movies: 'Movies & series',
  anime: 'Anime',
};

/** Text tabs with a line under the open one. They scroll sideways when they don't all fit. `together`: a few tabs side by side instead of spread out. */
export function UnderlineTabs<T extends string>({ tabs, value, onChange, together }: { tabs: { key: T; label: string }[]; value: T; onChange: (v: T) => void; together?: boolean }) {
  const { width } = useWindowDimensions();
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const [places, setPlaces] = useState<Partial<Record<T, number>>>({});
  const x = places[value];
  useEffect(() => {
    if (x !== undefined) scroller.current?.scrollTo({ x: Math.max(0, x - width / 3), animated: true });
  }, [x, width]);
  return (
    <ScrollView ref={scroller} horizontal showsHorizontalScrollIndicator={false} style={s.tabs} contentContainerStyle={[s.tabsIn, together && { justifyContent: 'flex-start', gap: 28 }]} accessibilityRole="tablist">
      {tabs.map((t) => {
        const on = t.key === value;
        return (
          <Pressable
            key={t.key}
            onPress={() => onChange(t.key)}
            onLayout={(e) => {
              const at = e.nativeEvent.layout.x;
              setPlaces((p) => (p[t.key] === at ? p : { ...p, [t.key]: at }));
            }}
            style={s.tab}
            accessibilityRole="tab"
            aria-selected={on}>
            <Text style={[s.tabText, on && s.tabOn]}>{t.label}</Text>
            <View style={[s.underline, on && s.underlineOn]} />
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** How many there are on the left, one action on the right. */
export function ListBar({ count, action, icon, onAction, danger }: { count: string; action?: string; icon?: ReactNode; onAction?: () => void; danger?: boolean }) {
  return (
    <View style={s.bar}>
      <Text style={s.barCount} numberOfLines={1}>
        {count}
      </Text>
      {!!action && (
        <Pressable onPress={onAction} hitSlop={10} style={({ pressed }) => [s.barAction, pressed && { opacity: 0.7 }]} accessibilityRole="button">
          {icon}
          <Text style={[s.barActionText, danger && { color: '#f87171' }]}>{action}</Text>
        </Pressable>
      )}
    </View>
  );
}

/** Horizontal "All 24  Watching 3 …" filter chips; empty lists are left out. */
export function StatusChips<T extends string>({ items, value, counts, onChange }: { items: readonly T[]; value: T; counts: Record<string, number>; onChange: (v: T) => void }) {
  const shown = items.filter((k) => counts[k] || k === value || k === 'all'); // no dead ends like "Dropped 0"
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips} style={{ marginHorizontal: -16 }}>
      {shown.map((k) => {
        const on = k === value;
        return (
          <Pressable key={k} onPress={() => onChange(k)} style={[s.chip, on && s.chipOn]} accessibilityRole="button" accessibilityState={{ selected: on }}>
            <Text style={[s.chipText, on && s.chipTextOn]}>
              {STATUS_LABEL[k]} {counts[k] ?? 0}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

export type Counter = { label: string; value: number; total?: number | null; onChange: (v: number) => void };

/** Bottom sheet to move a title to another list, correct how far you are, or remove it. */
export function StatusSheet<T extends string>({
  title,
  statuses,
  current,
  counter,
  onPick,
  onRemove,
  onClose,
}: {
  title: string | null;
  statuses: readonly T[];
  current?: T;
  counter?: Counter;
  onPick: (v: T) => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  const deviceBottom = useDeviceBottom();
  return (
    <Modal visible={!!title} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={s.scrim} onPress={onClose} accessibilityLabel="Close" />
      <View style={[s.sheet, { paddingBottom: deviceBottom + 12 }]}>
        <View style={s.grabber} />
        <Text style={s.sheetTitle} numberOfLines={1}>
          {title}
        </Text>
        {counter && (
          <View style={s.counter}>
            <Text style={s.optionText}>{counter.label}</Text>
            <View style={s.stepper}>
              <Step label={`One less: ${counter.label}`} disabled={counter.value <= 0} onPress={() => counter.onChange(counter.value - 1)} icon={<Icon ios="minus" md="remove" size={18} />} />
              <Text style={s.stepText}>
                {counter.value}
                {counter.total ? <Text style={{ color: colors.muted }}> / {counter.total}</Text> : null}
              </Text>
              <Step label={`One more: ${counter.label}`} disabled={!!counter.total && counter.value >= counter.total} onPress={() => counter.onChange(counter.value + 1)} icon={<Icon ios="plus" md="add" size={18} />} />
            </View>
          </View>
        )}
        {statuses.map((k) => (
          <Pressable key={k} onPress={() => onPick(k)} style={({ pressed }) => [s.option, pressed && { backgroundColor: 'rgba(255,255,255,0.06)' }]} accessibilityRole="button" accessibilityState={{ selected: k === current }}>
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

function Step({ label, icon, onPress, disabled }: { label: string; icon: ReactNode; onPress: () => void; disabled: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} style={({ pressed }) => [s.step, pressed && { opacity: 0.7 }, disabled && { opacity: 0.35 }]} accessibilityRole="button" accessibilityLabel={label}>
      {icon}
    </Pressable>
  );
}

const s = StyleSheet.create({
  tabs: { flexGrow: 0, borderBottomWidth: hair, borderBottomColor: colors.border },
  tabsIn: { flexGrow: 1, justifyContent: 'space-between', paddingHorizontal: 8 },
  tab: { alignItems: 'center', paddingTop: 12, paddingHorizontal: 8 },
  tabText: { fontSize: 14.5, fontWeight: '600', color: colors.muted, paddingBottom: 11 },
  tabOn: { color: colors.text },
  underline: { height: 2.5, alignSelf: 'stretch', borderRadius: 2, backgroundColor: 'transparent' },
  underlineOn: { backgroundColor: colors.text },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 28 },
  barCount: { flexShrink: 1, fontSize: 13, color: colors.muted, fontVariant: ['tabular-nums'] },
  barAction: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 28 },
  barActionText: { fontSize: 13, fontWeight: '500', color: colors.textDim },
  chips: { gap: 8, paddingHorizontal: 16 },
  chip: { height: 32, paddingHorizontal: 13, borderRadius: radius.pill, justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.06)', borderWidth: hair, borderColor: colors.border },
  chipOn: { backgroundColor: colors.text, borderColor: colors.text },
  chipText: { fontSize: 13, fontWeight: '600', color: colors.text },
  chipTextOn: { color: '#000', fontWeight: '500' },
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
  sheetTitle: { fontSize: 16, fontWeight: '400', color: colors.text, paddingHorizontal: 12, marginBottom: 6 },
  option: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 50, paddingHorizontal: 12, borderRadius: 10 },
  counter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 56, paddingHorizontal: 12, marginBottom: 4, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.05)' },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  step: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.1)' },
  stepText: { minWidth: 56, textAlign: 'center', fontSize: 15, fontWeight: '500', color: colors.text, fontVariant: ['tabular-nums'] },
  optionText: { fontSize: 15, fontWeight: '600', color: colors.text },
});
