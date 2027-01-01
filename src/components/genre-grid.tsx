import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, layout, radius } from '@/theme';

export type GenreArt = { genres?: string[]; art?: string | null };

/** AniList has Isekai as a tag, not a genre, so titles never list it. */
const LOOK_FOR: Record<string, string> = { Isekai: 'Fantasy' };

/** One picture per genre, never the same one twice. "Sci-Fi" also takes TMDB's "Sci-Fi & Fantasy". */
function pickArt(genres: readonly string[], pool: GenreArt[]) {
  const used = new Set<string>();
  return genres.map((g) => {
    const want = LOOK_FOR[g] ?? g;
    const hit = pool.find((p) => p.art && !used.has(p.art) && p.genres?.some((x) => x.includes(want)));
    if (!hit?.art) return null;
    used.add(hit.art);
    return hit.art;
  });
}

/** Two columns of genre tiles, each with artwork from the titles already on the page. */
export function GenreGrid({ genres, pool, onPick }: { genres: readonly string[]; pool: GenreArt[]; onPick: (genre: string) => void }) {
  const art = pickArt(genres, pool);
  return (
    <View style={s.grid}>
      {genres.map((g, i) => (
        <Pressable
          key={g}
          onPress={() => onPick(g)}
          style={({ pressed }) => [s.tile, pressed && { opacity: 0.8, transform: [{ scale: 0.98 }] }]}
          accessibilityRole="button"
          accessibilityLabel={`Browse ${g}`}>
          {!!art[i] && <Image source={art[i]} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} />}
          <LinearGradient colors={['rgba(0,0,0,0.25)', 'rgba(0,0,0,0.78)']} style={StyleSheet.absoluteFill} />
          <Text style={s.label} numberOfLines={1}>
            {g}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: layout.gutter, gap: 10 },
  tile: {
    flexBasis: '47%',
    flexGrow: 1,
    height: 76,
    justifyContent: 'flex-end',
    padding: 12,
    borderRadius: radius.md,
    overflow: 'hidden',
    backgroundColor: colors.card,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  label: { fontSize: 15, fontWeight: '800', letterSpacing: -0.2, color: colors.text },
});
