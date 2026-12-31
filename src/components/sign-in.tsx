import { Image } from 'expo-image';
import { useState, type ReactNode } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { API_BASE } from '@/lib/api';
import { AuthCancelled, AuthSetupError, signInAniList, signInMal, signInWebsite, type Provider } from '@/lib/auth';
import { colors, radius } from '@/theme';
import { Icon } from './icon';

const ANILIST_BG = '#152232';
const ANILIST_BLUE = '#02a9ff';
const MAL_BLUE = '#2e51a2';

/** Small brand tiles drawn in code (no logo images bundled). */
export function AniListTile({ size }: { size: number }) {
  return (
    <View style={[s.tile, { width: size, height: size, borderRadius: size * 0.24, backgroundColor: ANILIST_BG }]}>
      <Text style={{ fontSize: size * 0.5, fontWeight: '900', color: '#fff', letterSpacing: -size * 0.03 }}>
        A<Text style={{ color: ANILIST_BLUE }}>L</Text>
      </Text>
    </View>
  );
}

export function MalTile({ size }: { size: number }) {
  return (
    <View style={[s.tile, { width: size, height: size, borderRadius: size * 0.24, backgroundColor: MAL_BLUE }]}>
      <Text style={{ fontSize: size * 0.3, fontWeight: '900', color: '#fff', letterSpacing: -size * 0.01 }}>MAL</Text>
    </View>
  );
}

function MewTile({ size }: { size: number }) {
  return (
    <View style={[s.tile, { width: size, height: size, borderRadius: size * 0.24, backgroundColor: '#0c0c0e', borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)' }]}>
      <Image source={require('@/assets/images/splash-icon.png')} style={{ width: size * 0.6, height: size * 0.6 }} contentFit="contain" />
    </View>
  );
}

/**
 * Shown when nobody is signed in and the account button is tapped:
 * AniList / MyAnimeList (official sign-in page) or a MewTV website account.
 */
export function SignIn({ onGuest }: { onGuest: () => void }) {
  const insets = useSafeAreaInsets();
  const [busy, setBusy] = useState<Provider | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');

  const run = async (provider: Provider, fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(provider);
    setError(null);
    try {
      await fn();
    } catch (e) {
      if (!(e instanceof AuthCancelled)) setError(e instanceof AuthSetupError || e instanceof Error ? e.message : 'Sign-in nahi ho paaya. Dobara try karo.');
    } finally {
      setBusy(null);
    }
  };

  const submit = () => {
    if (!identifier.trim() || !password) return setError('Email/username aur password dono daalo.');
    void run('mewtv', () => signInWebsite(identifier, password));
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={[s.wrap, { paddingBottom: insets.bottom + 32 }]} keyboardShouldPersistTaps="handled">
        <View style={s.tiles}>
          <AniListTile size={76} />
          <MalTile size={76} />
          <MewTile size={76} />
        </View>
        <Text style={s.title}>Sign in to sync</Text>
        <Text style={s.body}>
          Connect AniList or MyAnimeList to track your progress and manage your lists, or use your MewTV website account. One sign-in covers both anime and manga.
        </Text>

        <View style={{ alignSelf: 'stretch', gap: 12, marginTop: 8 }}>
          <ProviderButton icon={<AniListTile size={24} />} label="Continue with AniList" busy={busy === 'anilist'} onPress={() => run('anilist', signInAniList)} />
          <ProviderButton icon={<MalTile size={24} />} label="Continue with MyAnimeList" busy={busy === 'mal'} onPress={() => run('mal', signInMal)} />

          <View style={s.orRow}>
            <View style={s.line} />
            <Text style={s.or}>or use your MewTV account</Text>
            <View style={s.line} />
          </View>

          {!showForm ? (
            <ProviderButton icon={<MewTile size={24} />} label="Login with MewTV account" onPress={() => setShowForm(true)} />
          ) : (
            <View style={s.form}>
              <Field icon={['person', 'person_outline']}>
                <TextInput
                  value={identifier}
                  onChangeText={setIdentifier}
                  placeholder="Email or username"
                  placeholderTextColor={colors.muted}
                  style={s.input}
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="username"
                  textContentType="username"
                  returnKeyType="next"
                  autoFocus
                />
              </Field>
              <Field icon={['lock', 'lock_outline']}>
                <TextInput
                  value={password}
                  onChangeText={setPassword}
                  placeholder="Password"
                  placeholderTextColor={colors.muted}
                  style={s.input}
                  secureTextEntry
                  autoComplete="current-password"
                  textContentType="password"
                  returnKeyType="go"
                  onSubmitEditing={submit}
                />
              </Field>
              <Pressable onPress={submit} disabled={!!busy} style={({ pressed }) => [s.primary, (pressed || !!busy) && { opacity: 0.85 }]} accessibilityRole="button">
                {busy === 'mewtv' ? <ActivityIndicator color="#000" /> : <Text style={s.primaryText}>Sign in</Text>}
              </Pressable>
            </View>
          )}

          <ProviderButton
            icon={<Icon ios="globe" md="language" size={20} />}
            label="Login through website"
            trailing={<Icon ios="arrow.up.right" md="open_in_new" size={16} color={colors.muted} />}
            onPress={() => Linking.openURL(`${API_BASE}/login`)}
          />
        </View>

        {!!error && (
          <View style={s.error}>
            <Icon ios="exclamationmark.triangle.fill" md="error" size={16} color="#fca5a5" />
            <Text style={s.errorText}>{error}</Text>
          </View>
        )}

        <Pressable onPress={() => Linking.openURL(`${API_BASE}/register`)} hitSlop={8} accessibilityRole="link">
          <Text style={s.link}>
            New to MewTV? <Text style={{ color: colors.text, fontWeight: '700' }}>Create an account</Text>
          </Text>
        </Pressable>

        <Text style={s.note}>
          You sign in on the official AniList or MyAnimeList page inside the app. MewTV receives a sign-in code, not your password.
        </Text>

        <Pressable onPress={onGuest} hitSlop={8} style={s.guest} accessibilityRole="button">
          <Text style={s.guestText}>Continue as guest</Text>
          <Icon ios="chevron.right" md="chevron_right" size={14} color={colors.muted} />
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function ProviderButton({ icon, label, onPress, busy, trailing }: { icon: ReactNode; label: string; onPress: () => void; busy?: boolean; trailing?: ReactNode }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [s.provider, pressed && { backgroundColor: 'rgba(255,255,255,0.06)' }]} accessibilityRole="button" accessibilityLabel={label}>
      {busy ? <ActivityIndicator color={colors.text} /> : icon}
      <Text style={s.providerText}>{label}</Text>
      {trailing}
    </Pressable>
  );
}

function Field({ icon, children }: { icon: [Parameters<typeof Icon>[0]['ios'], Parameters<typeof Icon>[0]['md']]; children: ReactNode }) {
  return (
    <View style={s.field}>
      <Icon ios={icon[0]} md={icon[1]} size={18} color={colors.muted} />
      {children}
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { alignItems: 'center', paddingHorizontal: 22, paddingTop: 28, gap: 14 },
  tiles: { flexDirection: 'row', gap: 14, marginBottom: 8 },
  tile: { alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 32, fontWeight: '800', letterSpacing: -0.8, color: colors.text, textAlign: 'center' },
  body: { fontSize: 15.5, lineHeight: 23, color: colors.muted, textAlign: 'center' },
  provider: {
    minHeight: 58,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    paddingHorizontal: 18,
    borderRadius: radius.md,
    backgroundColor: 'rgba(255,255,255,0.02)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
  },
  providerText: { fontSize: 16.5, fontWeight: '600', color: colors.text },
  orRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 4 },
  line: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255,255,255,0.18)' },
  or: { fontSize: 12, color: colors.muted },
  form: { gap: 10 },
  field: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
  },
  input: { flex: 1, height: '100%', fontSize: 15.5, color: colors.text },
  primary: { height: 52, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.text },
  primaryText: { fontSize: 16, fontWeight: '800', color: '#000' },
  error: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    gap: 8,
    alignItems: 'flex-start',
    padding: 12,
    borderRadius: radius.md,
    backgroundColor: 'rgba(239,68,68,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(239,68,68,0.3)',
  },
  errorText: { flex: 1, fontSize: 13, lineHeight: 18, color: '#fecaca' },
  link: { fontSize: 13.5, color: colors.muted, marginTop: 4 },
  note: { fontSize: 13, lineHeight: 19, color: 'rgba(156,163,175,0.85)', textAlign: 'center', marginTop: 4 },
  guest: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 8 },
  guestText: { fontSize: 14, fontWeight: '600', color: colors.muted },
});
