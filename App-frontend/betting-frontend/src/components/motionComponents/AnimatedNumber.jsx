// Adapted from Motion-Primitives "animated-number", in-view example
// (https://motion-primitives.com/docs/animated-number), converted to JSX.
// Numbers count up from 0 the first time they scroll into view, on the example's spring.
// Changes from upstream:
//  - imports framer-motion instead of motion/react
//  - takes the formatted text and animates every number in it, keeping its decimals, commas and
//    sign: <AnimatedNumber>{fmtPzc(cents)}</AnimatedNumber>, or "14K", "+37.8%", "20 of 50"
//  - later changes to the value take UPDATE seconds, not another full count
//  - `quick` is for live prices and rankings, which must not sit on a wrong figure for long
//  - it takes up its final width from the start, so nothing around it moves
//  - screen readers get the real value; with reduced motion it shows at once
import { useEffect, useRef } from "react";
import { animate, motion, useInView, useMotionValue, useReducedMotion, useTransform } from "framer-motion";

const COUNT = 10; // seconds, as in the example
const UPDATE = 1;
const MotionSpan = motion.span;
const NUMBER = /([+−#]?\d[\d,]*(?:\.\d+)?)/;

function Count({ text, quick }) {
  const [, sign, digits] = /^([+−#]?)(.*)$/.exec(text);
  const target = Number(digits.replace(/,/g, ""));
  const decimals = digits.split(".")[1]?.length ?? 0;

  const ref = useRef(null);
  const inView = useInView(ref, { once: true });
  const reduced = useReducedMotion();
  const first = useRef(null); // the first real value: a 0 shown while loading doesn't count
  const value = useMotionValue(0);
  const shown = useTransform(value, (v) =>
    sign + v.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
  );

  useEffect(() => {
    if (!inView) return undefined;
    if (reduced) { value.set(target); return undefined; }
    if (target !== 0) first.current ??= target;
    const duration = quick || first.current !== target ? UPDATE : COUNT;
    const run = animate(value, target, { type: "spring", bounce: 0, duration });
    return () => run.stop();
  }, [inView, reduced, target, quick, value]);

  return (
    <span ref={ref} className="inline-grid text-right tabular-nums">
      <span className="col-start-1 row-start-1 opacity-0">{text}</span>
      <MotionSpan aria-hidden="true" className="col-start-1 row-start-1 select-none">{shown}</MotionSpan>
    </span>
  );
}

export function AnimatedNumber({ children, quick = false }) {
  const text = [children].flat().filter((c) => c != null && typeof c !== "boolean").join("");
  // Splitting on a capture group puts the numbers at the odd positions.
  return <span>{text.split(NUMBER).map((part, i) => (i % 2 ? <Count key={i} text={part} quick={quick} /> : part))}</span>;
}

export default AnimatedNumber;
