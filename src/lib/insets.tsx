import { createContext, useContext, type ReactNode } from 'react';
import { Platform, View } from 'react-native';
import { SafeAreaInsetsContext, useSafeAreaInsets } from 'react-native-safe-area-context';

/** Height of the floating tab bar. */
export const DOCK_HEIGHT = 62;

/** How far the tab bar floats above the screen's edge, given the phone's own bottom inset. */
export const dockBottom = (inset: number) => (Platform.OS === 'ios' ? Math.max(inset - 10, 12) : inset + 10);

const DeviceBottom = createContext(0);

/**
 * Pages run to the bottom edge, underneath the floating tab bar. Their own
 * bottom inset is 0 (the player counts on that); lists end with usePageBottom()
 * so the last item can be scrolled clear of the bar.
 */
export function PageInsets({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <DeviceBottom.Provider value={insets.bottom}>
      <View style={{ flex: 1 }}>
        <SafeAreaInsetsContext.Provider value={{ ...insets, bottom: 0 }}>{children}</SafeAreaInsetsContext.Provider>
      </View>
    </DeviceBottom.Provider>
  );
}

/** The phone's own bottom inset, for sheets that cover the tab bar. */
export const useDeviceBottom = () => useContext(DeviceBottom);

/** Space the tab bar takes at the bottom of a page. */
export const usePageBottom = () => dockBottom(useContext(DeviceBottom)) + DOCK_HEIGHT;
