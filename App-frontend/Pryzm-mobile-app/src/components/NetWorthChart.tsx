import { useEffect, useMemo, useState } from "react";
import { View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from "react-native-svg";

const INSET = 8;

/** Catmull-Rom spline as cubic Béziers, so the line flows through every point. */
function smoothPath(points: { x: number; y: number }[]): string {
  return points.reduce((path, p, i) => {
    if (i === 0) return `M${p.x} ${p.y}`;
    const from = points[i - 1];
    const before = points[i - 2] ?? from;
    const after = points[i + 1] ?? p;
    const c1 = `${from.x + (p.x - before.x) / 6} ${from.y + (p.y - before.y) / 6}`;
    const c2 = `${p.x - (after.x - from.x) / 6} ${p.y - (after.y - from.y) / 6}`;
    return `${path} C${c1} ${c2} ${p.x} ${p.y}`;
  }, "");
}

/** Edge-to-edge line that draws in from the left. `values` run from 0 to 100. */
export function NetWorthChart({ values, color, height = 170 }: { values: number[]; color: string; height?: number }) {
  const [width, setWidth] = useState(0);
  const reveal = useSharedValue(0);

  useEffect(() => {
    if (!width) return;
    reveal.set(0);
    reveal.set(withTiming(width, { duration: 900, easing: Easing.out(Easing.cubic) }));
  }, [reveal, values, width]);

  const clip = useAnimatedStyle(() => ({ width: reveal.get() }));

  const points = useMemo(
    () => values.map((v, i) => ({
      x: (i / (values.length - 1)) * (width - INSET * 2),
      y: INSET + (1 - v / 100) * (height - INSET * 2),
    })),
    [height, values, width],
  );
  const line = width ? smoothPath(points) : "";
  const end = points[points.length - 1];

  return (
    <View accessible accessibilityLabel="Sample net worth chart" style={{ height }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {width ? (
        <Animated.View style={[{ height, overflow: "hidden" }, clip]}>
          <Svg width={width} height={height}>
            <Defs>
              <LinearGradient id="networth" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0%" stopColor={color} stopOpacity={0.22} />
                <Stop offset="100%" stopColor={color} stopOpacity={0} />
              </LinearGradient>
            </Defs>
            <Path d={`${line} L${end.x} ${height} L0 ${height} Z`} fill="url(#networth)" />
            <Path d={line} fill="none" stroke={color} strokeWidth={2.5} strokeLinecap="round" />
            <Circle cx={end.x} cy={end.y} r={5} fill={color} />
          </Svg>
        </Animated.View>
      ) : null}
    </View>
  );
}
