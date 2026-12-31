import { StyleSheet, Text, View } from 'react-native';
import Animated, { interpolate, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle, Ellipse, G, Path } from 'react-native-svg';
import { colors } from '@/theme';
import { PAW, TAIL_BOX as VB, TAIL_PATH, WHISKERS } from './tail-path';

/** Fredoka, loaded in the root layout; falls back to the system font until it is ready. */
export const BRAND_FONT = 'Fredoka_700Bold';

const CAP = 0.7; // Fredoka cap height ≈ 0.7 × font size; the art is drawn in cap units

/**
 * The MewTV wordmark: rounded Fredoka letters with a fluffy cat tail waving
 * out of the "V", plus whiskers and a paw print. `size` is the font size; the
 * art scales with it, and the fine details get bolder at small sizes so they
 * still read in a header. Pass `tail` (a Reanimated value,
 * 0 → 1) to sweep the tail on, as the launch intro does.
 */
export function Wordmark({ size = 21, color = colors.text, tail }: { size?: number; color?: string; tail?: SharedValue<number> }) {
  const unit = (size * CAP) / 100;
  const w = VB.w * unit;
  const h = VB.h * unit;
  // Whiskers and paw are tiny next to the tail; thicken them below ~34 pt.
  const fine = Math.min(1.8, Math.max(1, 34 / size));
  const art = (
    <Svg width={w} height={h} viewBox={`${VB.x} ${VB.y} ${VB.w} ${VB.h}`}>
      <Path d={TAIL_PATH} fill={color} />
      <Path d={WHISKERS} stroke={color} strokeWidth={2 * fine} strokeLinecap="round" />
      <G transform={`translate(${PAW.pad.cx} ${PAW.pad.cy - 8}) scale(${fine}) translate(${-PAW.pad.cx} ${-(PAW.pad.cy - 8)})`} fill={color}>
        <Ellipse {...PAW.pad} />
        {PAW.toes.map((t) => (
          <Circle key={t.cx} {...t} r={3.2} />
        ))}
      </G>
    </Svg>
  );
  return (
    <View style={s.row} accessibilityRole="text" accessibilityLabel="MewTV">
      <Text style={[s.text, { fontSize: size, lineHeight: Math.round(size * 1.18), letterSpacing: -size * 0.015, color }]} allowFontScaling={false}>
        MewTV
      </Text>
      {/* x = 0 of the art meets the right edge of the "V"; its baseline (y = 135)
          meets the text baseline, ~0.27 × size above the text box bottom. */}
      <View style={{ width: w, height: h, marginLeft: VB.x * unit - size * 0.06, marginBottom: size * 0.27 - (VB.y + VB.h - 135) * unit }}>
        {tail ? <Sweep progress={tail} width={w}>{art}</Sweep> : art}
      </View>
    </View>
  );
}

/** Reveals the tail from the "V" outwards. */
function Sweep({ progress, width, children }: { progress: SharedValue<number>; width: number; children: React.ReactNode }) {
  const style = useAnimatedStyle(() => ({ width: width * interpolate(progress.value, [0, 1], [0, 1], 'clamp') }));
  return <Animated.View style={[s.sweep, style]}>{children}</Animated.View>;
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-end' },
  text: { fontFamily: BRAND_FONT, includeFontPadding: false },
  sweep: { height: '100%', overflow: 'hidden' },
});
