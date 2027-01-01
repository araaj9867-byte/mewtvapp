import { TabList, TabSlot, TabTrigger, Tabs, type TabsDescriptor } from 'expo-router/ui';
import { useEffect, type ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { Screen } from 'react-native-screens';
import { colors } from '@/theme';

/**
 * Anime · Manga · Browse (/explore) · Schedule · Library. The visible bar is
 * <BottomBar /> in the root layout so it also shows on detail, watch and the
 * other pushed pages; this navigator only keeps each tab's screen alive.
 * Switching tabs fades the new screen in with a small rise instead of a cut.
 */
export default function TabsLayout() {
  return (
    <Tabs style={{ flex: 1, backgroundColor: colors.bg }}>
      <TabSlot style={{ flex: 1 }} renderFn={renderTab} />
      <TabList style={{ display: 'none' }}>
        <TabTrigger name="index" href="/" />
        <TabTrigger name="manga" href="/manga" />
        <TabTrigger name="explore" href="/explore" />
        <TabTrigger name="schedule" href="/schedule" />
        <TabTrigger name="library" href="/library" />
      </TabList>
    </Tabs>
  );
}

// Same as expo-router's default tab slot render, with the screen wrapped in <TabFade>.
function renderTab(descriptor: TabsDescriptor, { isFocused, loaded, detachInactiveScreens }: { isFocused: boolean; loaded: boolean; detachInactiveScreens: boolean }) {
  const { lazy = true, unmountOnBlur } = descriptor.options as { lazy?: boolean; unmountOnBlur?: boolean };
  if (unmountOnBlur && !isFocused) return null;
  if (lazy && !loaded && !isFocused) return null;
  return (
    <Screen
      key={descriptor.route.key}
      enabled={detachInactiveScreens}
      activityState={isFocused ? 2 : 0}
      freezeOnBlur
      style={[s.screen, isFocused ? s.focused : s.unfocused]}>
      <TabFade focused={isFocused}>{descriptor.render()}</TabFade>
    </Screen>
  );
}

function TabFade({ focused, children }: { focused: boolean; children: ReactNode }) {
  const reduce = useReducedMotion();
  const p = useSharedValue(1);
  useEffect(() => {
    if (!focused || reduce) return;
    p.value = 0.6;
    p.value = withTiming(1, { duration: 140, easing: Easing.out(Easing.quad) });
  }, [focused, reduce, p]);
  const style = useAnimatedStyle(() => ({ opacity: p.value }));
  return <Animated.View style={[s.fill, style]}>{children}</Animated.View>;
}

const s = StyleSheet.create({
  screen: { flex: 1, position: 'relative', height: '100%' },
  focused: { zIndex: 1, display: 'flex', flexShrink: 0, flexGrow: 1 },
  unfocused: { zIndex: -1, display: 'none', flexShrink: 1, flexGrow: 0 },
  fill: { flex: 1 },
});
