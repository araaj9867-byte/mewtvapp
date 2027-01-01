import { Platform } from 'react-native';

/** MewTV look: pure black and white, the same tokens as the website. */
export const colors = {
  bg: '#000000',
  surface: '#0c0c0e',
  card: '#18181b',
  cardHigh: '#232327',
  border: 'rgba(255,255,255,0.10)',
  borderStrong: 'rgba(255,255,255,0.28)',
  text: '#ffffff',
  textDim: 'rgba(255,255,255,0.72)',
  muted: '#9ca3af',
  faint: 'rgba(255,255,255,0.35)',
  chipBg: 'rgba(0,0,0,0.78)',
  star: '#ffffff',
};

export const radius = { sm: 6, md: 12, lg: 16, xl: 22, pill: 999 };
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };

/** One rhythm for every screen: side margin, space between cards, space above a section. */
export const layout = { gutter: 16, gap: 14, grid: 10, section: 40 };

export const mono = Platform.select({
  ios: 'Menlo',
  android: 'monospace',
  default: 'ui-monospace, SFMono-Regular, Menlo, monospace',
});

export const type = {
  hero: { fontSize: 30, fontWeight: '600' as const, letterSpacing: -0.6, color: colors.text },
  h1: { fontSize: 26, fontWeight: '400' as const, letterSpacing: -0.5, color: colors.text },
  h2: { fontSize: 19, fontWeight: '400' as const, letterSpacing: -0.2, color: colors.text },
  title: { fontSize: 14, fontWeight: '500' as const, color: colors.text },
  body: { fontSize: 14, lineHeight: 21, color: colors.textDim },
  small: { fontSize: 12, color: colors.muted },
  tiny: { fontSize: 10.5, color: colors.muted },
  chip: { fontSize: 9.5, fontWeight: '500' as const, letterSpacing: 0.6, fontFamily: mono, color: '#e5e5e5' },
};
