import { useEffect, type ComponentProps } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { colors, radius, type } from '@/theme';
import { PillButton } from './buttons';
import { Icon } from './icon';

type IconPair = [ComponentProps<typeof Icon>['ios'], ComponentProps<typeof Icon>['md']];

export function Loading({ label }: { label?: string }) {
  return (
    <View style={s.fill}>
      <ActivityIndicator color={colors.text} />
      {!!label && <Text style={[type.small, { marginTop: 10 }]}>{label}</Text>}
    </View>
  );
}

/**
 * The one look for "nothing here": what is missing, why, and the way forward.
 * `fill` centers it in the free space; otherwise it sits in a list.
 */
export function EmptyState({
  icon,
  title,
  body,
  action,
  onAction,
  fill,
}: {
  icon: IconPair;
  title: string;
  body?: string;
  action?: string;
  onAction?: () => void;
  fill?: boolean;
}) {
  return (
    <View style={fill ? s.fill : s.inline}>
      <Icon ios={icon[0]} md={icon[1]} size={40} color={colors.faint} />
      <Text style={s.title} accessibilityRole="header">
        {title}
      </Text>
      {!!body && <Text style={s.body}>{body}</Text>}
      {!!action && !!onAction && <PillButton label={action} onPress={onAction} style={s.action} />}
    </View>
  );
}

export function ErrorState({ message, onRetry }: { message?: string; onRetry?: () => void }) {
  return (
    <EmptyState
      fill
      icon={['wifi.exclamationmark', 'cloud_off']}
      title="Couldn’t load this"
      body={message || 'Could not reach the server. Please check your internet and try again.'}
      action="Try again"
      onAction={onRetry}
    />
  );
}

/** Grey placeholder blocks while a screen loads; they breathe so it doesn't look stuck. */
export function Skeleton({ width, height, radius: r = radius.md }: { width: number | `${number}%`; height: number; radius?: number }) {
  const reduce = useReducedMotion();
  const o = useSharedValue(1);
  useEffect(() => {
    if (!reduce) o.value = withRepeat(withTiming(0.55, { duration: 850, easing: Easing.inOut(Easing.quad) }), -1, true);
  }, [reduce, o]);
  const breathe = useAnimatedStyle(() => ({ opacity: o.value }));
  return <Animated.View style={[{ width, height, borderRadius: r, backgroundColor: colors.card }, breathe]} />;
}

const s = StyleSheet.create({
  fill: { flex: 1, minHeight: 240, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32, paddingBottom: 48 },
  inline: { alignItems: 'center', paddingVertical: 56, paddingHorizontal: 24 },
  title: { marginTop: 14, fontSize: 18, fontWeight: '400', letterSpacing: -0.3, color: colors.text, textAlign: 'center' },
  body: { marginTop: 6, maxWidth: 300, fontSize: 14, lineHeight: 20, color: colors.muted, textAlign: 'center' },
  action: { marginTop: 20, height: 44 },
});
