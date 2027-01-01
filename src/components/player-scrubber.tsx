import { useRef, useState } from 'react';
import { Platform, StyleSheet, Text, View, type GestureResponderEvent } from 'react-native';
import { formatClock } from '@/lib/vtt';

const BUBBLE = 64;

/** In a browser, stop the page from scrolling or selecting under the finger. */
export const NO_BROWSER_PAN = Platform.OS === 'web' ? ({ touchAction: 'none', userSelect: 'none' } as object) : null;

/** Timeline with a finger-sized touch area: tap or drag, with the time above the finger. */
export function Scrubber({
  position,
  duration,
  buffered,
  onSeek,
  onScrubbing,
}: {
  position: number;
  duration: number;
  buffered: number;
  onSeek: (t: number) => void;
  onScrubbing: (on: boolean) => void;
}) {
  const [width, setWidth] = useState(0);
  const [drag, setDrag] = useState<number | null>(null);
  const left = useRef(0);

  const timeAt = (e: GestureResponderEvent) => Math.min(1, Math.max(0, (e.nativeEvent.pageX - left.current) / Math.max(1, width))) * duration;
  const end = () => {
    setDrag(null);
    onScrubbing(false);
  };

  const shown = drag ?? position;
  const ratio = duration > 0 ? Math.min(1, Math.max(0, shown / duration)) : 0;
  const ahead = duration > 0 ? Math.min(1, Math.max(ratio, buffered / duration)) : 0;

  return (
    <View
      style={[s.touch, NO_BROWSER_PAN]}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      onStartShouldSetResponder={() => duration > 0}
      onResponderTerminationRequest={() => false}
      onResponderGrant={(e) => {
        left.current = e.nativeEvent.pageX - e.nativeEvent.locationX;
        setDrag(timeAt(e));
        onScrubbing(true);
      }}
      onResponderMove={(e) => setDrag(timeAt(e))}
      onResponderRelease={(e) => {
        onSeek(timeAt(e));
        end();
      }}
      onResponderTerminate={end}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel="Timeline"
      accessibilityValue={{ text: `${formatClock(position)} of ${formatClock(duration)}` }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => onSeek(position + (e.nativeEvent.actionName === 'increment' ? 10 : -10))}>
      <View pointerEvents="none" style={[s.track, drag !== null && s.trackOn]}>
        <View style={[s.ahead, { width: `${ahead * 100}%` }]} />
        <View style={[s.done, { width: `${ratio * 100}%` }]} />
      </View>
      <View pointerEvents="none" style={[s.knob, drag !== null && s.knobOn, { left: ratio * width }]} />
      {drag !== null && (
        <View pointerEvents="none" style={[s.bubble, { left: Math.min(width - BUBBLE, Math.max(0, ratio * width - BUBBLE / 2)) }]}>
          <Text style={s.bubbleText}>{formatClock(drag)}</Text>
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  touch: { flex: 1, height: 40, justifyContent: 'center' },
  track: { height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.22)', overflow: 'hidden' },
  trackOn: { height: 7, borderRadius: 4 },
  ahead: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: 'rgba(255,255,255,0.3)' },
  done: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: '#fff' },
  knob: { position: 'absolute', width: 14, height: 14, borderRadius: 7, marginLeft: -7, backgroundColor: '#fff' },
  knobOn: { width: 20, height: 20, borderRadius: 10, marginLeft: -10 },
  bubble: { position: 'absolute', bottom: 38, width: BUBBLE, height: 30, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff' },
  bubbleText: { fontSize: 13, fontWeight: '800', color: '#000', fontVariant: ['tabular-nums'] },
});
