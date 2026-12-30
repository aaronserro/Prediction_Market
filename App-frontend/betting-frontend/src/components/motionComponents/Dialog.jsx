// Adapted from Motion-Primitives "dialog"
// (https://motion-primitives.com/docs/dialog), converted to JSX.
// Changes from upstream:
//  - imports framer-motion instead of motion/react
//  - built on the native <dialog> element opened with showModal(), so it sits in the
//    browser's top layer (above the landing page's fixed stage), traps focus and
//    closes on Escape for free; the backdrop is its ::backdrop
//  - rendered into document.body through a portal, so a parent that hides itself or
//    fades (the landing page's scenes do) can't take the dialog with it
//  - wheel and touch scrolling of the page are blocked while it is open (the page
//    behind keeps its scroll position; overflow:hidden would reset it to the top)
//  - focus goes back to the trigger once the closing animation ends
//  - no borders anywhere, and the close icon is an inline SVG (no lucide-react)
import { createContext, useContext, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { cn } from "../../lib/utils.js";

const MotionDialog = motion.dialog;
const DialogContext = createContext(null);

function useDialog() {
  const ctx = useContext(DialogContext);
  if (!ctx) throw new Error("Dialog parts must be used inside <Dialog>");
  return ctx;
}

const defaultVariants = {
  initial: { opacity: 0, scale: 0.9, y: 40 },
  animate: { opacity: 1, scale: 1, y: 0 },
  exit: { opacity: 0, scale: 0.95, y: 20 },
};

const defaultTransition = { type: "spring", bounce: 0, duration: 0.4 };

export function Dialog({ children, open, onOpenChange, defaultOpen = false, variants = defaultVariants, transition = defaultTransition }) {
  const [uncontrolled, setUncontrolled] = useState(defaultOpen);
  const isOpen = open ?? uncontrolled;
  const setIsOpen = (value) => {
    if (open === undefined) setUncontrolled(value);
    onOpenChange?.(value);
  };
  const id = useId();
  const triggerRef = useRef(null);

  return (
    <DialogContext.Provider
      value={{ isOpen, setIsOpen, triggerRef, variants, transition, titleId: `${id}-title`, descriptionId: `${id}-description` }}
    >
      <MotionConfig reducedMotion="user" transition={transition}>
        {children}
      </MotionConfig>
    </DialogContext.Provider>
  );
}

export function DialogTrigger({ children, className, ...rest }) {
  const { setIsOpen, triggerRef } = useDialog();
  return (
    <button ref={triggerRef} type="button" onClick={() => setIsOpen(true)} className={className} {...rest}>
      {children}
    </button>
  );
}

export function DialogContent({ children, className, style }) {
  const { isOpen, setIsOpen, triggerRef, variants, titleId, descriptionId } = useDialog();
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (isOpen && el && !el.open) el.showModal();
    if (!isOpen) return undefined;
    // Block page scrolling, but let anything scrollable inside the dialog scroll.
    const block = (e) => { if (!el?.contains(e.target) || e.target === el) e.preventDefault(); };
    window.addEventListener("wheel", block, { passive: false });
    window.addEventListener("touchmove", block, { passive: false });
    return () => {
      window.removeEventListener("wheel", block);
      window.removeEventListener("touchmove", block);
    };
  }, [isOpen]);

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <MotionDialog
          key="dialog"
          ref={ref}
          aria-labelledby={titleId}
          aria-describedby={descriptionId}
          // Escape: animate out instead of closing at once
          onCancel={(e) => {
            e.preventDefault();
            setIsOpen(false);
          }}
          // a click on the backdrop lands on the <dialog> itself
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsOpen(false);
          }}
          variants={variants}
          initial="initial"
          animate="animate"
          exit="exit"
          // Once it has faded out, close it for real (taking it out of the top layer and
          // un-inerting the page) before React removes it, then hand focus back.
          onAnimationComplete={(name) => {
            if (name !== "exit") return;
            if (ref.current?.open) ref.current.close();
            triggerRef.current?.focus();
          }}
          className={
            "fixed inset-0 m-auto h-fit w-full max-w-[calc(100vw-2rem)] max-h-[90svh] overflow-visible " +
            "border-0 bg-transparent p-0 outline-none backdrop:bg-black/40 backdrop:backdrop-blur-sm"
          }
        >
          {/* The panel is an inner box, so a click anywhere outside it counts as a backdrop click. */}
          <div className={cn("relative mx-auto", className)} style={style}>
            {children}
          </div>
        </MotionDialog>
      )}
    </AnimatePresence>,
    document.body,
  );
}

export function DialogHeader({ children, className }) {
  return <div className={cn("flex flex-col space-y-1.5", className)}>{children}</div>;
}

export function DialogTitle({ children, className }) {
  const { titleId } = useDialog();
  return (
    <h2 id={titleId} className={cn("text-base font-medium", className)}>
      {children}
    </h2>
  );
}

export function DialogDescription({ children, className }) {
  const { descriptionId } = useDialog();
  return (
    <div id={descriptionId} className={cn("text-base", className)}>
      {children}
    </div>
  );
}

export function DialogClose({ children, className, disabled }) {
  const { setIsOpen } = useDialog();
  return (
    <button
      type="button"
      aria-label="Close dialog"
      onClick={() => setIsOpen(false)}
      disabled={disabled}
      className={cn("absolute right-0 top-0 inline-flex h-11 w-11 items-center justify-center", className)}
    >
      {children || (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <path d="M18 6 6 18M6 6l12 12" />
        </svg>
      )}
    </button>
  );
}
