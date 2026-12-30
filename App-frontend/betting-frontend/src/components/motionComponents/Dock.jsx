// Adapted from Motion-Primitives "dock"
// (https://motion-primitives.com/docs/dock), converted to JSX.
// Changes from upstream:
//  - imports framer-motion instead of motion/react
//  - vertical: it follows the pointer's height on the screen, items grow out to the right
//    past the panel, and labels open to the right
//  - items share their size and hover state through context, so a link or button can sit
//    between a DockItem and its DockIcon; the item itself is a plain box, not a button
//  - touch doesn't magnify, and nothing grows when the visitor asks for reduced motion
import { createContext, useContext, useRef, useState } from "react";
import { AnimatePresence, motion, useMotionValue, useReducedMotion, useSpring, useTransform } from "framer-motion";
import { cn } from "../../lib/utils.js";

const ITEM_SIZE = 44;
const DEFAULT_MAGNIFICATION = 76;
const DEFAULT_DISTANCE = 150;
const DEFAULT_PANEL_WIDTH = 64;
const DEFAULT_SPRING = { mass: 0.1, stiffness: 150, damping: 12 };
const MotionDiv = motion.div;

const DockContext = createContext(null);
const ItemContext = createContext(null);

export function Dock({
  children,
  className,
  spring = DEFAULT_SPRING,
  magnification = DEFAULT_MAGNIFICATION,
  distance = DEFAULT_DISTANCE,
  panelWidth = DEFAULT_PANEL_WIDTH,
}) {
  const pointerY = useMotionValue(Infinity);
  return (
    <div
      onPointerMove={(e) => { if (e.pointerType !== "touch") pointerY.set(e.clientY); }}
      onPointerLeave={() => pointerY.set(Infinity)}
      className={cn("flex h-fit flex-col items-start gap-2 rounded-[22px] py-2.5", className)}
      // Every item starts at the same left edge, centred at rest.
      style={{ width: panelWidth, paddingLeft: (panelWidth - ITEM_SIZE) / 2 - 1 }}
    >
      <DockContext.Provider value={{ pointerY, spring, magnification, distance }}>{children}</DockContext.Provider>
    </div>
  );
}

export function DockItem({ children, className }) {
  const ref = useRef(null);
  const { pointerY, spring, magnification, distance } = useContext(DockContext);
  const reduced = useReducedMotion();
  const [hovered, setHovered] = useState(false);

  const offset = useTransform(pointerY, (y) => {
    const r = ref.current?.getBoundingClientRect() ?? { y: 0, height: 0 };
    return y - r.y - r.height / 2;
  });
  const target = useTransform(offset, [-distance, 0, distance], [ITEM_SIZE, reduced ? ITEM_SIZE : magnification, ITEM_SIZE]);
  const size = useSpring(target, spring);

  return (
    <MotionDiv
      ref={ref}
      style={{ width: size, height: size }}
      onPointerEnter={(e) => { if (e.pointerType !== "touch") setHovered(true); }}
      onPointerLeave={() => setHovered(false)}
      onFocus={(e) => { if (e.target.matches(":focus-visible")) setHovered(true); }}
      onBlur={() => setHovered(false)}
      className={cn("relative flex-none rounded-full", className)}
    >
      <ItemContext.Provider value={{ size, hovered }}>{children}</ItemContext.Provider>
    </MotionDiv>
  );
}

/** The name shown beside an item on hover or keyboard focus. Decorative: name the link or button itself too. */
export function DockLabel({ children, className }) {
  const { hovered } = useContext(ItemContext);
  return (
    <AnimatePresence>
      {hovered && (
        <MotionDiv
          aria-hidden="true"
          initial={{ opacity: 0, x: 0, y: "-50%" }}
          animate={{ opacity: 1, x: 10, y: "-50%" }}
          exit={{ opacity: 0, x: 0, y: "-50%" }}
          transition={{ duration: 0.2 }}
          className={cn("pointer-events-none absolute left-full top-1/2 w-fit whitespace-pre border border-bd bg-sf px-2.5 py-1 text-[13px] font-medium text-tx", className)}
        >
          {children}
        </MotionDiv>
      )}
    </AnimatePresence>
  );
}

/** Holds the icon at half the item's current size, so it grows with it. */
export function DockIcon({ children, className }) {
  const { size } = useContext(ItemContext);
  const half = useTransform(size, (v) => v / 2);
  return (
    <MotionDiv style={{ width: half, height: half }} className={cn("flex items-center justify-center", className)}>
      {children}
    </MotionDiv>
  );
}
