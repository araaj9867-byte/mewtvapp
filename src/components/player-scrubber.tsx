import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Platform, StyleSheet, Text, View, type GestureResponderEvent } from 'react-native';
import { createSignal, useSignal, type Signal } from '@/lib/signal';
import { formatClock } from '@/lib/vtt';
import { colors } from '@/theme';
import { NATIVE } from './fade';

const BUBBLE = 64;

/** Where the video is. Changes four times a second, so it is not React state. */
export type Playhead = { time: number; buffered: number; /** Where a swipe over the picture would land. */ swipe: number };

/** In a browser, stop the page from scrolling or selecting under the finger. */
export const NO_BROWSER_PAN = Platform.OS === 'web' ? ({ touchAction: 'none', userSelect: 'none' } as object) : null;

type Props = {
  head: Signal<Playhead>;
  duration: number;
  /** False while the controls are hidden: nothing is updated then. */
  active: boolean;
  onSeek: (t: number) => void;
  onScrubbing: (on: boolean) => void;
};

/** Time, seek bar, time left. */
export function Timeline(props: Props) {
  const { head, duration, active } = props;
  const now = useSignal(head, (h) => Math.floor(h.time), active);
  return (
    <View style={s.timeline}>
      <Text style={s.time}>{formatClock(now)}</Text>
      <Scrubber {...props} now={now} />
      <Text style={[s.time, { textAlign: 'right', color: colors.textDim }]}>{duration > 0 ? `-${formatClock(Math.max(0, duration - now))}` : '0:00'}</Text>
    </View>
  );
}

/** Finger-sized touch area: tap or drag, with the time above the finger. The bar moves without drawing anything again. */
function Scrubber({ head, duration, active, now, onSeek, onScrubbing }: Props & { now: number }) {
  const [width, setWidth] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [finger] = useState(() => createSignal(0)); // the time under the finger
  const left = useRef(0);
  const [x] = useState(() => new Animated.Value(0));
  const [ahead] = useState(() => new Animated.Value(0));
  const [grip] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!active || dragging || !width || !duration) return;
    let last: number | null = null;
    const put = () => {
      const { time, buffered } = head.get();
      const px = Math.min(1, Math.max(0, time / duration)) * width;
      // Normal playback moves less than a pixel; a skip glides to its new place.
      if (last === null || Math.abs(px - last) < 1) x.setValue(px);
      else Animated.timing(x, { toValue: px, duration: 180, easing: Easing.out(Easing.quad), useNativeDriver: NATIVE }).start();
      last = px;
      ahead.setValue(Math.min(1, Math.max(0, buffered / duration)) * width);
    };
    put();
    return head.subscribe(put);
  }, [active, dragging, width, duration, head, x, ahead]);

  useEffect(() => {
    Animated.timing(grip, { toValue: dragging ? 1 : 0, duration: 130, easing: Easing.out(Easing.quad), useNativeDriver: NATIVE }).start();
  }, [dragging, grip]);

  const timeAt = (e: GestureResponderEvent) => Math.min(1, Math.max(0, (e.nativeEvent.pageX - left.current) / Math.max(1, width))) * duration;
  const follow = (e: GestureResponderEvent) => {
    const t = timeAt(e);
    x.setValue((t / duration) * width);
    finger.set(t);
  };
  const end = () => {
    setDragging(false);
    onScrubbing(false);
  };

  // Made once per width, so the phone keeps the same animation running.
  const move = useMemo(() => {
    const bar = (v: Animated.Value) => ({ width, transform: [{ translateX: Animated.subtract(v, width) }] });
    return {
      done: bar(x),
      ahead: bar(ahead),
      bubble: { transform: [{ translateX: width > BUBBLE ? x.interpolate({ inputRange: [BUBBLE / 2, width - BUBBLE / 2], outputRange: [0, width - BUBBLE], extrapolate: 'clamp' }) : 0 }] },
    };
  }, [x, ahead, width]);

  return (
    <View
      style={[s.touch, NO_BROWSER_PAN]}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      onStartShouldSetResponder={() => duration > 0}
      onResponderTerminationRequest={() => false}
      onResponderGrant={(e) => {
        left.current = e.nativeEvent.pageX - e.nativeEvent.locationX;
        follow(e);
        setDragging(true);
        onScrubbing(true);
      }}
      onResponderMove={follow}
      onResponderRelease={(e) => {
        onSeek(timeAt(e));
        end();
      }}
      onResponderTerminate={end}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel="Timeline"
      accessibilityValue={{ text: `${formatClock(now)} of ${formatClock(duration)}` }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => onSeek(now + (e.nativeEvent.actionName === 'increment' ? 10 : -10))}>
      <Animated.View pointerEvents="none" style={[s.track, { transform: [{ scaleY: grip.interpolate({ inputRange: [0, 1], outputRange: [1, 1.75] }) }] }]}>
        <Animated.View style={[s.ahead, move.ahead]} />
        <Animated.View style={[s.done, move.done]} />
      </Animated.View>
      <Animated.View pointerEvents="none" style={[s.knobSpot, { transform: [{ translateX: x }] }]}>
        <Animated.View style={[s.knob, { transform: [{ scale: grip.interpolate({ inputRange: [0, 1], outputRange: [1, 1.45] }) }] }]} />
      </Animated.View>
      <Animated.View pointerEvents="none" style={[s.bubbleSpot, move.bubble]}>
        {dragging && (
          <View style={s.bubble}>
            <FingerTime at={finger} />
          </View>
        )}
      </Animated.View>
    </View>
  );
}

function FingerTime({ at }: { at: Signal<number> }) {
  return <Text style={s.bubbleText}>{formatClock(useSignal(at, Math.floor))}</Text>;
}

const s = StyleSheet.create({
  timeline: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 8 },
  time: { minWidth: 42, fontSize: 12.5, fontWeight: '600', color: '#fff', fontVariant: ['tabular-nums'] },
  touch: { flex: 1, height: 40, justifyContent: 'center' },
  track: { height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.22)', overflow: 'hidden' },
  ahead: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: 'rgba(255,255,255,0.3)' },
  done: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: '#fff' },
  knobSpot: { position: 'absolute', left: -7 },
  knob: { width: 14, height: 14, borderRadius: 7, backgroundColor: '#fff' },
  bubbleSpot: { position: 'absolute', left: 0, bottom: 38 },
  bubble: { width: BUBBLE, height: 30, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff' },
  bubbleText: { fontSize: 13, fontWeight: '700', color: '#000', fontVariant: ['tabular-nums'] },
});
