import * as Application from 'expo-application';
import Constants from 'expo-constants';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Alert, Linking, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { absolute, api, API_BASE } from '@/lib/api';
import { PROVIDER_NAME, signOut, useAccount } from '@/lib/auth';
import { clearHistory, useHistory } from '@/lib/history';
import { setPref, usePrefs } from '@/lib/prefs';
import { useWatchlist } from '@/lib/watchlist';
import { colors, mono, radius } from '@/theme';
import { AppHeader } from '@/components/app-header';
import { Icon } from '@/components/icon';
import { CYAN } from '@/components/site';
import { SignIn } from '@/components/sign-in';
import { compareVersions } from '@/components/update-prompt';
import { Wordmark } from '@/components/wordmark';

const version = Application.nativeApplicationVersion ?? Constants.expoConfig?.version ?? '1.0.0';

function confirm(title: string, message: string, onYes: () => void, yes = 'Clear') {
  if (Platform.OS === 'web') {
    if (globalThis.confirm?.(`${title}\n\n${message}`)) onYes();
    return;
  }
  Alert.alert(title, message, [
    { text: 'Cancel', style: 'cancel' },
    { text: yes, style: 'destructive', onPress: onYes },
  ]);
}

function notify(title: string, message: string) {
  if (Platform.OS === 'web') globalThis.alert?.(`${title}\n\n${message}`);
  else Alert.alert(title, message);
}

/** Profile, player defaults and app info. Everything is stored on this device. */
export default function AccountScreen() {
  const insets = useSafeAreaInsets();
  const prefs = usePrefs();
  const account = useAccount();
  const [guest, setGuest] = useState(false);
  const history = useHistory();
  const watchlist = useWatchlist();
  const [name, setName] = useState(prefs.name);
  const [checking, setChecking] = useState(false);
  const displayName = account?.name ?? prefs.name;
  const initial = displayName.trim()[0]?.toUpperCase();
  const episodes = history.reduce((n, e) => n + e.episode, 0);

  const checkUpdate = async () => {
    setChecking(true);
    try {
      const v = await api.version();
      const url = Platform.OS === 'ios' ? v.iosUrl : v.androidUrl;
      if (compareVersions(v.latest, version) > 0) {
        if (url) Linking.openURL(absolute(url));
        else notify('Update available', `Version ${v.latest} is now available.`);
      } else notify('Up to date', `Aap latest version (${version}) pe ho.`);
    } catch {
      notify('Check failed', 'Could not reach the server. Please check your internet connection.');
    } finally {
      setChecking(false);
    }
  };

  // Nobody signed in: show the sign-in options first.
  if (!account && !guest)
    return (
      <View style={s.root}>
        <AppHeader back />
        <SignIn onGuest={() => setGuest(true)} />
      </View>
    );

  return (
    <View style={s.root}>
      <AppHeader back />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 40, gap: 18 }} keyboardShouldPersistTaps="handled">
        {/* Profile */}
        <View style={s.profile}>
          <LinearGradient colors={['rgba(255,255,255,0.10)', 'rgba(255,255,255,0.02)']} style={StyleSheet.absoluteFill} />
          <LinearGradient colors={['#52525b', '#18181b']} style={s.bigAvatar}>
            {account?.avatar ? (
              <Image source={account.avatar} style={StyleSheet.absoluteFill} contentFit="cover" />
            ) : initial ? (
              <Text style={s.bigInitial}>{initial}</Text>
            ) : (
              <Icon ios="person.fill" md="person" size={38} color="#e5e7eb" />
            )}
          </LinearGradient>
          {account ? (
            <>
              <Text style={s.nameText}>{account.name}</Text>
              <View style={s.guest}>
                <View style={[s.dot, { backgroundColor: '#4ade80' }]} />
                <Text style={s.guestText}>Signed in with {PROVIDER_NAME[account.provider]}</Text>
              </View>
              <Pressable
                onPress={() => confirm('Sign out?', `${PROVIDER_NAME[account.provider]} se sign out ho jaoge. Library is phone pe rahegi.`, () => void signOut(), 'Sign out')}
                style={({ pressed }) => [s.signOut, pressed && { opacity: 0.85 }]}
                accessibilityRole="button">
                <Icon ios="rectangle.portrait.and.arrow.right" md="logout" size={16} color="#fca5a5" />
                <Text style={s.signOutText}>Sign out</Text>
              </Pressable>
            </>
          ) : (
            <>
          <TextInput
            value={name}
            onChangeText={setName}
            onEndEditing={() => setPref('name', name.trim())}
            onBlur={() => setPref('name', name.trim())}
            placeholder="Apna naam likho"
            placeholderTextColor={colors.muted}
            style={s.nameInput}
            maxLength={24}
            returnKeyType="done"
            accessibilityLabel="Display name"
          />
          <View style={s.guest}>
            <View style={[s.dot, { backgroundColor: CYAN }]} />
            <Text style={s.guestText}>Guest · saved on this device</Text>
          </View>
          <Pressable onPress={() => setGuest(false)} style={({ pressed }) => [s.signIn, pressed && { opacity: 0.85 }]} accessibilityRole="button">
            <Icon ios="person.crop.circle.badge.plus" md="login" size={17} color="#000" />
            <Text style={s.signInText}>Sign in to sync</Text>
          </Pressable>
            </>
          )}
        </View>

        {/* Stats */}
        <View style={s.stats}>
          <Stat value={watchlist.length} label="Watchlist" onPress={() => router.navigate('/library')} />
          <Stat value={history.length} label="Shows started" onPress={() => router.navigate('/library')} />
          <Stat value={episodes} label="Episodes" />
        </View>

        {/* Player defaults */}
        <Section title="Playback">
          <Row icon={['server.rack', 'dns']} label="Default server">
            <Seg options={['anixo', 'vidcloud']} labels={['Anixo', 'VidCloud']} value={prefs.server === 'vidcloud' ? 'vidcloud' : 'anixo'} onChange={(v) => setPref('server', v as 'anixo' | 'vidcloud')} />
          </Row>
          <Row icon={['captions.bubble', 'subtitles']} label="Default audio">
            <Seg options={['sub', 'dub']} labels={['SUB', 'DUB']} value={prefs.track} onChange={(v) => setPref('track', v as 'sub' | 'dub')} />
          </Row>
          <Row icon={['forward.end', 'skip_next']} label="Auto skip intro">
            <Switch value={prefs.autoSkip} onValueChange={(v) => setPref('autoSkip', v)} trackColor={{ true: CYAN, false: '#3f3f46' }} thumbColor="#fff" />
          </Row>
          <Row icon={['play.square.stack', 'playlist_play']} label="Auto play next" last>
            <Switch value={prefs.autoNext} onValueChange={(v) => setPref('autoNext', v)} trackColor={{ true: CYAN, false: '#3f3f46' }} thumbColor="#fff" />
          </Row>
        </Section>

        <Section title="Library">
          <Row icon={['books.vertical', 'video_library']} label="Open Library" onPress={() => router.navigate('/library')} />
          <Row
            icon={['trash', 'delete']}
            label="Clear watch history"
            danger
            last
            onPress={() => confirm('Clear watch history?', 'Continue Watching ki saari list hat jayegi. Watchlist safe rahegi.', clearHistory)}
          />
        </Section>

        <Section title="About">
          <Row icon={['arrow.down.circle', 'system_update']} label="Check for updates" onPress={checkUpdate}>
            {checking ? <ActivityIndicator size="small" color={colors.text} /> : <Text style={s.value}>v{version}</Text>}
          </Row>
          <Row icon={['globe', 'language']} label="Open MewTV website" onPress={() => Linking.openURL(API_BASE)} />
          <Row icon={['info.circle', 'info']} label="Data" last>
            <Text style={s.value}>AniList · TMDB</Text>
          </Row>
        </Section>

        <View style={s.brand}>
          <Wordmark size={26} color={colors.muted} />
        </View>
        <Text style={s.footer}>MewTV for {Platform.OS === 'ios' ? 'iOS' : Platform.OS === 'android' ? 'Android' : 'Web'} · v{version}</Text>
      </ScrollView>
    </View>
  );
}

function Stat({ value, label, onPress }: { value: number; label: string; onPress?: () => void }) {
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={({ pressed }) => [s.stat, pressed && { opacity: 0.8 }]} accessibilityRole={onPress ? 'button' : undefined}>
      <Text style={s.statValue}>{value}</Text>
      <Text style={s.statLabel}>{label}</Text>
    </Pressable>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={{ gap: 8 }}>
      <Text style={s.sectionTitle}>{title}</Text>
      <View style={s.card}>{children}</View>
    </View>
  );
}

type IconPair = [Parameters<typeof Icon>[0]['ios'], Parameters<typeof Icon>[0]['md']];

function Row({ icon, label, children, onPress, danger, last }: { icon: IconPair; label: string; children?: ReactNode; onPress?: () => void; danger?: boolean; last?: boolean }) {
  const tint = danger ? '#f87171' : colors.text;
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={({ pressed }) => [s.row, !last && s.rowBorder, pressed && { backgroundColor: 'rgba(255,255,255,0.04)' }]} accessibilityRole={onPress ? 'button' : undefined}>
      <View style={s.rowIcon}>
        <Icon ios={icon[0]} md={icon[1]} size={17} color={tint} />
      </View>
      <Text style={[s.rowLabel, { color: tint }]}>{label}</Text>
      {children ?? (onPress ? <Icon ios="chevron.right" md="chevron_right" size={16} color={colors.muted} /> : null)}
    </Pressable>
  );
}

function Seg({ options, labels, value, onChange }: { options: string[]; labels: string[]; value: string; onChange: (v: string) => void }) {
  return (
    <View style={s.seg}>
      {options.map((o, i) => {
        const on = o === value;
        return (
          <Pressable key={o} onPress={() => onChange(o)} style={[s.segBtn, on && { backgroundColor: colors.text }]} accessibilityRole="tab" accessibilityState={{ selected: on }}>
            <Text style={[s.segText, on && { color: '#000', fontWeight: '800' }]}>{labels[i]}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const hair = StyleSheet.hairlineWidth;
const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  profile: { alignItems: 'center', padding: 20, borderRadius: radius.xl, overflow: 'hidden', backgroundColor: colors.surface, borderWidth: hair, borderColor: colors.border, gap: 10 },
  bigAvatar: { width: 88, height: 88, borderRadius: 44, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'rgba(255,255,255,0.25)' },
  bigInitial: { fontSize: 36, fontWeight: '900', color: colors.text },
  nameText: { fontSize: 20, fontWeight: '800', color: colors.text },
  signOut: { marginTop: 6, flexDirection: 'row', alignItems: 'center', gap: 8, height: 40, paddingHorizontal: 18, borderRadius: radius.pill, borderWidth: 1, borderColor: 'rgba(248,113,113,0.4)', backgroundColor: 'rgba(239,68,68,0.08)' },
  signOutText: { fontSize: 13.5, fontWeight: '700', color: '#fca5a5' },
  nameInput: { minWidth: 200, textAlign: 'center', fontSize: 20, fontWeight: '800', color: colors.text, paddingVertical: 4 },
  guest: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: -4 },
  guestText: { fontSize: 12, color: colors.muted },
  dot: { width: 6, height: 6, borderRadius: 3 },
  signIn: { marginTop: 6, flexDirection: 'row', alignItems: 'center', gap: 8, height: 42, paddingHorizontal: 18, borderRadius: radius.pill, backgroundColor: colors.text },
  signInText: { fontSize: 13.5, fontWeight: '800', color: '#000' },
  stats: { flexDirection: 'row', gap: 10 },
  stat: { flex: 1, alignItems: 'center', paddingVertical: 14, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: hair, borderColor: colors.border, gap: 2 },
  statValue: { fontSize: 22, fontWeight: '900', color: colors.text, fontFamily: mono },
  statLabel: { fontSize: 11, color: colors.muted },
  sectionTitle: { fontSize: 11, fontWeight: '700', letterSpacing: 1.2, color: colors.muted, textTransform: 'uppercase', paddingLeft: 4 },
  card: { borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.surface, borderWidth: hair, borderColor: colors.border },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 54, paddingHorizontal: 14, paddingVertical: 8 },
  rowBorder: { borderBottomWidth: hair, borderBottomColor: colors.border },
  rowIcon: { width: 30, height: 30, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.07)' },
  rowLabel: { flex: 1, fontSize: 14.5, fontWeight: '600' },
  value: { fontSize: 12.5, color: colors.muted, fontFamily: mono },
  seg: { flexDirection: 'row', padding: 2, borderRadius: 9, backgroundColor: 'rgba(255,255,255,0.05)', borderWidth: hair, borderColor: colors.border },
  segBtn: { paddingHorizontal: 11, paddingVertical: 6, borderRadius: 7 },
  segText: { fontSize: 12, fontWeight: '600', color: colors.muted },
  brand: { alignItems: 'center', marginTop: 8, marginBottom: -4 },
  footer: { textAlign: 'center', fontSize: 11, color: colors.faint, fontFamily: mono },
});
