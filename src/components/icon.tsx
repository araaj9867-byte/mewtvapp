import { SymbolView } from 'expo-symbols';
import type { ComponentProps } from 'react';
import { Platform, type ColorValue } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { colors } from '@/theme';

type Name = ComponentProps<typeof SymbolView>['name'];
type Sf = Extract<Name, string>;
type Md = NonNullable<Exclude<Name, string>['android']>;

/** Material Symbols only come outlined here; these need to be solid, as on iOS. */
const SOLID: Partial<Record<Md, string>> = {
  play_arrow: 'M8 5.6v12.8a1 1 0 0 0 1.53.85l10.2-6.4a1 1 0 0 0 0-1.7L9.53 4.75A1 1 0 0 0 8 5.6Z',
  pause: 'M7.2 5h2.1A1.2 1.2 0 0 1 10.5 6.2v11.6A1.2 1.2 0 0 1 9.3 19H7.2A1.2 1.2 0 0 1 6 17.8V6.2A1.2 1.2 0 0 1 7.2 5ZM14.7 5h2.1A1.2 1.2 0 0 1 18 6.2v11.6a1.2 1.2 0 0 1-1.2 1.2h-2.1a1.2 1.2 0 0 1-1.2-1.2V6.2A1.2 1.2 0 0 1 14.7 5Z',
  fast_forward: 'M4 6.6v10.8a.8.8 0 0 0 1.25.66L12.5 13v4.4a.8.8 0 0 0 1.25.66l7.9-5.4a.8.8 0 0 0 0-1.32l-7.9-5.4a.8.8 0 0 0-1.25.66V11L5.25 5.94A.8.8 0 0 0 4 6.6Z',
  fast_rewind: 'M20 6.6v10.8a.8.8 0 0 1-1.25.66L11.5 13v4.4a.8.8 0 0 1-1.25.66l-7.9-5.4a.8.8 0 0 1 0-1.32l7.9-5.4a.8.8 0 0 1 1.25.66V11l7.25-5.06A.8.8 0 0 1 20 6.6Z',
  star: 'M12 2.6l2.9 6.1 6.6.9-4.8 4.6 1.2 6.6L12 17.6l-5.9 3.2 1.2-6.6L2.5 9.6l6.6-.9L12 2.6Z',
};

/** One icon API for iOS (SF Symbols) and Android / web (Material Symbols). */
export function Icon({ ios, md, size = 20, color = colors.text }: { ios: Sf; md: Md; size?: number; color?: ColorValue }) {
  const solid = Platform.OS === 'ios' ? undefined : SOLID[md];
  if (solid)
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24">
        <Path d={solid} fill={color} />
      </Svg>
    );
  return <SymbolView name={{ ios, android: md, web: md }} size={size} tintColor={color} />;
}
