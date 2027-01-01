import { useQuery } from "@tanstack/react-query";
import { Image } from "expo-image";
import { useLocalSearchParams } from "expo-router";
import {
  Animated,
  FlatList,
  Linking,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  coverOf,
  mangaDetail,
  plain,
  titleOf,
  type AlMedia,
} from "@/lib/anilist";
import { colors } from "@/theme";
import { AlRow, formatName } from "@/components/al-cards";
import { AppHeader, useCollapsibleHeader } from "@/components/app-header";
import { SectionHeading } from "@/components/bits";
import { Icon } from "@/components/icon";
import {
  ExpandableText,
  GlassButton,
  PageBackdrop,
  Pill,
} from "@/components/site";
import { ErrorState, Skeleton } from "@/components/states";
import { toggleMangaLibrary, useInMangaLibrary } from "@/lib/manga-library";

const STATUS: Record<string, string> = {
  RELEASING: "PUBLISHING",
  FINISHED: "FINISHED",
  NOT_YET_RELEASED: "UPCOMING",
  CANCELLED: "CANCELLED",
  HIATUS: "ON HIATUS",
};

/** Manga page in the same style as the anime detail page (data from AniList). */
export default function MangaDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const hdr = useCollapsibleHeader();
  const { width } = useWindowDimensions();
  const {
    data: m,
    isPending,
    isError,
    refetch,
  } = useQuery({
    queryKey: ["manga", id],
    queryFn: () => mangaDetail(Number(id)),
    enabled: /^\d+$/.test(id ?? ""),
  });

  const saved = useInMangaLibrary(Number(id));

  if (isPending)
    return (
      <View style={s.root}>
        <AppHeader back />
        <View style={{ paddingTop: 20, alignItems: "center", gap: 14 }}>
          <Skeleton width={160} height={240} />
          <Skeleton width={220} height={26} radius={6} />
          <Skeleton width={280} height={60} radius={6} />
        </View>
      </View>
    );
  if (isError || !m)
    return (
      <View style={s.root}>
        <AppHeader back />
        <ErrorState onRetry={() => refetch()} />
      </View>
    );

  const title = titleOf(m);
  const posterW = width >= 420 ? 184 : 156;
  const author =
    m.staff.edges.find((e) => /story/i.test(e.role))?.node.name.full ??
    m.staff.edges[0]?.node.name.full;
  const recs = m.recommendations.nodes
    .map((n) => n.mediaRecommendation)
    .filter((x): x is AlMedia => !!x);
  const badges = [
    formatName(m),
    m.startDate?.year,
    m.chapters ? `${m.chapters} Ch` : null,
    m.volumes ? `${m.volumes} Vol` : null,
    m.status ? (STATUS[m.status] ?? m.status) : null,
  ].filter(Boolean);

  return (
    <View style={s.root}>
      <PageBackdrop uri={m.bannerImage || coverOf(m)} />
      <Animated.ScrollView
        {...hdr.scrollProps}
        contentContainerStyle={{
          paddingTop: hdr.height + 20,
          paddingBottom: insets.bottom + 48,
        }}
        showsVerticalScrollIndicator={false}
      >
        <View style={s.head}>
          <View style={[s.poster, { width: posterW, height: posterW * 1.5 }]}>
            <Image
              source={coverOf(m) ?? undefined}
              style={StyleSheet.absoluteFill}
              contentFit="cover"
              transition={200}
            />
          </View>
          <View style={s.badges}>
            {!!m.averageScore && (
              <Pill monoText>
                <Icon ios="star.fill" md="star" size={11} />
                <Text style={s.pillText}>
                  {(m.averageScore / 10).toFixed(1)}
                </Text>
              </Pill>
            )}
            {badges.map((b) => (
              <Pill key={String(b)} monoText>
                {String(b)}
              </Pill>
            ))}
          </View>
          <Text style={s.title}>{title}</Text>
          {!!m.title.romaji &&
            m.title.romaji.toLowerCase() !== title.toLowerCase() && (
              <Text style={s.romaji}>{m.title.romaji}</Text>
            )}
          {!!author && <Text style={s.author}>by {author}</Text>}
          <View style={s.genres}>
            {m.genres.slice(0, 5).map((g) => (
              <View key={g} style={s.genre}>
                <Text style={s.genreText}>{g}</Text>
              </View>
            ))}
          </View>
          {!!m.description && (
            <View style={{ alignSelf: "stretch" }}>
              <ExpandableText text={plain(m.description)} />
            </View>
          )}
            <GlassButton
              strong
              label="Read on MangaDex"
              icon={<Icon ios="book.fill" md="menu_book" size={16} />}
              onPress={() =>
                Linking.openURL(
                  `https://mangadex.org/search?q=${encodeURIComponent(m.title.romaji || title)}`,
                )
              }
              style={{ alignSelf: "stretch" }}
            />
          <View style={s.ctaRow}>
            <GlassButton
              label={saved ? "In library" : "Add to library"}
              icon={<Icon ios={saved ? "checkmark" : "plus"} md={saved ? "check" : "add"} size={16} />}
              onPress={() => toggleMangaLibrary({ id: m.id, title, cover: coverOf(m), format: m.format ?? null, total: m.chapters })}
              style={{ flex: 1 }}
            />
            <GlassButton
              label="AniList"
              icon={
                <Icon ios="arrow.up.right.square" md="open_in_new" size={16} />
              }
              onPress={() => Linking.openURL(m.siteUrl)}
              style={{ flex: 1 }}
            />
          </View>
          <View style={s.stats}>
            <Stat
              label="Popularity"
              value={m.popularity ? m.popularity.toLocaleString() : "—"}
            />
            <Stat
              label="Favourites"
              value={m.favourites ? m.favourites.toLocaleString() : "—"}
            />
            <Stat
              label="Source"
              value={(m.source || "ORIGINAL").replace(/_/g, " ").toLowerCase()}
            />
          </View>
        </View>

        {!!m.characters.edges.length && (
          <View style={{ marginTop: 32 }}>
            <SectionHeading
              title="Characters"
              badge={String(m.characters.edges.length)}
            />
            <FlatList
              data={m.characters.edges}
              keyExtractor={(e) => String(e.node.id)}
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ paddingHorizontal: 16, gap: 14 }}
              renderItem={({ item }) => (
                <View style={s.char}>
                  <Image
                    source={item.node.image.large ?? undefined}
                    style={s.charImg}
                    contentFit="cover"
                  />
                  <Text style={s.charName} numberOfLines={2}>
                    {item.node.name.full}
                  </Text>
                  <Text style={s.charRole}>{item.role}</Text>
                </View>
              )}
            />
          </View>
        )}

        <AlRow
          title="You Might Also Like"
          subtitle={`Readers of ${title} also enjoyed`}
          items={recs}
        />
      </Animated.ScrollView>
      <AppHeader back collapse={hdr} />
    </View>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={s.stat}>
      <Text style={s.statValue} numberOfLines={1}>
        {value}
      </Text>
      <Text style={s.statLabel}>{label}</Text>
    </View>
  );
}

const hair = StyleSheet.hairlineWidth;
const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  head: { alignItems: "center", paddingHorizontal: 16, gap: 12 },
  poster: {
    borderRadius: 18,
    overflow: "hidden",
    backgroundColor: colors.card,
    borderWidth: hair,
    borderColor: "rgba(255,255,255,0.2)",
    boxShadow: "0 20px 40px rgba(0,0,0,0.6)",
  },
  badges: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 6,
    marginTop: 6,
  },
  pillText: {
    fontSize: 12,
    fontWeight: "600",
    color: "rgba(255,255,255,0.92)",
    fontVariant: ["tabular-nums"],
  },
  title: {
    fontSize: 26,
    fontWeight: "800",
    letterSpacing: -0.5,
    color: colors.text,
    textAlign: "center",
  },
  romaji: {
    fontSize: 13,
    color: colors.muted,
    textAlign: "center",
    marginTop: -6,
  },
  author: { fontSize: 13, color: colors.textDim, fontWeight: "600" },
  genres: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 6,
  },
  genre: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.08)",
    borderWidth: hair,
    borderColor: "rgba(255,255,255,0.15)",
  },
  genreText: {
    fontSize: 12,
    fontWeight: "500",
    color: "rgba(255,255,255,0.85)",
  },
  ctaRow: { flexDirection: "row", gap: 10, alignSelf: "stretch" },
  stats: { flexDirection: "row", gap: 8, alignSelf: "stretch" },
  stat: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 12,
    paddingHorizontal: 6,
    borderRadius: 14,
    backgroundColor: "rgba(9,9,11,0.85)",
    borderWidth: hair,
    borderColor: colors.border,
    gap: 2,
  },
  statValue: {
    fontSize: 14,
    fontWeight: "800",
    color: colors.text,
    fontVariant: ["tabular-nums"],
    textTransform: "capitalize",
  },
  statLabel: { fontSize: 10.5, color: colors.muted },
  char: { width: 92, alignItems: "center", gap: 6 },
  charImg: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: colors.card,
    borderWidth: hair,
    borderColor: "rgba(255,255,255,0.2)",
  },
  charName: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.text,
    textAlign: "center",
  },
  charRole: {
    fontSize: 9.5,
    fontWeight: "700",
    letterSpacing: 0.8,
    fontVariant: ["tabular-nums"],
    color: colors.muted,
  },
});
