import type { ReactNode } from 'react';
import { StyleSheet, Text, type ViewStyle } from 'react-native';
import { colors, radius } from '@/theme';
import { Tap } from './tap';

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
    <Tap
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      scale={0.97}
      style={[s.base, solid ? s.solid : s.glass, style]}>
      {icon}
      <Text style={[s.label, { color: solid ? '#000' : colors.text }, disabled && { opacity: 0.4 }]} numberOfLines={1} maxFontSizeMultiplier={1.25}>
        {label}
      </Text>
    </Tap>
  );
}

/** Small toggle chip used for tabs, genres, servers and SUB/DUB. `link`: opens a page instead of switching. */
export function ToggleChip({ label, active = false, onPress, disabled, link }: { label: string; active?: boolean; onPress: () => void; disabled?: boolean; link?: boolean }) {
  return (
    <Tap
      onPress={onPress}
      disabled={disabled}
      accessibilityRole={link ? 'link' : 'tab'}
      accessibilityState={link ? { disabled } : { selected: active, disabled }}
      hitSlop={6}
      style={[s.chip, active && s.chipActive]}>
      <Text style={[s.chipText, active && { color: '#000' }, disabled && { opacity: 0.35 }]} numberOfLines={1}>
        {label}
      </Text>
    </Tap>
  );
}

const s = StyleSheet.create({
  base: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 46, paddingHorizontal: 20, borderRadius: radius.pill },
  solid: { backgroundColor: colors.text },
  glass: { backgroundColor: 'rgba(255,255,255,0.10)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.3)' },
  label: { fontSize: 15, fontWeight: '600' },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  chipActive: { backgroundColor: colors.text, borderColor: colors.text },
  chipText: { fontSize: 13, fontWeight: '500', color: colors.textDim },
});
