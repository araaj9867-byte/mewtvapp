import { Image } from 'expo-image';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import type { CastMember } from '@/lib/types';
import { colors, mono } from '@/theme';
import { SectionHeading } from './bits';

const clean = (s: string) => (s || '').replace(/\s*\((voice|uncredited)\)\s*/gi, ' ').trim();
const initials = (s: string) =>
  s
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

const Gap = () => <View style={{ width: 12 }} />;

/** Website CastList: big round portrait, voice-actor badge, character name, "CV" credit, MAIN tag. */
export function CastRow({ cast, title = 'Cast & Characters' }: { cast: CastMember[]; title?: string }) {
  if (!cast.length) return null;
  return (
    <View>
      <SectionHeading title={title} badge={String(cast.length)} />
      <FlatList
        data={cast.slice(0, 18)}
        keyExtractor={(c, i) => `${c.id}-${i}`}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 16 }}
        ItemSeparatorComponent={Gap}
        initialNumToRender={4}
        maxToRenderPerBatch={4}
        windowSize={5}
        renderItem={({ item }) => <CastFigure actor={item} />}
      />
    </View>
  );
}

function CastFigure({ actor }: { actor: CastMember }) {
  const character = clean(actor.character);
  const portrait = actor.characterImage || actor.profileUrl;
  const va = actor.characterImage ? actor.profileUrl : null;
  const main = actor.role?.toLowerCase() === 'main';
  return (
    <View style={s.fig}>
      <View style={s.ring}>
        <View style={s.circle}>
          {portrait ? (
            <Image source={portrait} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition="top" transition={150} />
          ) : (
            <Text style={s.initials}>{initials(character || actor.name)}</Text>
          )}
        </View>
        {!!va && (
          <View style={s.va}>
            <Image source={va} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition="top" />
          </View>
        )}
      </View>
      <Text style={s.name} numberOfLines={1}>
        {character || actor.name}
      </Text>
      {character ? (
        <View style={s.cvRow}>
          {!!actor.characterImage && <Text style={s.cv}>CV</Text>}
          <Text style={s.vaName} numberOfLines={1}>
            {actor.name}
          </Text>
        </View>
      ) : (
        <Text style={[s.vaName, { color: '#6b7280' }]} numberOfLines={1}>
          {actor.role || 'Cast'}
        </Text>
      )}
      {main && <Text style={s.main}>MAIN</Text>}
    </View>
  );
}

const s = StyleSheet.create({
  fig: { width: 104, alignItems: 'center' },
  ring: { width: 96, height: 96 },
  circle: {
    width: 96,
    height: 96,
    borderRadius: 48,
    overflow: 'hidden',
    backgroundColor: 'rgba(255,255,255,0.03)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  initials: { fontFamily: mono, fontSize: 22, fontWeight: '500', color: 'rgba(255,255,255,0.25)' },
  va: { position: 'absolute', right: -2, bottom: -2, width: 36, height: 36, borderRadius: 18, overflow: 'hidden', borderWidth: 2, borderColor: '#000', backgroundColor: '#18181b' },
  name: { marginTop: 12, fontSize: 13, fontWeight: '600', color: colors.text, maxWidth: 104 },
  cvRow: { marginTop: 4, flexDirection: 'row', alignItems: 'center', gap: 5, maxWidth: 104 },
  cv: {
    fontFamily: mono,
    fontSize: 9,
    fontWeight: '500',
    color: 'rgba(255,255,255,0.55)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.25)',
    borderRadius: 3,
    paddingHorizontal: 3,
    lineHeight: 14,
  },
  vaName: { fontSize: 12, color: colors.muted, flexShrink: 1 },
  main: { marginTop: 4, fontFamily: mono, fontSize: 9.5, fontWeight: '500', letterSpacing: 1, color: 'rgba(255,255,255,0.4)' },
});
