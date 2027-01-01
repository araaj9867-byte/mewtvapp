import * as Application from 'expo-application';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Alert, Linking, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { absolute, ANIME_API_BASE, api } from '@/lib/api';
import { continueAsGuest, PROVIDER_NAME, useAccount, useIsGuest } from '@/lib/auth';
import { confirmAction } from '@/lib/confirm';
import { clearHistory, useHistory } from '@/lib/history';
import { setPref, usePrefs } from '@/lib/prefs';
import { useMangaLibrary } from '@/lib/manga-library';
import { leaveAccount, syncNow, useSync } from '@/lib/sync';
import { useWatchlist } from '@/lib/watchlist';
import { colors, radius } from '@/theme';
import { AppHeader, Avatar } from '@/components/app-header';
import { AniListMark, GoogleMark } from '@/components/brand-marks';
import { PillButton } from '@/components/buttons';
import { ago } from '@/components/continue-row';
import { Icon } from '@/components/icon';
import { ErrorNote, SignIn, useSignIn } from '@/components/sign-in';
import { compareVersions } from '@/components/update-prompt';
import { Wordmark } from '@/components/wordmark';

const version = Application.nativeApplicationVersion ?? Constants.expoConfig?.version ?? '1.0.0';

function notify(title: string, message: string) {
  if (Platform.OS === 'web') globalThis.alert?.(`${title}\n\n${message}`);
  else Alert.alert(title, message);
}

/** Profile, player defaults and app info. Everything is stored on this device. */
export default function AccountScreen() {
  const insets = useSafeAreaInsets();
  const prefs = usePrefs();
  const account = useAccount();
  const guest = useIsGuest();
  const [choosing, setChoosing] = useState(false); // a guest who tapped Sign in
  const sync = useSync();
  const again = useSignIn();
  const [leaving, setLeaving] = useState(false);
  const manga = useMangaLibrary();
  const history = useHistory();
  const watchlist = useWatchlist();
  const [name, setName] = useState(prefs.name);
  const [checking, setChecking] = useState(false);

  const checkUpdate = async () => {
    setChecking(true);
    try {
      const v = await api.version();
      const url = Platform.OS === 'ios' ? v.iosUrl : v.androidUrl;
      if (compareVersions(v.latest, version) > 0) {
        if (url) Linking.openURL(absolute(url));
        else notify('Update available', `Version ${v.latest} is now available.`);
      } else notify('Up to date', `You have the latest version (${version}).`);
    } catch {
      notify('Check failed', 'Could not reach the server. Please check your internet connection.');
    } finally {
      setChecking(false);
    }
  };

  // Nobody signed in, and not a guest by choice: the sign-in options come first.
  if (!account && (!guest || choosing))
    return (
      <View style={s.root}>
        <AppHeader back plain />
        <SignIn
          onGuest={() => {
            continueAsGuest();
            setChoosing(false);
          }}
          onDone={() => setChoosing(false)}
        />
      </View>
    );

  const provider = account && PROVIDER_NAME[account.provider];
  const askSignOut = () =>
    confirmAction(
      'Sign out?',
      `Titles from your ${account?.provider === 'google' ? 'MewTV' : 'AniList'} account leave this phone and stay safe in the account. Movies, series and downloads stay here.`,
      'Sign out',
      () => {
        setLeaving(true);
        void leaveAccount().finally(() => setLeaving(false));
      },
    );

  return (
    <View style={s.root}>
      <AppHeader back plain title="Profile" />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 40, gap: 24 }} keyboardShouldPersistTaps="handled">
        {/* Profile */}
        <View style={s.profile}>
          <Avatar size={84} />
          {account ? (
            <>
              <Text style={s.nameText} numberOfLines={1}>
                {account.name}
              </Text>
              <View style={s.via}>
                {account.provider === 'anilist' ? <AniListMark size={15} /> : <GoogleMark size={14} />}
                <Text style={s.viaText}>Signed in with {provider}</Text>
              </View>
            </>
          ) : (
            <>
              <TextInput
                value={name}
                onChangeText={setName}
                onEndEditing={() => setPref('name', name.trim())}
                onBlur={() => setPref('name', name.trim())}
                placeholder="Add your name"
                placeholderTextColor={colors.muted}
                style={s.nameInput}
                maxLength={24}
                returnKeyType="done"
                accessibilityLabel="Display name"
              />
              <Text style={s.viaText}>Guest. Everything is saved on this phone only.</Text>
              <PillButton label="Sign in to sync" onPress={() => setChoosing(true)} style={{ marginTop: 8, height: 44 }} />
            </>
          )}
        </View>

        {account?.expired && (
          <View style={{ gap: 12 }}>
            <Text style={s.expired}>Your {provider} sign-in ran out. Your lists are still here, but changes aren’t sent until you sign in again.</Text>
            <PillButton label={again.busy ? 'Opening…' : `Sign in with ${provider} again`} disabled={!!again.busy} onPress={() => again.start(account.provider)} />
            <ErrorNote text={again.error} />
          </View>
        )}

        {/* Stats */}
        <View style={s.stats}>
          <Stat value={watchlist.filter((i) => i.side === 'movies').length} label="Watchlist" />
          <Stat value={watchlist.filter((i) => i.side === 'anime').length} label="Anime" />
          <Stat value={manga.length} label="Manga" />
          <Stat value={history.length} label="Watched" />
        </View>

        {account && !account.expired && (
          <Section title="Sync">
            <Row icon={['arrow.triangle.2.circlepath', 'sync']} label={sync.busy ? 'Syncing…' : 'Sync now'} onPress={sync.busy ? undefined : () => void syncNow()}>
              {sync.busy ? <ActivityIndicator size="small" color={colors.text} /> : <Text style={s.value}>{sync.problem === 'offline' ? 'No internet' : sync.problem ? 'Didn’t work' : sync.at ? ago(sync.at) : 'Not yet'}</Text>}
            </Row>
            <Row icon={['rectangle.portrait.and.arrow.right', 'logout']} label={leaving ? 'Signing out…' : 'Sign out'} danger last onPress={leaving ? undefined : askSignOut} />
          </Section>
        )}

        {/* Player defaults */}
        <Section title="Playback">
          <Row icon={['server.rack', 'dns']} label="Default server">
            <Seg options={['vidcloud', 'anixo']} labels={['VidCloud', 'Anixo']} value={prefs.server === 'anixo' ? 'anixo' : 'vidcloud'} onChange={(v) => setPref('server', v as 'anixo' | 'vidcloud')} />
          </Row>
          <Row icon={['captions.bubble', 'subtitles']} label="Default audio">
            <Seg options={['sub', 'dub']} labels={['SUB', 'DUB']} value={prefs.track} onChange={(v) => setPref('track', v as 'sub' | 'dub')} />
          </Row>
          <Row icon={['forward.end', 'skip_next']} label="Auto skip intro">
            <Toggle label="Auto skip intro" value={prefs.autoSkip} onChange={(v) => setPref('autoSkip', v)} />
          </Row>
          <Row icon={['play.square.stack', 'playlist_play']} label="Auto play next" last>
            <Toggle label="Auto play next" value={prefs.autoNext} onChange={(v) => setPref('autoNext', v)} />
          </Row>
        </Section>

        <Section title="Library">
          <Row icon={['books.vertical', 'video_library']} label="Open Library" onPress={() => router.navigate('/library')} />
          <Row icon={['clock.arrow.circlepath', 'history']} label="Watch history" onPress={() => router.push('/history')} />
          <Row icon={['arrow.down.circle', 'download_for_offline']} label="Downloads" onPress={() => router.push('/downloads')} />
          <Row
            icon={['trash', 'delete']}
            label="Clear watch history"
            danger
            last
            onPress={() => confirmAction('Clear watch history?', account?.provider === 'google' ? 'Everything you watched is removed from this phone, and the anime also from your MewTV account.' : 'Everything you watched is removed from this phone. Your saved titles stay.', 'Clear', clearHistory)}
          />
        </Section>

        <Section title="About">
          <Row icon={['arrow.down.circle', 'system_update']} label="Check for updates" onPress={checkUpdate}>
            {checking ? <ActivityIndicator size="small" color={colors.text} /> : <Text style={s.value}>v{version}</Text>}
          </Row>
          <Row icon={['globe', 'language']} label="Open MewTV website" onPress={() => Linking.openURL(ANIME_API_BASE)} />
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

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <View style={s.stat}>
      <Text style={s.statValue}>{value}</Text>
      <Text style={s.statLabel}>{label}</Text>
    </View>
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
      {children ?? (onPress && !danger ? <Icon ios="chevron.right" md="chevron_right" size={16} color={colors.muted} /> : null)}
    </Pressable>
  );
}

/** White when on, like every other selected control. */
function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  const web = Platform.OS === 'web' ? { activeThumbColor: '#000' } : undefined; // the web switch ignores thumbColor when on
  return <Switch accessibilityLabel={label} value={value} onValueChange={onChange} trackColor={{ true: '#fff', false: '#3f3f46' }} thumbColor={value ? '#000' : '#d4d4d8'} ios_backgroundColor="#3f3f46" {...web} />;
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
  profile: { alignItems: 'center', paddingTop: 8, gap: 8 },
  nameText: { marginTop: 4, fontSize: 24, fontWeight: '800', letterSpacing: -0.4, color: colors.text },
  nameInput: { minWidth: 220, marginTop: 4, textAlign: 'center', fontSize: 22, fontWeight: '800', color: colors.text, paddingVertical: 4 },
  via: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  viaText: { fontSize: 13.5, color: colors.textDim },
  expired: { fontSize: 14, lineHeight: 20, color: colors.textDim, textAlign: 'center' },
  stats: { flexDirection: 'row' },
  stat: { flex: 1, alignItems: 'center', gap: 2 },
  statValue: { fontSize: 20, fontWeight: '800', color: colors.text, fontVariant: ['tabular-nums'] },
  statLabel: { fontSize: 12, color: colors.muted },
  sectionTitle: { fontSize: 16, fontWeight: '800', letterSpacing: -0.2, color: colors.text },
  card: { borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.surface, borderWidth: hair, borderColor: colors.border },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 54, paddingHorizontal: 14, paddingVertical: 8 },
  rowBorder: { borderBottomWidth: hair, borderBottomColor: colors.border },
  rowIcon: { width: 30, height: 30, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.07)' },
  rowLabel: { flex: 1, fontSize: 14.5, fontWeight: '600' },
  value: { fontSize: 12.5, color: colors.muted, fontVariant: ['tabular-nums'] },
  seg: { flexDirection: 'row', padding: 2, borderRadius: 9, backgroundColor: 'rgba(255,255,255,0.05)', borderWidth: hair, borderColor: colors.border },
  segBtn: { paddingHorizontal: 11, paddingVertical: 6, borderRadius: 7 },
  segText: { fontSize: 12, fontWeight: '600', color: colors.muted },
  brand: { alignItems: 'center', marginTop: 8, marginBottom: -4 },
  footer: { textAlign: 'center', fontSize: 11, color: colors.muted },
});
