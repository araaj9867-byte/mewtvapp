import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { memo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { artOf, shortName, type Shelf } from '@/lib/browse';
import type { Theme } from '@/lib/feed';
import { colors, layout, radius } from '@/theme';
import { SectionHeading } from './bits';
import { Icon } from './icon';
import { Tap } from './tap';

const open = (t: Theme) => router.push({ pathname: '/browse/[kind]/[key]', params: { kind: t.kind, key: t.key } });
const SHADE = ['rgba(0,0,0,0.08)', 'rgba(0,0,0,0.84)'] as const;
const art = { contentFit: 'cover', contentPosition: 'top', transition: 140, cachePolicy: 'memory-disk', style: StyleSheet.absoluteFill } as const;

/** One section of the Browse tab. Every tile opens the full, endless list of its kind. */
export const ShelfView = memo(function ShelfView({ shelf }: { shelf: Shelf }) {
  return (
    <View>
      <SectionHeading title={shelf.title} />
      {shelf.look === 'tiles' ? <Tiles themes={shelf.themes} /> : shelf.look === 'cards' ? <Cards themes={shelf.themes} /> : shelf.look === 'rows' ? <Rows themes={shelf.themes} /> : <Eras themes={shelf.themes} />}
    </View>
  );
});

const FIRST = 8;

/** Two across. A long list starts with the eight most used ones. */
function Tiles({ themes }: { themes: Theme[] }) {
  const [all, setAll] = useState(false);
  const { width } = useWindowDimensions();
  const cols = width >= 700 ? 4 : 2;
  const w = Math.floor((width - layout.gutter * 2 - (cols - 1) * layout.grid) / cols);
  const shown = all ? themes : themes.slice(0, FIRST);
  return (
    <View style={s.tiles}>
      {shown.map((t) => (
        <Tap key={t.key} onPress={() => open(t)} style={[s.tile, { width: w, height: Math.round(w * 0.5) }]} accessibilityRole="button" accessibilityLabel={`Browse ${shortName(t)}`}>
          <Image {...art} source={artOf(t)} />
          <LinearGradient colors={SHADE} style={StyleSheet.absoluteFill} />
          <Text style={s.tileText} numberOfLines={1}>
            {shortName(t)}
          </Text>
        </Tap>
      ))}
      {!all && themes.length > FIRST && (
        <Pressable onPress={() => setAll(true)} style={({ pressed }) => [s.moreBtn, pressed && { backgroundColor: colors.cardHigh }]} accessibilityRole="button">
          <Text style={s.moreText}>Show all {themes.length}</Text>
          <Icon ios="chevron.down" md="expand_more" size={18} color={colors.textDim} />
        </Pressable>
      )}
    </View>
  );
}

/** Studios and networks: bigger pictures, side by side. */
function Cards({ themes }: { themes: Theme[] }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.cards}>
      {themes.map((t) => (
        <Tap key={t.key} onPress={() => open(t)} style={s.card} accessibilityRole="button" accessibilityLabel={`Browse ${t.title}`}>
          <Image {...art} source={artOf(t)} />
          <LinearGradient colors={SHADE} style={StyleSheet.absoluteFill} />
          <Text style={s.cardText} numberOfLines={1}>
            {shortName(t)}
          </Text>
        </Tap>
      ))}
    </ScrollView>
  );
}

/** Ideas that need a few words. */
function Rows({ themes }: { themes: Theme[] }) {
  return (
    <View style={s.rows}>
      {themes.map((t, i) => (
        <Tap key={t.key} onPress={() => open(t)} scale={0.98} style={[s.row, i > 0 && s.line]} accessibilityRole="button" accessibilityLabel={t.title}>
          <View style={s.thumb}>
            <Image {...art} source={artOf(t)} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={s.rowTitle} numberOfLines={1}>
              {t.title}
            </Text>
            {!!t.subtitle && (
              <Text style={s.rowSub} numberOfLines={2}>
                {t.subtitle}
              </Text>
            )}
          </View>
          <Icon ios="chevron.right" md="chevron_right" size={18} color={colors.muted} />
        </Tap>
      ))}
    </View>
  );
}

/** 2010s · 2000s · 90s · 80s */
function Eras({ themes }: { themes: Theme[] }) {
  return (
    <View style={s.eras}>
      {themes.map((t) => (
        <Tap key={t.key} onPress={() => open(t)} style={s.era} accessibilityRole="button" accessibilityLabel={t.title}>
          <Text style={s.eraText} numberOfLines={1} maxFontSizeMultiplier={1.15}>
            {t.key}
          </Text>
        </Tap>
      ))}
    </View>
  );
}

const hair = StyleSheet.hairlineWidth;
const s = StyleSheet.create({
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: layout.grid, paddingHorizontal: layout.gutter },
  tile: { borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.card, justifyContent: 'flex-end', padding: 12 },
  tileText: { fontSize: 15.5, fontWeight: '500', letterSpacing: -0.1, color: '#fff' },
  moreBtn: { width: '100%', height: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, borderRadius: radius.md, backgroundColor: colors.card },
  moreText: { fontSize: 14, fontWeight: '500', color: colors.textDim },
  cards: { paddingHorizontal: layout.gutter, gap: layout.grid },
  card: { width: 214, height: 124, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.card, justifyContent: 'flex-end', padding: 14 },
  cardText: { fontSize: 18, fontWeight: '500', letterSpacing: -0.2, color: '#fff' },
  rows: { marginHorizontal: layout.gutter, paddingHorizontal: 12, borderRadius: radius.lg, backgroundColor: colors.surface },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  line: { borderTopWidth: hair, borderTopColor: colors.border },
  thumb: { width: 92, height: 52, borderRadius: 8, overflow: 'hidden', backgroundColor: colors.card },
  rowTitle: { fontSize: 15, fontWeight: '500', color: colors.text },
  rowSub: { fontSize: 12.5, color: colors.muted },
  eras: { flexDirection: 'row', gap: layout.grid, paddingHorizontal: layout.gutter },
  era: { flex: 1, height: 64, alignItems: 'center', justifyContent: 'center', borderRadius: radius.md, backgroundColor: colors.card },
  eraText: { fontSize: 20, fontWeight: '400', letterSpacing: -0.4, color: colors.text, fontVariant: ['tabular-nums'] },
});
