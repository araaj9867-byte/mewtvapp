import { Image } from 'expo-image';
import { FlatList, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { colors, radius, type } from '@/theme';
import type { MediaItem } from '@/lib/types';
import { MetaLine } from './bits';
import { openDetail } from './cards';

type Column = { title: string; items: MediaItem[] };

/** Three "Top 5" lists side by side; swipe between them on a phone. */
export function Showcase({ columns }: { columns: Column[] }) {
  const { width } = useWindowDimensions();
  const colW = Math.min(Math.round(width * 0.86), 460);
  const cols = columns.filter((c) => c.items.length);
  if (!cols.length) return null;
  return (
    <FlatList
      style={{ marginTop: 32 }}
      data={cols}
      keyExtractor={(c) => c.title}
      horizontal
      showsHorizontalScrollIndicator={false}
      snapToInterval={colW + 12}
      decelerationRate="fast"
      contentContainerStyle={{ paddingHorizontal: 16 }}
      ItemSeparatorComponent={() => <View style={{ width: 12 }} />}
      renderItem={({ item: col }) => (
        <View style={[s.col, { width: colW }]}>
          <View style={s.head}>
            <View style={s.bar} />
            <Text style={type.h2}>{col.title}</Text>
          </View>
          {col.items.slice(0, 5).map((it, i) => (
            <Pressable key={it.id} onPress={() => openDetail(it)} style={({ pressed }) => [s.row, pressed && { backgroundColor: 'rgba(255,255,255,0.05)' }]} accessibilityRole="button" accessibilityLabel={it.title}>
              <Text style={[s.num, i === 0 && { color: colors.text }]}>{String(i + 1).padStart(2, '0')}</Text>
              <Image source={it.posterUrl ?? undefined} style={s.thumb} contentFit="cover" transition={150} />
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={type.title} numberOfLines={2}>
                  {it.title}
                </Text>
                <MetaLine item={it} />
              </View>
            </Pressable>
          ))}
        </View>
      )}
    />
  );
}

const s = StyleSheet.create({
  col: { backgroundColor: colors.surface, borderRadius: radius.xl, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, padding: 14, gap: 4 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  bar: { width: 4, height: 18, borderRadius: 4, backgroundColor: colors.text },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6, paddingHorizontal: 4, borderRadius: radius.md },
  num: { width: 26, fontSize: 18, fontWeight: '900', color: colors.faint },
  thumb: { width: 48, height: 68, borderRadius: radius.sm, backgroundColor: colors.card },
});
