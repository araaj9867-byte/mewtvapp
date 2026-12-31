import * as Application from 'expo-application';
import Constants from 'expo-constants';
import * as FileSystem from 'expo-file-system/legacy';
import { Image } from 'expo-image';
import * as IntentLauncher from 'expo-intent-launcher';
import { useEffect, useRef, useState } from 'react';
import { Linking, Modal, Platform, Pressable, StyleSheet, Text, View, AppState } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { absolute, api } from '@/lib/api';
import type { AppVersion } from '@/lib/types';
import { colors, mono, radius, type } from '@/theme';
import { BOTTOM_BAR_HEIGHT } from './bottom-bar';
import { PillButton } from './buttons';
import { Icon } from './icon';

const currentVersion = Application.nativeApplicationVersion || Constants.expoConfig?.version || '1.0.0';

/** -1 / 0 / 1 like a sort comparator, for "1.2.10" style versions. */
export function compareVersions(a: string, b: string) {
  const pa = a.split('.').map((n) => parseInt(n, 10) || 0);
  const pb = b.split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d) return d > 0 ? 1 : -1;
  }
  return 0;
}

/**
 * As soon as the phone is online, read /app/version.json from the server.
 * If a newer build exists, show "Update available" and download/install in-app on Android.
 * When dismissed via "Later", a compact jiggling badge stays on the bottom-right.
 */
export function UpdatePrompt() {
  const checked = useRef(false);
  const [info, setInfo] = useState<AppVersion | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.location.search.includes('previewUpdate=1')) {
        setInfo({
          latest: '1.0.3',
          minRequired: '1.0.0',
          message: 'Anime tab fixes, jiggling update pill, and in-app APK updater.',
          androidUrl: 'https://github.com/araaj9867-byte/mewtvapp/releases/latest/download/MewTV.apk',
        });
      }
      return;
    }

    const check = () => {
      if (checked.current) return;
      checked.current = true;
      api
        .version()
        .then((v) => {
          const url = Platform.OS === 'ios' ? v.iosUrl : v.androidUrl;
          if (url && compareVersions(v.latest, currentVersion) > 0) setInfo(v);
        })
        .catch(() => {
          checked.current = false;
        });
    };

    check();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') check();
    });
    return () => sub.remove();
  }, []);

  if (!info) return null;
  const forced = compareVersions(info.minRequired, currentVersion) > 0;
  const url = Platform.OS === 'ios' ? info.iosUrl : info.androidUrl;
  const visible = forced || !dismissed;

  const handleUpdate = async () => {
    if (!url || downloading) return;
    const targetUrl = absolute(url);
    if (Platform.OS !== 'android') {
      Linking.openURL(targetUrl).catch(() => {});
      return;
    }

    setDownloading(true);
    setProgress(0);
    setErr(null);
    try {
      const dest = `${FileSystem.cacheDirectory}MewTV-update.apk`;
      await FileSystem.deleteAsync(dest, { idempotent: true }).catch(() => {});

      const dl = FileSystem.createDownloadResumable(targetUrl, dest, {}, (dp) => {
        if (dp.totalBytesExpectedToWrite > 0) {
          setProgress(Math.min(1, dp.totalBytesWritten / dp.totalBytesExpectedToWrite));
        }
      });
      const res = await dl.downloadAsync();
      if (!res?.uri) throw new Error('Download failed');

      setProgress(1);
      const contentUri = await FileSystem.getContentUriAsync(res.uri);
      try {
        await IntentLauncher.startActivityAsync('android.intent.action.INSTALL_PACKAGE', {
          data: contentUri,
          flags: 1,
        });
      } catch {
        await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
          data: contentUri,
          type: 'application/vnd.android.package-archive',
          flags: 1,
        });
      }
    } catch {
      setErr('In-app install failed. Try again.');
    } finally {
      setDownloading(false);
    }
  };

  const pct = Math.round(progress * 100);

  if (!visible) {
    return <FloatingUpdatePill version={info.latest} onPress={() => setDismissed(false)} />;
  }

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={() => {
        if (!forced && !downloading) setDismissed(true);
      }}>
      <View style={s.scrim}>
        <View style={s.card}>
          <View style={s.topRow}>
            <View style={s.logoBox}>
              <Image source={require('@/assets/images/splash-icon.png')} style={s.logo} contentFit="contain" />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={type.h2}>{forced ? 'Update required' : 'Update available'}</Text>
              <Text style={s.ver}>
                v{currentVersion} → v{info.latest}
              </Text>
            </View>
          </View>

          {!!info.message && <Text style={s.msg}>{info.message}</Text>}

          {downloading && (
            <View style={s.progWrap}>
              <View style={s.progTrack}>
                <View style={[s.progFill, { width: `${pct}%` }]} />
              </View>
              <Text style={s.progTxt}>Downloading update… {pct}%</Text>
            </View>
          )}

          {!!err && <Text style={s.errTxt}>{err}</Text>}

          {forced && !downloading && (
            <Text style={s.forced}>
              Update to v{info.latest} to continue using MewTV.
            </Text>
          )}

          <View style={s.actions}>
            {!forced && !downloading && (
              <PillButton
                label="Later"
                variant="glass"
                onPress={() => setDismissed(true)}
                style={{ flex: 1 }}
              />
            )}
            <PillButton
              label={downloading ? `Downloading ${pct}%` : 'Update Now'}
              disabled={downloading}
              onPress={handleUpdate}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

/** Compact floating pill that gently jiggles on the bottom-right after "Later" is tapped. */
function FloatingUpdatePill({ version, onPress }: { version: string; onPress: () => void }) {
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();
  const tilt = useSharedValue(0);

  useEffect(() => {
    if (reduce) return;
    tilt.value = withRepeat(
      withSequence(
        withDelay(1800, withTiming(-4, { duration: 70 })),
        withTiming(4, { duration: 70 }),
        withTiming(-3, { duration: 65 }),
        withTiming(3, { duration: 65 }),
        withTiming(0, { duration: 70 }),
      ),
      -1,
      false,
    );
  }, [reduce, tilt]);

  const anim = useAnimatedStyle(() => ({
    transform: [{ rotate: `${tilt.value}deg` }],
  }));

  return (
    <Animated.View style={[s.floatWrap, { bottom: BOTTOM_BAR_HEIGHT + Math.max(insets.bottom, 6) + 12 }, anim]}>
      <Pressable
        onPress={onPress}
        style={({ pressed }) => [s.floatPill, pressed && { opacity: 0.85, transform: [{ scale: 0.96 }] }]}
        accessibilityRole="button"
        accessibilityLabel={`New update v${version} available`}>
        <Icon ios="arrow.down.circle.fill" md="system_update" size={14} color="#000" />
        <Text style={s.floatTxt}>Update v{version}</Text>
      </Pressable>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  scrim: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.82)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 340,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 20,
    gap: 16,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  logoBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logo: {
    width: 26,
    height: 26,
  },
  ver: {
    fontFamily: mono,
    fontSize: 12,
    fontWeight: '700',
    color: colors.muted,
  },
  msg: {
    fontSize: 13.5,
    lineHeight: 20,
    color: colors.textDim,
  },
  progWrap: {
    gap: 8,
  },
  progTrack: {
    height: 5,
    borderRadius: 3,
    backgroundColor: colors.cardHigh,
    overflow: 'hidden',
  },
  progFill: {
    height: '100%',
    backgroundColor: colors.text,
  },
  progTxt: {
    fontFamily: mono,
    fontSize: 11.5,
    color: colors.muted,
  },
  errTxt: {
    fontSize: 12.5,
    color: '#f87171',
  },
  forced: {
    fontSize: 12.5,
    lineHeight: 18,
    color: colors.muted,
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 2,
  },
  floatWrap: {
    position: 'absolute',
    right: 14,
    zIndex: 50,
  },
  floatPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.pill,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
    shadowColor: '#000',
    shadowOpacity: 0.45,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 6,
  },
  floatTxt: {
    fontSize: 12,
    fontWeight: '800',
    color: '#000000',
  },
});
