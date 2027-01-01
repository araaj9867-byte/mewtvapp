import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius, type } from '@/theme';

export function Loading({ label }: { label?: string }) {
  return (
    <View style={s.center}>
      <ActivityIndicator color={colors.text} />
      {!!label && <Text style={[type.small, { marginTop: 10 }]}>{label}</Text>}
    </View>
  );
}

export function ErrorState({ message, onRetry }: { message?: string; onRetry?: () => void }) {
  return (
    <View style={s.center}>
      <Text style={type.h2}>Something went wrong</Text>
      <Text style={[type.small, { marginTop: 6, textAlign: 'center', maxWidth: 280 }]}>
        {message || 'Could not reach the server. Please check your internet and try again.'}
      </Text>
      {onRetry && (
        <Pressable onPress={onRetry} style={({ pressed }) => [s.btn, pressed && { opacity: 0.8 }]} accessibilityRole="button">
          <Text style={s.btnText}>Retry</Text>
        </Pressable>
      )}
    </View>
  );
}

/** Grey placeholder blocks while a screen loads. */
export function Skeleton({ width, height, radius: r = radius.lg }: { width: number | `${number}%`; height: number; radius?: number }) {
  return <View style={{ width, height, borderRadius: r, backgroundColor: colors.card }} />;
}

const s = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: colors.bg, minHeight: 240 },
  btn: { marginTop: 16, paddingHorizontal: 22, paddingVertical: 10, borderRadius: radius.pill, backgroundColor: colors.text },
  btnText: { color: '#000', fontWeight: '800', fontSize: 14 },
});
