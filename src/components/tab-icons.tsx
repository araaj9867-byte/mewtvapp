import Svg, { Path } from 'react-native-svg';

/**
 * The tab bar's own icons: one set, drawn on the same 24-unit grid with the
 * same line weight, each with a solid twin for the active tab.
 */
const ICONS = {
  home: {
    line: 'M3.8 10.4 12 3.9l8.2 6.5v8a2 2 0 0 1-2 2H5.8a2 2 0 0 1-2-2ZM9.6 20.2v-4.6a1.4 1.4 0 0 1 1.4-1.4h2a1.4 1.4 0 0 1 1.4 1.4v4.6',
    solid: 'M11.1 3.2a1.5 1.5 0 0 1 1.8 0l7.4 5.9c.5.4.8 1 .8 1.6v7.5a3 3 0 0 1-3 3h-3v-5a2 2 0 0 0-2-2h-2.2a2 2 0 0 0-2 2v5h-3a3 3 0 0 1-3-3v-7.5c0-.6.3-1.2.8-1.6Z',
  },
  tv: {
    line: 'M5.6 7.2h12.8a2.2 2.2 0 0 1 2.2 2.2v8.2a2.2 2.2 0 0 1-2.2 2.2H5.6a2.2 2.2 0 0 1-2.2-2.2V9.4a2.2 2.2 0 0 1 2.2-2.2ZM8.2 3.6 12 7.1l3.8-3.5',
    solid: 'M8.8 2.9 12 5.9l3.2-3a.9.9 0 0 1 1.2 1.3l-2.2 2.1h4.2a3.1 3.1 0 0 1 3.1 3.1v8.2a3.1 3.1 0 0 1-3.1 3.1H5.6a3.1 3.1 0 0 1-3.1-3.1V9.4a3.1 3.1 0 0 1 3.1-3.1h4.2L7.6 4.2a.9.9 0 0 1 1.2-1.3Z',
  },
  play: {
    line: 'M6 4.6h12a2.6 2.6 0 0 1 2.6 2.6v9.6a2.6 2.6 0 0 1-2.6 2.6H6a2.6 2.6 0 0 1-2.6-2.6V7.2A2.6 2.6 0 0 1 6 4.6ZM10.2 9v6l5-3Z',
    solid: 'M6 3.7h12a3.5 3.5 0 0 1 3.5 3.5v9.6a3.5 3.5 0 0 1-3.5 3.5H6a3.5 3.5 0 0 1-3.5-3.5V7.2A3.5 3.5 0 0 1 6 3.7Zm3.7 4.6v7.4c0 .5.5.8.9.5l6-3.7a.6.6 0 0 0 0-1l-6-3.7a.6.6 0 0 0-.9.5Z',
  },
  book: {
    line: 'M12 6.9C10.2 5.5 7.4 4.9 3.6 5v13.2c3.8-.1 6.6.5 8.4 1.9 1.8-1.4 4.6-2 8.4-1.9V5c-3.8-.1-6.6.5-8.4 1.9ZM12 6.9v13.2',
    solid: 'M11.1 6.2C9.1 4.8 6.9 4.1 3.6 4.1a.9.9 0 0 0-.9.9v13.2c0 .5.4.9.9.9 3.3 0 5.5.5 7.5 1.7ZM12.9 6.2c2-1.4 4.2-2.1 7.5-2.1.5 0 .9.4.9.9v13.2c0 .5-.4.9-.9.9-3.3 0-5.5.5-7.5 1.7Z',
  },
  search: {
    line: 'M10.8 4.1a6.7 6.7 0 1 1 0 13.4 6.7 6.7 0 0 1 0-13.4ZM15.6 15.6l4.7 4.7',
    solid: 'M10.8 2.9a7.9 7.9 0 0 1 6.3 12.6l3.9 3.9a1.35 1.35 0 0 1-1.9 1.9l-3.9-3.9A7.9 7.9 0 1 1 10.8 2.9Zm0 3a4.9 4.9 0 1 0 0 9.8 4.9 4.9 0 0 0 0-9.8Z',
  },
  calendar: {
    line: 'M6 5.3h12a2.2 2.2 0 0 1 2.2 2.2v10.7a2.2 2.2 0 0 1-2.2 2.2H6a2.2 2.2 0 0 1-2.2-2.2V7.5A2.2 2.2 0 0 1 6 5.3ZM3.8 10h16.4M8.2 3.3v3.6M15.8 3.3v3.6',
    solid: 'M8.2 2.4a.9.9 0 0 1 .9.9v1.1h5.8V3.3a.9.9 0 0 1 1.8 0v1.1H18a3.1 3.1 0 0 1 3.1 3.1v1.6H2.9V7.5A3.1 3.1 0 0 1 6 4.4h1.3V3.3a.9.9 0 0 1 .9-.9ZM2.9 10.9h18.2v7.3a3.1 3.1 0 0 1-3.1 3.1H6a3.1 3.1 0 0 1-3.1-3.1Z',
  },
  library: {
    line: 'M6 9h12a2.2 2.2 0 0 1 2.2 2.2v7a2.2 2.2 0 0 1-2.2 2.2H6a2.2 2.2 0 0 1-2.2-2.2v-7A2.2 2.2 0 0 1 6 9ZM6 6.2h12M8.4 3.5h7.2',
    solid: 'M6 8.1h12a3.1 3.1 0 0 1 3.1 3.1v7a3.1 3.1 0 0 1-3.1 3.1H6a3.1 3.1 0 0 1-3.1-3.1v-7A3.1 3.1 0 0 1 6 8.1ZM6 5.3h12a.9.9 0 0 1 0 1.8H6a.9.9 0 0 1 0-1.8ZM8.4 2.6h7.2a.9.9 0 0 1 0 1.8H8.4a.9.9 0 0 1 0-1.8Z',
  },
} as const;

export type TabIconName = keyof typeof ICONS;

export function TabIcon({ name, solid, size = 23, color }: { name: TabIconName; solid?: boolean; size?: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {solid ? <Path d={ICONS[name].solid} fill={color} fillRule="evenodd" /> : <Path d={ICONS[name].line} fill="none" stroke={color} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" />}
    </Svg>
  );
}
