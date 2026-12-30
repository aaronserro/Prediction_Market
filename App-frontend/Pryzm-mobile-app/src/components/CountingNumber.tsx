// React Native port of Animate UI's CountingNumber
// (@animate-ui/react/primitives/texts/counting-number, which renders web spans).
import { useEffect, useState } from "react";
import { useAnimatedReaction, useSharedValue, withTiming } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

/**
 * Animate UI's `spring.number` token: stiffness 90, damping 50, mass 1.
 * That spring is overdamped, which Reanimated's withSpring plays several times
 * too fast (it treats it as critically damped), so its exact solution is used
 * as an easing. The last 0.06% is folded in so the count ends after 4 seconds.
 */
const STIFFNESS = 90, DAMPING = 50, DURATION = 4000;
const ROOT = Math.sqrt((DAMPING / 2) ** 2 - STIFFNESS);
const SLOW = -DAMPING / 2 + ROOT, FAST = -DAMPING / 2 - ROOT;

function travelled(seconds: number): number {
  "worklet";
  return 1 - (FAST * Math.exp(SLOW * seconds) - SLOW * Math.exp(FAST * seconds)) / (FAST - SLOW);
}

const TOTAL = travelled(DURATION / 1000);
const springEasing = (t: number): number => {
  "worklet";
  return travelled((t * DURATION) / 1000) / TOTAL;
};

type Options = { decimals?: number; /** Show "+" on gains, as in P/L. */ signed?: boolean };

export function formatCount(value: number, { decimals = 0, signed = false }: Options = {}): string {
  const fixed = Math.abs(value).toFixed(decimals);
  const [whole, fraction] = fixed.split(".");
  const sign = value < 0 && Number(fixed) !== 0 ? "−" : signed ? "+" : "";
  const grouped = whole.replace(/\B(?=(\d{3})+$)/g, ",");
  return sign + (fraction ? `${grouped}.${fraction}` : grouped);
}

/**
 * Counts from 0 on mount, then rolls from wherever it is to each new value.
 * Renders plain text, so place it inside a <Txt>, and give that <Txt> an
 * accessibilityLabel with the final value. With the system's reduced-motion
 * setting on, Reanimated shows the value at once.
 */
export function CountingNumber({ value, decimals = 0, signed = false }: { value: number } & Options) {
  const progress = useSharedValue(0);
  const [shown, setShown] = useState(0);
  const unit = 10 ** decimals;

  useEffect(() => {
    progress.set(withTiming(value, { duration: DURATION, easing: springEasing }));
  }, [progress, value]);

  useAnimatedReaction(
    () => Math.round(progress.get() * unit) / unit,
    (current, previous) => {
      if (current !== previous) scheduleOnRN(setShown, current);
    },
  );

  return <>{formatCount(shown, { decimals, signed })}</>;
}
