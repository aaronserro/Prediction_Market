// Adapted from Motion-Primitives "animated-background"
// (https://motion-primitives.com/docs/animated-background), converted to JSX.
// Changes from upstream:
//  - imports framer-motion instead of motion/react
//  - a child's own onClick / onMouseEnter / onMouseLeave still run
//  - in hover mode, leaving the group slides back to `defaultValue` (the active
//    tab) instead of hiding the background; a short delay stops it flickering
//    while the pointer crosses the gap between items
//  - when `defaultValue` changes, the background follows it, even to undefined
import { Children, cloneElement, useEffect, useId, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { cn } from "../../lib/utils.js";

const LEAVE_DELAY = 120;
const MotionDiv = motion.div;

export function AnimatedBackground({
  children,
  defaultValue,
  onValueChange,
  className,
  transition,
  enableHover = false,
}) {
  const [activeId, setActiveId] = useState(defaultValue ?? null);
  const uniqueId = useId();
  const leaveTimer = useRef(null);

  const setActive = (id) => {
    setActiveId(id);
    onValueChange?.(id);
  };

  const clearLeave = () => clearTimeout(leaveTimer.current);

  useEffect(() => {
    setActiveId(defaultValue ?? null);
  }, [defaultValue]);

  useEffect(() => clearLeave, []);

  return Children.map(children, (child, index) => {
    if (!child) return child;
    const id = child.props["data-id"];
    const own = child.props;

    const interactionProps = enableHover
      ? {
          onMouseEnter: (e) => {
            clearLeave();
            setActive(id);
            own.onMouseEnter?.(e);
          },
          onMouseLeave: (e) => {
            clearLeave();
            leaveTimer.current = setTimeout(() => setActive(defaultValue ?? null), LEAVE_DELAY);
            own.onMouseLeave?.(e);
          },
          onClick: own.onClick,
        }
      : {
          onClick: (e) => {
            setActive(id);
            own.onClick?.(e);
          },
        };

    return cloneElement(
      child,
      {
        key: child.key ?? index,
        className: cn("relative inline-flex", own.className),
        "data-checked": activeId === id ? "true" : "false",
        ...interactionProps,
      },
      <>
        <AnimatePresence initial={false}>
          {activeId === id && (
            <MotionDiv
              layoutId={`background-${uniqueId}`}
              className={cn("absolute inset-0", className)}
              transition={transition}
              initial={{ opacity: defaultValue ? 1 : 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            />
          )}
        </AnimatePresence>
        <div className="z-10">{own.children}</div>
      </>
    );
  });
}

export default AnimatedBackground;
