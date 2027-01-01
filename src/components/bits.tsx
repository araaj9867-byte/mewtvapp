import { Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { colors, layout, radius, type } from '@/theme';
import { formatLabel } from '@/lib/api';
import type { MediaItem } from '@/lib/types';
import { Icon } from './icon';

/** Small mono chip: "TV", "MOVIE", "ONA"… */
export function Chip({ label, light, style }: { label: string; light?: boolean; style?: ViewStyle }) {
  return (
    <View style={[s.chip, light && s.chipLight, style]}>
      <Text style={[type.chip, light && { color: '#000' }]}>{label}</Text>
    </View>
  );
}

export function FormatChip({ item, style }: { item: Pick<MediaItem, 'format' | 'contentType'>; style?: ViewStyle }) {
  return <Chip label={formatLabel(item)} style={style} />;
}

/** genre · CC n · DUB n, the info line of the cards. Scores are only on the banner and the detail page. */
export function MetaLine({ item, showGenre = true }: { item: MediaItem; showGenre?: boolean }) {
  const isMovie = formatLabel(item) === 'MOVIE';
  const genre = showGenre ? item.genres?.[0] : undefined;
  return (
    <View style={s.meta}>
      {!!genre && (
        <Text style={s.metaText} numberOfLines={1}>
          {genre}
        </Text>
      )}
      {!isMovie && !!item.subEpisodes && <Text style={s.metaMono}>CC {item.subEpisodes}</Text>}
      {!isMovie && !!item.dubEpisodes && <Text style={s.metaMono}>DUB {item.dubEpisodes}</Text>}
    </View>
  );
}

/** White bar + title (+ badge) with a quiet subtitle underneath. `flush`: inside a list that already has side margins. */
export function SectionHeading({ title, subtitle, badge, flush, onMore }: { title: string; subtitle?: string; badge?: string; flush?: boolean; onMore?: () => void }) {
  return (
    <View style={[s.heading, flush && { paddingHorizontal: 0 }]}>
      <View style={s.headingRow}>
        <View style={s.bar} />
        <Text style={[type.h2, { flexShrink: 1 }]} numberOfLines={1} accessibilityRole="header">
          {title}
        </Text>
        {!!badge && (
          <View style={s.badge}>
            <Text style={s.badgeText}>{badge}</Text>
          </View>
        )}
        {!!onMore && (
          <Pressable onPress={onMore} hitSlop={12} style={({ pressed }) => [s.more, pressed && { opacity: 0.6 }]} accessibilityRole="link" accessibilityLabel={`See all: ${title}`}>
            <Text style={s.moreText}>See all</Text>
            <Icon ios="chevron.right" md="chevron_right" size={16} color={colors.textDim} />
          </Pressable>
        )}
      </View>
      {!!subtitle && <Text style={s.subtitle}>{subtitle}</Text>}
    </View>
  );
}

const s = StyleSheet.create({
  chip: {
    alignSelf: 'flex-start',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radius.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.18)',
    backgroundColor: colors.chipBg,
  },
  chipLight: { backgroundColor: '#fff', borderColor: '#fff' },
  meta: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: 8, rowGap: 2 },
  metaText: { fontSize: 11, fontWeight: '600', color: colors.textDim, maxWidth: 110 },
  metaMono: { fontSize: 11, fontWeight: '600', color: colors.textDim, fontVariant: ['tabular-nums'] },
  heading: { paddingHorizontal: layout.gutter, marginBottom: 14, gap: 4 },
  headingRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  bar: { width: 3, height: 16, borderRadius: 2, backgroundColor: colors.text },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  badgeText: { fontSize: 10, fontWeight: '500', color: colors.textDim },
  more: { marginLeft: 'auto', flexDirection: 'row', alignItems: 'center', gap: 2 },
  moreText: { fontSize: 13, fontWeight: '500', color: colors.textDim },
  subtitle: { paddingLeft: 11, fontSize: 12.5, color: colors.muted },
});
