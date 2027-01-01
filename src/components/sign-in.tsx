import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AuthCancelled, signIn, type Provider } from '@/lib/auth';
import { colors, radius } from '@/theme';
import { AniListMark, GoogleMark } from './brand-marks';
import { Icon } from './icon';

/** Runs a sign-in and keeps what the buttons need to show. */
export function useSignIn(onDone?: () => void) {
  const [busy, setBusy] = useState<Provider | null>(null);
  const [error, setError] = useState<string | null>(null);
  const start = async (provider: Provider) => {
    if (busy) return;
    setBusy(provider);
    setError(null);
    try {
      await signIn(provider);
      onDone?.();
    } catch (e) {
      if (!(e instanceof AuthCancelled)) setError(e instanceof Error && !(e instanceof TypeError) ? e.message : 'Couldn’t reach the sign-in service. Check your internet and try again.');
    } finally {
      setBusy(null);
    }
  };
  return { busy, error, start };
}

/** The two ways to sign in, and the guest way around it. */
export function SignIn({ onGuest, onDone }: { onGuest: () => void; onDone?: () => void }) {
  const insets = useSafeAreaInsets();
  const { busy, error, start } = useSignIn(onDone);
  return (
    <ScrollView contentContainerStyle={[s.wrap, { paddingBottom: insets.bottom + 28 }]}>
      <View style={s.intro}>
        <Text style={s.title} accessibilityRole="header">
          Save your library
        </Text>
        <Text style={s.body}>Sign in so your lists are safe when you change phones, and the same everywhere you watch.</Text>
      </View>

      <View style={{ gap: 12 }}>
        <ProviderButton mark={<AniListMark size={24} />} label="Continue with AniList" hint="Syncs your anime and manga lists" busy={busy === 'anilist'} disabled={!!busy} onPress={() => start('anilist')} />
        <ProviderButton mark={<GoogleMark size={22} />} label="Continue with Google" hint="Syncs your anime and history" busy={busy === 'google'} disabled={!!busy} onPress={() => start('google')} />
        <ErrorNote text={error} />
        <Pressable onPress={onGuest} disabled={!!busy} style={({ pressed }) => [s.guest, pressed && { opacity: 0.7 }]} accessibilityRole="button">
          <Text style={s.guestText}>Continue as guest</Text>
        </Pressable>
      </View>

      <Text style={s.note}>You sign in on AniList’s or Google’s own page, so MewTV never sees your password. Movies, series and downloads stay on this phone.</Text>
    </ScrollView>
  );
}

export function ErrorNote({ text }: { text: string | null }) {
  if (!text) return null;
  return (
    <View style={s.error} accessibilityRole="alert">
      <Icon ios="exclamationmark.triangle.fill" md="error" size={18} color="#fca5a5" />
      <Text style={s.errorText}>{text}</Text>
    </View>
  );
}

function ProviderButton({ mark, label, hint, onPress, busy, disabled }: { mark: ReactNode; label: string; hint: string; onPress: () => void; busy: boolean; disabled: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [s.provider, pressed && { backgroundColor: colors.cardHigh }, disabled && !busy && { opacity: 0.5 }]}
      accessibilityRole="button"
      accessibilityLabel={`${label}. ${hint}`}
      accessibilityState={{ busy, disabled }}>
      <View style={s.mark}>{busy ? <ActivityIndicator color={colors.text} /> : mark}</View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={s.providerText}>{label}</Text>
        <Text style={s.hint}>{hint}</Text>
      </View>
      <Icon ios="chevron.right" md="chevron_right" size={18} color={colors.muted} />
    </Pressable>
  );
}

const s = StyleSheet.create({
  wrap: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 20, paddingTop: 12, gap: 28 },
  intro: { gap: 10 },
  title: { fontSize: 30, lineHeight: 35, fontWeight: '900', letterSpacing: -0.7, color: colors.text },
  body: { fontSize: 15, lineHeight: 22, color: colors.textDim },
  provider: {
    minHeight: 68,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 16,
    borderRadius: radius.lg,
    backgroundColor: colors.card,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.16)',
  },
  mark: { width: 28, alignItems: 'center' },
  providerText: { fontSize: 16, fontWeight: '700', color: colors.text },
  hint: { fontSize: 12.5, color: colors.muted },
  guest: { height: 52, alignItems: 'center', justifyContent: 'center', borderRadius: radius.lg },
  guestText: { fontSize: 15, fontWeight: '700', color: colors.text },
  error: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', padding: 14, borderRadius: radius.md, backgroundColor: 'rgba(239,68,68,0.12)' },
  errorText: { flex: 1, fontSize: 13.5, lineHeight: 19, color: '#fecaca' },
  note: { fontSize: 12.5, lineHeight: 18, color: colors.muted },
});
