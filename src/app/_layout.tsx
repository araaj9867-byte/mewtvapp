import { Fredoka_700Bold, useFonts } from '@expo-google-fonts/fredoka';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { DarkTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import { SafeAreaInsetsContext, useSafeAreaInsets } from 'react-native-safe-area-context';
import { BottomBar } from '@/components/bottom-bar';
import { Intro } from '@/components/intro';
import { UpdatePrompt } from '@/components/update-prompt';
import { useAutoSync } from '@/lib/sync';
import { colors } from '@/theme';

// Keep the native splash up until the intro's first frame (which matches it) is ready.
SplashScreen.preventAutoHideAsync().catch(() => undefined);
SplashScreen.setOptions({ duration: 0, fade: false });

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 5 * 60_000, gcTime: 30 * 60_000, retry: 1, refetchOnWindowFocus: false },
  },
});

const theme = {
  ...DarkTheme,
  colors: { ...DarkTheme.colors, background: colors.bg, card: colors.bg, primary: colors.text, border: colors.border, text: colors.text },
};

export default function RootLayout() {
  useAutoSync();
  // The wordmark's font. The native splash stays up until the intro starts,
  // and the intro waits for the font (or gives up on it if it fails).
  const [fontsLoaded, fontError] = useFonts({ Fredoka_700Bold });
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider value={theme}>
        <StatusBar style="light" />
        <View style={{ flex: 1, backgroundColor: colors.bg }}>
          <AboveBottomBar>
            <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg }, animation: 'ios_from_right', gestureEnabled: true }}>
              <Stack.Screen name="(tabs)" />
              {/* Fades in so the tapped card's artwork can fly into place. */}
              <Stack.Screen name="detail/[slug]" options={{ animation: 'fade', animationDuration: 280 }} />
              <Stack.Screen name="watch/[id]" />
              <Stack.Screen name="episodes/[slug]" />
              <Stack.Screen name="manga/[id]" />
              <Stack.Screen name="browse/[kind]/[key]" />
              <Stack.Screen name="history" />
              <Stack.Screen name="auth" options={{ animation: 'none' }} />
              <Stack.Screen name="account" options={{ animation: 'slide_from_bottom' }} />
            </Stack>
          </AboveBottomBar>
          <BottomBar />
        </View>
        <UpdatePrompt />
        {(fontsLoaded || !!fontError) && <Intro />}
      </ThemeProvider>
    </QueryClientProvider>
  );
}

/** Pages sit above the bottom bar, which already covers the home-indicator area. */
function AboveBottomBar({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1 }}>
      <SafeAreaInsetsContext.Provider value={{ ...insets, bottom: 0 }}>{children}</SafeAreaInsetsContext.Provider>
    </View>
  );
}
