// One block popping in, with the same motion as AnimatedGroup's "scale" preset. Use it where a
// group doesn't fit the layout: it renders a single element, so it can be the card itself.
// It plays when the block first appears, not when its content updates. With `inView` it waits
// until the block is scrolled into view.
import { MotionConfig, motion } from "framer-motion";

const HIDDEN = { opacity: 0, scale: 0.8 };
const VISIBLE = { opacity: 1, scale: 1 };
const TAGS = { div: motion.div, section: motion.section };

export function Pop({ as = "div", delay = 0, inView = false, children, ...props }) {
  const Tag = TAGS[as];
  const play = inView ? { whileInView: VISIBLE, viewport: { once: true, amount: 0.15 } } : { animate: VISIBLE };
  return (
    <MotionConfig reducedMotion="user">
      <Tag initial={HIDDEN} {...play} transition={{ delay }} {...props}>{children}</Tag>
    </MotionConfig>
  );
}

export default Pop;
