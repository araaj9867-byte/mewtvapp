import { SymbolView } from 'expo-symbols';
import type { ComponentProps } from 'react';
import type { ColorValue } from 'react-native';
import { colors } from '@/theme';

type Name = ComponentProps<typeof SymbolView>['name'];
type Sf = Extract<Name, string>;
type Md = NonNullable<Exclude<Name, string>['android']>;

/** One icon API for iOS (SF Symbols) and Android / web (Material Symbols). */
export function Icon({ ios, md, size = 20, color = colors.text }: { ios: Sf; md: Md; size?: number; color?: ColorValue }) {
  return <SymbolView name={{ ios, android: md, web: md }} size={size} tintColor={color} />;
}
