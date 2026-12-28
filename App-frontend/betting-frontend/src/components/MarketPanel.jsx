// A market card that grows into a large detail panel, and shrinks back into the
// card when closed. Used by /storm-test.
//
// The panel is a fixed box animated from the card's on-screen rectangle to the
// centre of the screen (a near full-screen sheet on phones). It doesn't use a
// shared layoutId: the sliders render every card twice and clip their children.
// Closing measures the card again, in case the window changed; if the card is
// off screen the panel just fades out. With reduced motion it only fades.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { motion, useAnimate } from "framer-motion";
import { catLabel } from "../lib/format.js";

const MotionDiv = motion.div;
const COLORS = ["var(--pr)", "var(--am)", "oklch(0.62 0.12 195)", "var(--mu)", "oklch(0.6 0.14 15)", "var(--bd2)"];
const GROW = { type: "spring", bounce: 0.12, duration: 0.5 };
const SHRINK = { type: "spring", bounce: 0, duration: 0.38 };
const CARD_RADIUS = 14;

/** Where the open panel sits: centred, about 900px wide and up to 80vh; a sheet on phones. */
function targetBox() {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  if (vw < 640) return { left: 10, top: 10, width: vw - 20, height: vh - 20, borderRadius: 18 };
  const width = Math.min(900, vw - 48);
  const height = Math.min(vh * 0.8, 720);
  return { left: (vw - width) / 2, top: (vh - height) / 2, width, height, borderRadius: 22 };
}

const boxOf = (el) => {
  const r = el.getBoundingClientRect();
  return { left: r.left, top: r.top, width: r.width, height: r.height, borderRadius: CARD_RADIUS };
};
const onScreen = (b) => b.width > 0 && b.top < window.innerHeight && b.top + b.height > 0 && b.left < window.innerWidth && b.left + b.width > 0;

/** Keep Tab and Shift+Tab inside `root`. */
function trapTab(e, root) {
  const items = [...root.querySelectorAll('a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])')];
  if (!items.length) return;
  const first = items[0];
  const last = items[items.length - 1];
  if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  else if (!root.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
}

/** Fade-and-rise for content, staggered by `step` once the panel has grown. */
const reveal = (shown, step, reduced) => ({
  initial: { opacity: 0, y: reduced ? 0 : 8 },
  animate: shown ? { opacity: 1, y: 0, transition: { duration: 0.28, delay: reduced ? 0 : step * 0.09 } } : { opacity: 0, y: 0, transition: { duration: 0.12 } },
});

function Probabilities({ market, prices, shown, reduced }) {
  const outcomes = (market.outcomes || []).map((o) => ({ ...o, p: prices?.[o.id] ?? null }));
  const yes = outcomes.find((o) => o.label.trim().toLowerCase() === "yes");
  const binary = outcomes.length === 2 && yes;

  if (binary) {
    return (
      <MotionDiv {...reveal(shown, 1, reduced)} className="flex items-baseline gap-3">
        <span className="font-mono text-[56px] font-semibold tracking-[-0.05em] leading-none text-pr">{yes.p ?? "—"}%</span>
        <span className="text-[15px] text-mu">chance of Yes</span>
      </MotionDiv>
    );
  }

  const ranked = [...outcomes].sort((a, b) => (b.p ?? -1) - (a.p ?? -1));
  return (
    <MotionDiv {...reveal(shown, 1, reduced)} className="flex flex-col gap-3">
      {ranked.map((o, i) => (
        <div key={o.id} className="grid grid-cols-[minmax(0,180px)_1fr_52px] items-center gap-4">
          <span className="flex items-center gap-2.5 min-w-0 text-[15px] font-[550]">
            <span className="w-2.5 h-2.5 rounded-[3px] flex-none" style={{ background: COLORS[i % COLORS.length] }} />
            <span className="truncate">{o.label}</span>
          </span>
          <span className="h-2 rounded-full bg-sf2 overflow-hidden">
            <span className="block h-full rounded-full" style={{ width: `${o.p ?? 0}%`, background: COLORS[i % COLORS.length] }} />
          </span>
          <span className="font-mono text-[17px] font-semibold text-right">{o.p ?? "—"}%</span>
        </div>
      ))}
    </MotionDiv>
  );
}

/**
 * @param item     { market, prices } of the open market, or null when closed
 * @param source   the card element it grew from (hidden while the panel is open)
 * @param onClosed called once the close animation has finished
 */
export default function MarketPanel({ item, source, onClosed, reduced }) {
  const [scope, animate] = useAnimate();
  const [grown, setGrown] = useState(false);
  const closing = useRef(false);
  const titleId = "market-panel-title";

  // Open: start exactly over the card, hide the card, then grow to the centre.
  useLayoutEffect(() => {
    const panel = scope.current;
    const target = targetBox();
    source.style.visibility = "hidden";
    if (reduced) {
      Object.assign(panel.style, px(target), { opacity: 0 });
      animate(panel, { opacity: 1 }, { duration: 0.2 }).then(() => setGrown(true));
    } else {
      Object.assign(panel.style, px(boxOf(source)), { opacity: 1 });
      animate(panel, target, GROW).then(() => setGrown(true));
    }
    scope.current.querySelector("[data-close]")?.focus({ preventScroll: true });
  }, [scope, animate, source, reduced]);

  const close = useCallback(async () => {
    if (closing.current) return;
    closing.current = true;
    const panel = scope.current;
    setGrown(false);
    const back = boxOf(source); // measured again: the window may have changed since opening
    if (reduced || !onScreen(back)) {
      await animate(panel, { opacity: 0 }, { duration: 0.18 });
    } else {
      await animate(panel, back, SHRINK);
    }
    source.style.visibility = "";
    onClosed();
  }, [scope, animate, source, reduced, onClosed]);

  // Lock page scroll while open. Pad the body by the scrollbar's width so nothing shifts when it disappears.
  useEffect(() => {
    const body = document.body;
    const gap = window.innerWidth - document.documentElement.clientWidth;
    const prev = { overflow: body.style.overflow, paddingRight: body.style.paddingRight };
    body.style.overflow = "hidden";
    if (gap > 0) body.style.paddingRight = `${gap}px`;
    return () => Object.assign(body.style, prev);
  }, []);

  // Keep it centred if the window is resized while open.
  useEffect(() => {
    const onResize = () => { if (!closing.current) Object.assign(scope.current.style, px(targetBox())); };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [scope]);

  // Esc closes; Tab stays inside the panel.
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") { e.preventDefault(); close(); }
      else if (e.key === "Tab") trapTab(e, scope.current);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [close, scope]);

  const { market, prices } = item;
  return (
    <>
      {/* Click outside to close. */}
      <div className="fixed inset-0 z-50" onClick={close} aria-hidden="true" />
      <div
        ref={scope}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="fixed z-[51] overflow-hidden bg-sf border border-bd text-tx"
        style={{ boxShadow: "0 30px 80px rgba(0,0,0,.55)" }}
      >
        <div className="h-full overflow-y-auto p-6 sm:p-8 flex flex-col gap-7">
          <MotionDiv {...reveal(grown, 0, reduced)} className="flex items-start gap-4 pr-12">
            <div className="flex-1 min-w-0">
              <div className="text-[13px] font-medium text-mu mb-2">{catLabel(market.category)}</div>
              <h2 id={titleId} className="m-0 text-[clamp(22px,3vw,30px)] font-[650] tracking-[-0.03em] leading-[1.2]">{market.title}</h2>
            </div>
          </MotionDiv>
          <Probabilities market={market} prices={prices} shown={grown} reduced={reduced} />
        </div>
        {/* Always visible, so the panel can be closed mid-animation. */}
        <button
          data-close
          onClick={close}
          aria-label="Close"
          className="absolute top-4 right-4 w-9 h-9 rounded-full border border-bd bg-sf2 text-tx2 hover:text-tx flex items-center justify-center cursor-pointer"
        >
          <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M1 1l12 12M13 1L1 13" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
        </button>
      </div>
    </>
  );
}

const px = (b) => ({ left: `${b.left}px`, top: `${b.top}px`, width: `${b.width}px`, height: `${b.height}px`, borderRadius: `${b.borderRadius}px` });
