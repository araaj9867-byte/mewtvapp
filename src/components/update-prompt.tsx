import * as Application from 'expo-application';
import Constants from 'expo-constants';
import { Image } from 'expo-image';
import { useNetworkState } from 'expo-network';
import { useEffect, useRef, useState } from 'react';
import { Linking, Modal, Platform, StyleSheet, Text, View } from 'react-native';
import { absolute, api } from '@/lib/api';
import type { AppVersion } from '@/lib/types';
import { colors, mono, radius, type } from '@/theme';
import { PillButton } from './buttons';

const currentVersion = Application.nativeApplicationVersion ?? Constants.expoConfig?.version ?? '1.0.0';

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
 * If a newer build exists, show "Update available" with a link to the APK.
 * If the installed build is older than minRequired, the popup can't be closed.
 */
export function UpdatePrompt() {
  const net = useNetworkState();
  const online = !!net.isConnected && net.isInternetReachable !== false;
  const checked = useRef(false);
  const [info, setInfo] = useState<AppVersion | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    // Allow previewing the modal in web via ?previewUpdate=1
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.location.search.includes('previewUpdate=1')) {
        setInfo({
          latest: '1.1.0',
          minRequired: '1.0.0',
          message: 'Movies & Anime switch, faster 1080p GoEmbed streaming, and subtitle fixes.',
          androidUrl: 'https://goembed.site/app/MewTV-latest.apk',
        });
      }
      return;
    }
    if (!online || checked.current) return;
    checked.current = true;
    api
      .version()
      .then((v) => {
        const url = Platform.OS === 'ios' ? v.iosUrl : v.androidUrl;
        if (url && compareVersions(v.latest, currentVersion) > 0) setInfo(v);
      })
      .catch(() => {
        checked.current = false; // try again on the next reconnect
      });
  }, [online]);

  if (!info) return null;
  const forced = compareVersions(info.minRequired, currentVersion) > 0;
  const url = Platform.OS === 'ios' ? info.iosUrl : info.androidUrl;
  const visible = forced || !dismissed;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={() => {
        if (!forced) setDismissed(true);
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

          {forced && (
            <Text style={s.forced}>
              Update to v{info.latest} to continue using MewTV.
            </Text>
          )}

          <View style={s.actions}>
            {!forced && (
              <PillButton
                label="Later"
                variant="glass"
                onPress={() => setDismissed(true)}
                style={{ flex: 1 }}
              />
            )}
            <PillButton
              label="Update Now"
              onPress={() => url && Linking.openURL(absolute(url))}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      </View>
    </Modal>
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
});
