import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import {
  Animated,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { api } from "@/lib/api";
import { useAppMode } from "@/lib/mode";
import { colors, radius, type } from "@/theme";
import { SectionHeading } from "@/components/bits";
import { Discover } from "@/components/discover";
import { Hero } from "@/components/hero";
import { AppHeader, useCollapsibleHeader } from "@/components/app-header";
import { Rail } from "@/components/rails";
import { Showcase } from "@/components/showcase";
import { ErrorState, Skeleton } from "@/components/states";

const GENRES = [
  "Action",
  "Fantasy",
  "Romance",
  "Animation",
  "Comedy",
  "Sci-Fi",
];

export default function HomeScreen() {
  const mode = useAppMode();
  const insets = useSafeAreaInsets();
  const hdr = useCollapsibleHeader();
  const { data, isPending, isError, error, refetch, isRefetching } = useQuery({
    queryKey: ["home", mode],
    queryFn: api.home,
  });

  if (isPending) return <HomeSkeleton top={insets.top} />;
  if (isError)
    return (
      <View style={s.root}>
        <AppHeader />
        <ErrorState message={error.message} onRetry={() => refetch()} />
      </View>
    );

  const [first, ...rest] = data.rows;
  return (
    <View style={s.root}>
      <Animated.ScrollView
        {...hdr.scrollProps}
        contentContainerStyle={{
          paddingTop: hdr.height,
          paddingBottom: insets.bottom + 40,
        }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={() => void refetch()}
            tintColor={colors.text}
            progressViewOffset={hdr.height}
          />
        }
      >
        <Hero slides={data.hero} />
        <Rail
          title="Trending Today"
          subtitle="What everyone's watching today"
          items={data.trending}
          layout="ranked"
        />
        <Discover tabs={data.discover} />
        <Showcase columns={data.showcase} />
        {first && (
          <Rail
            title={first.title}
            subtitle={first.subtitle}
            items={first.items}
            layout={first.layout}
          />
        )}
        {rest.map((row) => (
          <Rail
            key={row.key}
            title={row.title}
            subtitle={row.subtitle}
            items={row.items}
            layout={row.layout}
          />
        ))}
        <View style={{ marginTop: 32 }}>
          <SectionHeading
            title="Explore by Genre"
            subtitle="Find your next favourite"
          />
          <View style={s.genreGrid}>
            {GENRES.map((g) => (
              <Pressable
                key={g}
                onPress={() =>
                  router.push({ pathname: "/explore", params: { q: g } })
                }
                style={({ pressed }) => [
                  s.genre,
                  pressed && { borderColor: colors.borderStrong, opacity: 0.9 },
                ]}
                accessibilityRole="button"
                accessibilityLabel={`Explore ${g}`}
              >
                <Text style={type.title}>{g}</Text>
                <Text style={[type.tiny, { marginTop: 4 }]}>Explore →</Text>
              </Pressable>
            ))}
          </View>
        </View>
      </Animated.ScrollView>
      <AppHeader collapse={hdr} />
    </View>
  );
}

function HomeSkeleton({ top }: { top: number }) {
  return (
    <View style={[s.root, { paddingTop: top }]}>
      <AppHeader />
      <Skeleton width="100%" height={460} radius={0} />
      <View style={{ padding: 16, gap: 12 }}>
        <Skeleton width={160} height={20} radius={6} />
        <View style={{ flexDirection: "row", gap: 12 }}>
          <Skeleton width={148} height={222} />
          <Skeleton width={148} height={222} />
          <Skeleton width={148} height={222} />
        </View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  genreGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    paddingHorizontal: 16,
    gap: 12,
  },
  genre: {
    width: "47.5%",
    flexGrow: 1,
    padding: 16,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
});
