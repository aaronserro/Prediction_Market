// Adapted from Motion-Primitives "animated-group"
// (https://motion-primitives.com/docs/animated-group), converted to JSX.
// Changes from upstream:
//  - imports framer-motion instead of motion/react
//  - `itemClassName` styles the wrapper around each child, so a child can still
//    fill its grid cell (e.g. "h-full")
//  - `delay` holds the whole group back (seconds) and `stagger` sets the gap
//    between items, so several groups on one page can pop in one after another
//  - with "reduce motion" switched on in the OS, items only fade in (no scaling or movement)
import { Children, useMemo } from "react";
import { MotionConfig, motion } from "framer-motion";

const defaultItemVariants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1 },
};

const presetVariants = {
  fade: {},
  slide: { hidden: { y: 20 }, visible: { y: 0 } },
  scale: { hidden: { scale: 0.8 }, visible: { scale: 1 } },
  blur: { hidden: { filter: "blur(4px)" }, visible: { filter: "blur(0px)" } },
  "blur-slide": { hidden: { filter: "blur(4px)", y: 20 }, visible: { filter: "blur(0px)", y: 0 } },
  zoom: { hidden: { scale: 0.5 }, visible: { scale: 1, transition: { type: "spring", stiffness: 300, damping: 20 } } },
  flip: { hidden: { rotateX: -90 }, visible: { rotateX: 0, transition: { type: "spring", stiffness: 300, damping: 20 } } },
  bounce: { hidden: { y: -50 }, visible: { y: 0, transition: { type: "spring", stiffness: 400, damping: 10 } } },
  rotate: { hidden: { rotate: -180 }, visible: { rotate: 0, transition: { type: "spring", stiffness: 200, damping: 15 } } },
  swing: { hidden: { rotate: -10 }, visible: { rotate: 0, transition: { type: "spring", stiffness: 300, damping: 8 } } },
};

const addDefaultVariants = (variants) => ({
  hidden: { ...defaultItemVariants.hidden, ...variants.hidden },
  visible: { ...defaultItemVariants.visible, ...variants.visible },
});

export function AnimatedGroup({ children, className, itemClassName, variants, preset, delay = 0, stagger = 0.1, as = "div", asChild = "div" }) {
  const containerVariants = variants?.container || {
    hidden: {},
    visible: { transition: { staggerChildren: stagger, delayChildren: delay } },
  };
  const itemVariants = variants?.item || addDefaultVariants(preset ? presetVariants[preset] : {});

  const MotionComponent = useMemo(() => motion.create(as), [as]);
  const MotionChild = useMemo(() => motion.create(asChild), [asChild]);

  return (
    <MotionConfig reducedMotion="user">
      <MotionComponent initial="hidden" animate="visible" variants={containerVariants} className={className}>
        {Children.map(children, (child, index) =>
          child == null || child === false ? null : (
            <MotionChild key={index} variants={itemVariants} className={itemClassName}>
              {child}
            </MotionChild>
          )
        )}
      </MotionComponent>
    </MotionConfig>
  );
}

export default AnimatedGroup;
