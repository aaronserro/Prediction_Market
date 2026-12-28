// Adapted from Motion-Primitives "infinite-slider"
// (https://motion-primitives.com/docs/infinite-slider), converted to JSX.
// Changes from upstream:
//  - imports framer-motion instead of motion/react
//  - measures itself with a ResizeObserver instead of the react-use-measure package
//  - the second (looping) copy of the children is hidden from screen readers and
//    keyboard focus, so each item is announced and tabbed to once, but it can still
//    be clicked with a mouse
//  - `paused` freezes the slider where it is; it resumes from the same spot
import { useEffect, useRef, useState } from "react";
import { animate, motion, useMotionValue } from "framer-motion";
import { cn } from "../../lib/utils.js";

const MotionDiv = motion.div;

function useSize() {
  const ref = useRef(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setSize((s) => (s.width === width && s.height === height ? s : { width, height }));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, size];
}

export function InfiniteSlider({
  children,
  gap = 16,
  speed = 100,
  speedOnHover,
  direction = "horizontal",
  reverse = false,
  paused = false,
  className,
}) {
  const [isHovering, setIsHovering] = useState(false);
  const currentSpeed = isHovering && speedOnHover ? speedOnHover : speed;
  const [ref, { width, height }] = useSize();
  const translation = useMotionValue(0);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [key, setKey] = useState(0);
  const copyRef = useRef(null);
  const wasPaused = useRef(paused);

  // Take the looping copy out of the tab order (aria-hidden already hides it from screen readers).
  useEffect(() => {
    copyRef.current?.querySelectorAll("a, button, input, select, textarea, [tabindex]").forEach((el) => el.setAttribute("tabindex", "-1"));
  });

  // Coming out of a pause: finish the current pass from where it stopped, then loop as usual.
  useEffect(() => {
    if (wasPaused.current && !paused) setIsTransitioning(true);
    wasPaused.current = paused;
  }, [paused]);

  useEffect(() => {
    if (paused) return undefined;
    let controls;
    const size = direction === "horizontal" ? width : height;
    const contentSize = size + gap;
    const from = reverse ? -contentSize / 2 : 0;
    const to = reverse ? 0 : -contentSize / 2;

    const distanceToTravel = Math.abs(to - from);
    const duration = distanceToTravel / currentSpeed;

    if (isTransitioning) {
      // Ease from the current spot to the end at the new speed, then restart the loop.
      const remainingDistance = Math.abs(translation.get() - to);
      const transitionDuration = remainingDistance / currentSpeed;

      controls = animate(translation, [translation.get(), to], {
        ease: "linear",
        duration: transitionDuration,
        onComplete: () => {
          setIsTransitioning(false);
          setKey((prevKey) => prevKey + 1);
        },
      });
    } else {
      controls = animate(translation, [from, to], {
        ease: "linear",
        duration,
        repeat: Infinity,
        repeatType: "loop",
        repeatDelay: 0,
        onRepeat: () => {
          translation.set(from);
        },
      });
    }

    return controls?.stop;
  }, [key, translation, currentSpeed, width, height, gap, isTransitioning, direction, reverse, paused]);

  const hoverProps = speedOnHover
    ? {
        onHoverStart: () => {
          setIsTransitioning(true);
          setIsHovering(true);
        },
        onHoverEnd: () => {
          setIsTransitioning(true);
          setIsHovering(false);
        },
      }
    : {};

  const flexDirection = direction === "horizontal" ? "row" : "column";

  return (
    <div className={cn("overflow-hidden", className)}>
      <MotionDiv
        className="flex w-max"
        style={{
          ...(direction === "horizontal" ? { x: translation } : { y: translation }),
          gap: `${gap}px`,
          flexDirection,
        }}
        ref={ref}
        {...hoverProps}
      >
        {children}
        <div ref={copyRef} className="contents" aria-hidden="true">
          {children}
        </div>
      </MotionDiv>
    </div>
  );
}

export default InfiniteSlider;
