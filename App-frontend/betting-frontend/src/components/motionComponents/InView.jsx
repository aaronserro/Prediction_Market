// Adapted from Motion-Primitives "in-view"
// (https://motion-primitives.com/docs/in-view), converted to JSX.
// Changes from upstream:
//  - imports framer-motion instead of motion/react
//  - `trigger` (optional): when it is a boolean it decides visibility instead of the
//    viewport. The landing page needs this: its stage is fixed and never scrolls, so
//    the scroll engine says when a box is "in place", not an IntersectionObserver
//  - with "reduce motion" switched on in the OS, it only fades (no movement)
import { useMemo, useRef, useState } from "react";
import { MotionConfig, motion, useInView } from "framer-motion";

const defaultVariants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1 },
};

export function InView({ children, variants = defaultVariants, transition, viewOptions, as = "div", once, trigger, className, ...rest }) {
  const ref = useRef(null);
  const seen = useInView(ref, viewOptions);
  const [hasBeenSeen, setHasBeenSeen] = useState(false);
  if (seen && once && !hasBeenSeen) setHasBeenSeen(true);

  const MotionComponent = useMemo(() => motion.create(as), [as]);
  const visible = typeof trigger === "boolean" ? trigger : seen || (once && hasBeenSeen);

  return (
    <MotionConfig reducedMotion="user">
      <MotionComponent
        ref={ref}
        initial="hidden"
        animate={visible ? "visible" : "hidden"}
        variants={variants}
        transition={transition}
        className={className}
        {...rest}
      >
        {children}
      </MotionComponent>
    </MotionConfig>
  );
}

export default InView;
