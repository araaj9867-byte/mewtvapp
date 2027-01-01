import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { MediaItem } from '@/lib/types';
import { colors, layout, radius } from '@/theme';
import { openDetail } from './cards';
import { Icon } from './icon';

/** A few titles with their story, for reading instead of swiping. */
export function TitleList({ items }: { items: MediaItem[] }) {
  return (
    <View style={s.list}>
      {items.map((m, i) => (
        <Pressable key={m.id} onPress={() => openDetail(m)} style={({ pressed }) => [s.row, i > 0 && s.line, pressed && { opacity: 0.7 }]} accessibilityRole="button" accessibilityLabel={m.title}>
          <Image source={m.posterUrl ?? undefined} style={s.poster} contentFit="cover" />
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={s.title} numberOfLines={1}>
              {m.title}
            </Text>
            <Text style={s.meta} numberOfLines={1}>
              {[m.releaseYear, ...m.genres.slice(0, 2)].filter(Boolean).join(' · ')}
            </Text>
            {!!m.overview && (
              <Text style={s.story} numberOfLines={2}>
                {m.overview}
              </Text>
            )}
          </View>
          <Icon ios="chevron.right" md="chevron_right" size={18} color={colors.muted} />
        </Pressable>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  list: { marginHorizontal: layout.gutter, paddingHorizontal: 12, borderRadius: radius.lg, backgroundColor: colors.surface },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  poster: { width: 60, height: 90, borderRadius: 8, backgroundColor: colors.card },
  title: { fontSize: 15, fontWeight: '700', color: colors.text },
  meta: { fontSize: 12, color: colors.muted, fontVariant: ['tabular-nums'] },
  story: { marginTop: 1, fontSize: 12.5, lineHeight: 17, color: colors.textDim },
});
