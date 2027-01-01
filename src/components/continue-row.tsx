import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { detailKey } from "@/lib/api";
import { removeFromHistory, type HistoryEntry } from "@/lib/history";
import { enterSide } from "@/lib/side";
import { colors, radius } from "@/theme";
import { openWatch } from "./hero";
import { Icon } from "./icon";

export function ago(ts: number) {
  const min = Math.floor((Date.now() - ts) / 60_000);
  if (min < 1) return "just now";
  if (min < 60) return `${min}m ago`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  return d === 1 ? "yesterday" : `${d}d ago`;
}

/** Plays on from the saved episode, on the title's own side of the app. */
function resume(entry: HistoryEntry) {
  enterSide(entry);
  openWatch(detailKey(entry), entry.episode, entry.season, entry.id);
}

/** One "Continue Watching" entry: thumbnail with progress, episode, resume on tap. */
export function ContinueRow({ entry }: { entry: HistoryEntry }) {
  const isMovie = entry.contentType === "movie" || entry.format === "MOVIE";
  const progress = entry.totalEpisodes
    ? Math.min(1, entry.episode / entry.totalEpisodes)
    : 0;
  return (
    <View style={s.row}>
      <Pressable
        onPress={() => resume(entry)}
        style={({ pressed }) => [s.rowMain, pressed && { opacity: 0.85 }]}
        accessibilityRole="button"
        accessibilityLabel={`Resume ${entry.title} episode ${entry.episode}`}
      >
        <View style={s.thumb}>
          <Image
            source={entry.backdropUrl || entry.posterUrl || undefined}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            transition={150}
          />
          <LinearGradient
            colors={["transparent", "rgba(0,0,0,0.6)"]}
            style={StyleSheet.absoluteFill}
          />
          <View style={s.play}>
            <Icon ios="play.fill" md="play_arrow" size={16} color="#000" />
          </View>
          {progress > 0 && (
            <View style={s.track}>
              <View
                style={[s.fill, { width: `${Math.round(progress * 100)}%` }]}
              />
            </View>
          )}
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={s.title} numberOfLines={2}>
            {entry.title}
          </Text>
          <Text style={s.ep}>
            {isMovie
              ? "Movie"
              : `S${entry.season} · EP ${entry.episode}${entry.totalEpisodes ? ` of ${entry.totalEpisodes}` : ""}`}
          </Text>
          <Text style={s.when}>{ago(entry.watchedAt)}</Text>
        </View>
      </Pressable>
      <View style={{ gap: 6 }}>
        <Pressable
          onPress={() => {
            enterSide(entry);
            router.push({
              pathname: "/detail/[slug]",
              params: { slug: detailKey(entry), id: entry.id },
            });
          }}
          hitSlop={6}
          style={s.iconBtn}
          accessibilityRole="button"
          accessibilityLabel={`Details for ${entry.title}`}
        >
          <Icon ios="info.circle" md="info" size={17} color={colors.textDim} />
        </Pressable>
        <Pressable
          onPress={() => removeFromHistory(entry)}
          hitSlop={6}
          style={s.iconBtn}
          accessibilityRole="button"
          accessibilityLabel={`Remove ${entry.title} from history`}
        >
          <Icon ios="xmark" md="close" size={16} color={colors.textDim} />
        </Pressable>
      </View>
    </View>
  );
}

/** The same entry as a card for a horizontal row. */
export function ContinueCard({ entry }: { entry: HistoryEntry }) {
  const isMovie = entry.contentType === "movie" || entry.format === "MOVIE";
  const where = isMovie ? "Movie" : `S${entry.season} · E${entry.episode}`;
  const progress = entry.totalEpisodes ? Math.min(1, entry.episode / entry.totalEpisodes) : 0;
  return (
    <Pressable
      onPress={() => resume(entry)}
      style={({ pressed }) => [{ width: 200 }, pressed && { opacity: 0.85 }]}
      accessibilityRole="button"
      accessibilityLabel={`Resume ${entry.title}, ${where}`}
    >
      <View style={[s.thumb, { width: 200, borderRadius: radius.md }]}>
        <Image source={entry.backdropUrl || entry.posterUrl || undefined} style={StyleSheet.absoluteFill} contentFit="cover" />
        <View style={s.play}>
          <Icon ios="play.fill" md="play_arrow" size={16} color="#000" />
        </View>
        {progress > 0 && (
          <View style={s.track}>
            <View style={[s.fill, { width: `${Math.round(progress * 100)}%` }]} />
          </View>
        )}
      </View>
      <Text style={[s.title, { marginTop: 8 }]} numberOfLines={1}>
        {entry.title}
      </Text>
      <Text style={[s.ep, { marginTop: 2 }]}>{where}</Text>
    </Pressable>
  );
}

const hair = StyleSheet.hairlineWidth;

const s = StyleSheet.create({
  rowMain: { flex: 1, flexDirection: "row", alignItems: "center", gap: 12 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 10,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: hair,
    borderColor: colors.border,
  },
  thumb: {
    width: 132,
    aspectRatio: 16 / 9,
    borderRadius: 10,
    overflow: "hidden",
    backgroundColor: colors.card,
    alignItems: "center",
    justifyContent: "center",
  },
  play: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "rgba(255,255,255,0.92)",
    alignItems: "center",
    justifyContent: "center",
  },
  track: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: 3,
    backgroundColor: "rgba(255,255,255,0.2)",
  },
  fill: { height: 3, backgroundColor: colors.text },
  title: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.text,
    lineHeight: 18,
  },
  ep: {
    fontSize: 11.5,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
    color: colors.textDim,
  },
  when: { fontSize: 11, color: colors.muted },
  iconBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.06)",
  },
});
