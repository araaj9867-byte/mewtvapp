import { StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { colors, mono, radius, type } from '@/theme';
import { formatLabel } from '@/lib/api';
import type { MediaItem } from '@/lib/types';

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

/** genre · CC n · DUB n · ★ rating — the same info line as the website cards. */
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
      {item.rating > 0 && <Text style={[s.metaMono, { color: colors.text }]}>★ {item.rating.toFixed(1)}</Text>}
    </View>
  );
}

/** White bar + title (+ badge) with a quiet subtitle underneath. */
export function SectionHeading({ title, subtitle, badge }: { title: string; subtitle?: string; badge?: string }) {
  return (
    <View style={s.heading}>
      <View style={s.headingRow}>
        <View style={s.bar} />
        <Text style={type.h2} numberOfLines={1}>
          {title}
        </Text>
        {!!badge && (
          <View style={s.badge}>
            <Text style={s.badgeText}>{badge}</Text>
          </View>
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
  metaMono: { fontSize: 11, fontWeight: '600', color: colors.textDim, fontFamily: mono },
  heading: { paddingHorizontal: 16, marginBottom: 12, gap: 3 },
  headingRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  bar: { width: 4, height: 18, borderRadius: 4, backgroundColor: colors.text },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  badgeText: { fontSize: 10, fontWeight: '700', color: colors.textDim },
  subtitle: { paddingLeft: 12, fontSize: 12.5, color: colors.muted },
});
