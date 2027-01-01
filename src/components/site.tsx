import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type TextStyle, type ViewStyle } from 'react-native';
import { colors } from '@/theme';
import { Icon } from './icon';
import { Wordmark } from './wordmark';

/** Website accent used for AutoSkip dots and countdowns. */
export const CYAN = '#22d3ee';
export const PANEL = 'rgba(9,9,11,0.92)'; // tailwind zinc-950/90

/** Full-screen artwork behind a page with the website's two scrims (BackgroundTrailer). */
export function PageBackdrop({ uri }: { uri: string | null | undefined }) {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {uri ? <Image source={uri} style={[StyleSheet.absoluteFill, { opacity: 0.85 }]} contentFit="cover" contentPosition="top" transition={250} /> : null}
      <LinearGradient
        colors={['rgba(0,0,0,0.92)', 'rgba(0,0,0,0.65)', 'rgba(0,0,0,0.15)']}
        locations={[0, 0.45, 1]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={StyleSheet.absoluteFill}
      />
      <LinearGradient colors={['rgba(0,0,0,0.28)', 'rgba(0,0,0,0.08)', 'rgba(0,0,0,0.78)', '#000']} locations={[0, 0.25, 0.68, 1]} style={StyleSheet.absoluteFill} />
    </View>
  );
}

export const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

/** Floating glass pill like the website header: back · logo · search. */
export function FloatingNav({ top }: { top: number }) {
  return (
    <View style={[s.navWrap, { top: top + 8 }]} pointerEvents="box-none">
      <View style={s.nav}>
        <Pressable onPress={goBack} hitSlop={8} style={s.navBtn} accessibilityRole="button" accessibilityLabel="Go back">
          <Icon ios="chevron.left" md="chevron_left" size={20} />
        </Pressable>
        <Pressable onPress={() => router.navigate('/')} hitSlop={8} style={s.navLogo} accessibilityRole="button" accessibilityLabel="MewTV home">
          <Image source={require('@/assets/images/splash-icon.png')} style={{ width: 26, height: 26 }} contentFit="contain" />
          <Wordmark size={15} />
        </Pressable>
        <Pressable onPress={() => router.navigate('/explore')} hitSlop={8} style={s.navBtn} accessibilityRole="button" accessibilityLabel="Search">
          <Icon ios="magnifyingglass" md="search" size={18} />
        </Pressable>
      </View>
    </View>
  );
}

/** Rounded-full dark badge (website detail header badges). */
export function Pill({ children, monoText, style, textStyle }: { children: ReactNode; monoText?: boolean; style?: ViewStyle; textStyle?: TextStyle }) {
  return (
    <View style={[s.pill, style]}>
      {typeof children === 'string' || typeof children === 'number' ? (
        <Text style={[s.pillText, monoText && { fontVariant: ['tabular-nums'] }, textStyle]}>{children}</Text>
      ) : (
        children
      )}
    </View>
  );
}

/** Glass button (website "Watch Now" / "Add to Watchlist" / "Back to Catalog"). */
export function GlassButton({
  label,
  icon,
  onPress,
  strong,
  style,
}: {
  label: string;
  icon?: ReactNode;
  onPress: () => void;
  strong?: boolean;
  style?: ViewStyle;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [s.glassBtn, strong ? s.glassStrong : s.glassSoft, pressed && { transform: [{ scale: 0.98 }], backgroundColor: 'rgba(255,255,255,0.22)' }, style]}>
      {icon}
      <Text style={[s.glassText, !strong && { fontWeight: '500', color: 'rgba(255,255,255,0.9)' }]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

/** 3-line clamp with a "Read more" toggle (ExpandableOverview). */
export function ExpandableText({ text, lines = 3, style, minLength = 140 }: { text: string; lines?: number; style?: TextStyle; minLength?: number }) {
  const [open, setOpen] = useState(false);
  const long = text.length > minLength;
  return (
    <View style={{ gap: 6 }}>
      <Text style={[s.body, style]} numberOfLines={open || !long ? undefined : lines}>
        {text}
      </Text>
      {long && (
        <Pressable onPress={() => setOpen((v) => !v)} hitSlop={8} style={s.more} accessibilityRole="button">
          <Text style={s.moreText}>{open ? 'Show less' : 'Read more'}</Text>
          <Icon ios={open ? 'chevron.up' : 'chevron.down'} md={open ? 'expand_less' : 'expand_more'} size={14} color={colors.text} />
        </Pressable>
      )}
    </View>
  );
}

/** Website card shell: zinc-950/90 panel with a white/10 border. */
export function Panel({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return (
    <View style={[s.panel, style]}>
      <LinearGradient colors={['transparent', 'rgba(255,255,255,0.2)', 'transparent']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={s.rim} />
      {children}
    </View>
  );
}

const s = StyleSheet.create({
  navWrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center', zIndex: 20 },
  nav: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    padding: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(0,0,0,0.72)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.14)',
  },
  navBtn: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  navLogo: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, height: 36 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(0,0,0,0.75)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.15)',
  },
  pillText: { fontSize: 12, fontWeight: '600', color: 'rgba(255,255,255,0.92)' },
  glassBtn: { height: 46, borderRadius: 999, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 14, borderWidth: 1 },
  glassStrong: { backgroundColor: 'rgba(255,255,255,0.14)', borderColor: 'rgba(255,255,255,0.25)' },
  glassSoft: { backgroundColor: 'rgba(255,255,255,0.06)', borderColor: 'rgba(255,255,255,0.15)' },
  glassText: { color: colors.text, fontSize: 14.5, fontWeight: '600', flexShrink: 1 },
  body: { fontSize: 14.5, lineHeight: 23, color: 'rgba(229,231,235,0.92)' },
  more: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start' },
  moreText: { fontSize: 12.5, fontWeight: '700', color: colors.text },
  panel: { borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.12)', backgroundColor: PANEL, padding: 12, overflow: 'hidden' },
  rim: { position: 'absolute', top: 0, left: 24, right: 24, height: 1 },
});
