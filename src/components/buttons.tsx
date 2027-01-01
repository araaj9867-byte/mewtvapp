import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, type ViewStyle } from 'react-native';
import { colors, radius } from '@/theme';

/** White solid pill ("Watch Now") or frosted outline pill ("Details"). */
export function PillButton({
  label,
  icon,
  onPress,
  variant = 'solid',
  style,
  disabled,
}: {
  label: string;
  icon?: ReactNode;
  onPress: () => void;
  variant?: 'solid' | 'glass';
  style?: ViewStyle;
  disabled?: boolean;
}) {
  const solid = variant === 'solid';
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [s.base, solid ? s.solid : s.glass, pressed && { opacity: 0.85, transform: [{ scale: 0.98 }] }, disabled && { opacity: 0.4 }, style]}>
      {icon}
      <Text style={[s.label, { color: solid ? '#000' : colors.text }]}>{label}</Text>
    </Pressable>
  );
}

/** Small toggle chip used for tabs, genres, servers and SUB/DUB. `link`: opens a page instead of switching. */
export function ToggleChip({ label, active = false, onPress, disabled, link }: { label: string; active?: boolean; onPress: () => void; disabled?: boolean; link?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole={link ? 'link' : 'tab'}
      accessibilityState={link ? { disabled } : { selected: active, disabled }}
      hitSlop={6}
      style={({ pressed }) => [s.chip, active && s.chipActive, pressed && { opacity: 0.8 }, disabled && { opacity: 0.35 }]}>
      <Text style={[s.chipText, active && { color: '#000' }]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  base: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 46, paddingHorizontal: 20, borderRadius: radius.pill },
  solid: { backgroundColor: colors.text },
  glass: { backgroundColor: 'rgba(255,255,255,0.10)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.3)' },
  label: { fontSize: 15, fontWeight: '800' },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  chipActive: { backgroundColor: colors.text, borderColor: colors.text },
  chipText: { fontSize: 13, fontWeight: '700', color: colors.textDim },
});
