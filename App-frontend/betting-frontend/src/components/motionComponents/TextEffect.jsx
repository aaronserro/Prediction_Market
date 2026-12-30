// Adapted from Motion-Primitives "text-effect"
// (https://motion-primitives.com/docs/text-effect), converted to JSX.
// Changes from upstream:
//  - imports framer-motion instead of motion/react
//  - when `trigger` turns false the text animates back to hidden but stays mounted
//    (upstream unmounts it), so the box around it keeps its size and nothing jumps
//  - with "reduce motion" switched on in the OS, segments only fade
//  - spaces between words are plain text, so a wrapped line doesn't start with one
import { memo, useMemo } from "react";
import { MotionConfig, motion } from "framer-motion";
import { cn } from "../../lib/utils.js";

const defaultStaggerTimes = { char: 0.03, word: 0.05, line: 0.1 };

const defaultContainerVariants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { staggerChildren: 0.05 } },
};

const defaultItemVariants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1 },
};

const presetVariants = {
  blur: {
    container: defaultContainerVariants,
    item: { hidden: { opacity: 0, filter: "blur(12px)" }, visible: { opacity: 1, filter: "blur(0px)" } },
  },
  "fade-in-blur": {
    container: defaultContainerVariants,
    item: { hidden: { opacity: 0, y: 20, filter: "blur(12px)" }, visible: { opacity: 1, y: 0, filter: "blur(0px)" } },
  },
  scale: {
    container: defaultContainerVariants,
    item: { hidden: { opacity: 0, scale: 0 }, visible: { opacity: 1, scale: 1 } },
  },
  fade: {
    container: defaultContainerVariants,
    item: { hidden: { opacity: 0 }, visible: { opacity: 1 } },
  },
  slide: {
    container: defaultContainerVariants,
    item: { hidden: { opacity: 0, y: 20 }, visible: { opacity: 1, y: 0 } },
  },
};

function splitText(text, per) {
  if (per === "line") return text.split("\n");
  return text.split(/(\s+)/);
}

const AnimationComponent = memo(function AnimationComponent({ segment, variants, per, segmentWrapperClassName }) {
  if (per !== "line" && !segment.trim()) return segment;
  const content =
    per === "line" ? (
      <motion.span variants={variants} className="block">
        {segment}
      </motion.span>
    ) : per === "word" ? (
      <motion.span aria-hidden="true" variants={variants} className="inline-block whitespace-pre">
        {segment}
      </motion.span>
    ) : (
      <motion.span className="inline-block whitespace-pre">
        {segment.split("").map((char, i) => (
          <motion.span key={`char-${i}`} aria-hidden="true" variants={variants} className="inline-block whitespace-pre">
            {char}
          </motion.span>
        ))}
      </motion.span>
    );

  if (!segmentWrapperClassName) return content;
  const defaultWrapperClassName = per === "line" ? "block" : "inline-block";
  return <span className={cn(defaultWrapperClassName, segmentWrapperClassName)}>{content}</span>;
});

function withTransition(variants, transition) {
  if (!transition) return variants;
  return { ...variants, visible: { ...variants.visible, transition: { ...variants.visible?.transition, ...transition } } };
}

export function TextEffect({
  children,
  per = "word",
  as = "p",
  variants,
  className,
  preset = "fade",
  delay = 0,
  speedReveal = 1,
  speedSegment = 1,
  trigger = true,
  onAnimationComplete,
  onAnimationStart,
  segmentWrapperClassName,
  containerTransition,
  segmentTransition,
  style,
}) {
  const text = String(children);
  const segments = splitText(text, per);
  const MotionTag = useMemo(() => motion.create(as), [as]);

  const baseVariants = preset ? presetVariants[preset] : { container: defaultContainerVariants, item: defaultItemVariants };
  const stagger = defaultStaggerTimes[per] / speedReveal;
  const baseDuration = 0.3 / speedSegment;

  const customStagger = variants?.container?.visible?.transition?.staggerChildren;
  const customDelay = variants?.container?.visible?.transition?.delayChildren;

  const computedVariants = {
    container: withTransition(variants?.container || baseVariants.container, {
      staggerChildren: customStagger ?? stagger,
      delayChildren: customDelay ?? delay,
      ...containerTransition,
    }),
    item: withTransition(variants?.item || baseVariants.item, { duration: baseDuration, ...segmentTransition }),
  };
  // Hiding again runs all at once, with no stagger.
  computedVariants.container = {
    ...computedVariants.container,
    hidden: { ...computedVariants.container.hidden, transition: { staggerChildren: 0, delayChildren: 0 } },
  };

  return (
    <MotionConfig reducedMotion="user">
      <MotionTag
        initial="hidden"
        animate={trigger ? "visible" : "hidden"}
        variants={computedVariants.container}
        className={className}
        onAnimationComplete={onAnimationComplete}
        onAnimationStart={onAnimationStart}
        style={style}
      >
        {per !== "line" ? <span className="sr-only">{text}</span> : null}
        {segments.map((segment, index) => (
          <AnimationComponent
            key={`${per}-${index}-${segment}`}
            segment={segment}
            variants={computedVariants.item}
            per={per}
            segmentWrapperClassName={segmentWrapperClassName}
          />
        ))}
      </MotionTag>
    </MotionConfig>
  );
}

export default TextEffect;
