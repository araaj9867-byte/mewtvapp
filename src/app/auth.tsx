import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect } from 'react';
import { View } from 'react-native';
import { Loading } from '@/components/states';
import { finishSignIn } from '@/lib/auth';
import { colors } from '@/theme';

/**
 * Where AniList and Google send the browser back (mewtv://auth). Usually the
 * sign-in screen is still waiting and gets the answer itself; Android also
 * opens this page, and it finishes the job if the app was closed meanwhile.
 */
export default function AuthReturn() {
  const url = Linking.useLinkingURL();
  useEffect(() => {
    if (WebBrowser.maybeCompleteAuthSession().type === 'success') return; // web: the window that opened this one goes on
    let live = true;
    const leave = () => {
      if (!live) return;
      if (router.canGoBack()) router.back();
      else router.replace('/library');
    };
    (url ? finishSignIn(url) : Promise.resolve()).catch(() => undefined).finally(leave);
    return () => {
      live = false;
    };
  }, [url]);
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Loading label="Signing you in…" />
    </View>
  );
}
