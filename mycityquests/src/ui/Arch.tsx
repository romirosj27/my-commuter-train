import { useEffect, useRef } from 'react';
import { AccessibilityInfo, Animated, Easing } from 'react-native';
import Svg, { G, Line, Path, Rect } from 'react-native-svg';
import { C } from './theme';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const LEFT = 44, RIGHT = 276, FOOT = 104, PEAK = 12, DECK = 78;
const archY = (x: number, peak = PEAK) => {
  const u = (x - 160) / ((RIGHT - LEFT) / 2);
  return peak + (FOOT - peak) * u * u;
};
const curve = (peak: number) => `M${LEFT},${FOOT} Q160,${2 * peak - FOOT} ${RIGHT},${FOOT}`;
const LENGTH = (() => {
  let total = 0;
  for (let x = LEFT; x < RIGHT; x++) total += Math.hypot(1, archY(x + 1) - archY(x));
  return total;
})();
const HANGERS = Array.from({ length: 15 }, (_, i) => 76 + i * 12);
const STRUTS = Array.from({ length: 19 }, (_, i) => 52 + i * 12);

/** The Tyne Bridge. Its arch fills from one bank to the other as progress goes from 0 to 1. */
export function Arch({ progress, from, frame = '#6FA596', fill = C.metro, height = 130 }: {
  progress: number; from?: number; frame?: string; fill?: string; height?: number;
}) {
  const value = useRef(new Animated.Value(from ?? progress)).current;
  useEffect(() => {
    let live = true;
    AccessibilityInfo.isReduceMotionEnabled().catch(() => false).then((still) => {
      if (!live) return;
      if (still) value.setValue(progress);
      else Animated.timing(value, { toValue: progress, duration: 1100, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
    });
    return () => {
      live = false;
    };
  }, [progress, value]);
  const offset = value.interpolate({ inputRange: [0, 1], outputRange: [LENGTH, 0] });
  return (
    <Svg width="100%" height={height} viewBox="0 0 320 116" accessible={false}>
      <G stroke={frame} strokeWidth={1.5}>
        {STRUTS.map((x) => <Line key={x} x1={x} y1={archY(x)} x2={x + (x < 160 ? 5 : x > 160 ? -5 : 0)} y2={archY(x, PEAK + 11)} />)}
        {HANGERS.map((x) => <Line key={x} x1={x} y1={archY(x, PEAK + 11)} x2={x} y2={DECK} />)}
      </G>
      <Path d={curve(PEAK + 11)} stroke={frame} strokeWidth={2.5} fill="none" />
      <Path d={curve(PEAK)} stroke={frame} strokeWidth={5} fill="none" />
      <AnimatedPath d={curve(PEAK)} stroke={fill} strokeWidth={7} fill="none" strokeDasharray={`${LENGTH} ${LENGTH}`} strokeDashoffset={offset} />
      <Rect x={0} y={DECK} width={320} height={5} fill={frame} />
      {[22, 278].map((x) => (
        <G key={x} fill={frame}>
          <Rect x={x} y={52} width={20} height={64} />
          <Rect x={x - 3} y={48} width={26} height={5} />
        </G>
      ))}
    </Svg>
  );
}
