// /storm-test: the Pryzm storm video (glass "PRYZM" lit by lightning, built into
// the footage), canvas rain, and endless rows of market cards in dark theme that
// slide in alternating directions. Scrolling down brings in new rows at the bottom
// while old ones fade out at the top. With reduced motion on, it shows a still
// frame, no rain, and rows you can swipe instead of rows that slide.
//
// Layers, back to front. The video is a fixed, full-screen background: nothing
// on the page moves or resizes it. Put new content in the content layer.
//   z-0   background: video (or still) + 45% dark overlay
//   z-10  rain canvas
//   z-20  content: cards and anything else
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { motion, useScroll, useTransform } from "framer-motion";
import { MarketCard } from "../components/ui.jsx";
import RainCanvas from "../components/RainCanvas.jsx";
import { InfiniteSlider } from "../components/motionComponents/InfiniteSlider.jsx";
import { FIXTURE_MARKETS, FIXTURE_PRICES, FIXTURE_TRADES } from "../fixtures/markets.js";
import { STORM_MARKETS, STORM_PRICES, STORM_VOLUME } from "../fixtures/stormMarkets.js";
import { isOpenListing, summarize } from "../lib/markets.js";

// pryzm-storm-desktop.mp4 with its last 0.75s crossfaded into the start, so the loop has no visible seam.
const VIDEO = "/storm/pryzm-storm-desktop-loop.mp4";
const POSTER = "/storm/pryzm-storm-desktop-poster.jpg"; // first frame of the loop
const STILL = "/storm/pryzm-storm-desktop-still.jpg"; // a frame with the title lit, for reduced motion

const CARD_W = 320;
const CARD_H = 248; // fixed so every row is the same height, which keeps scrolling math simple
const GAP = 20;
const ROW_H = CARD_H + GAP;
const PER_ROW = 8;
const FIRST_ROWS = 4; // rows on the page before any scrolling
const AHEAD = 3; // rows kept ready below the screen, so the page always has more to scroll to
const BUFFER = 1; // rows kept mounted just outside the screen, above and below

// Every card the rows draw from: the new storm markets plus the open landing-page markets.
const POOL = [
  ...STORM_MARKETS.map((m) => ({ market: m, summary: summarize(m, STORM_PRICES[m.id], [{ totalAmount: STORM_VOLUME[m.id] }]) })),
  ...FIXTURE_MARKETS.filter(isOpenListing).map((m) => ({ market: m, summary: summarize(m, FIXTURE_PRICES[m.id], FIXTURE_TRADES[m.id]) })),
];
// Row i starts 7 cards further into the pool than row i-1, so neighbouring rows differ.
const rowItems = (i) => Array.from({ length: PER_ROW }, (_, k) => POOL[(i * 7 + k) % POOL.length]);
const rainTargets = () => document.querySelectorAll("[data-rain-target]");
const MotionDiv = motion.div;


const REDUCED = "(prefers-reduced-motion: reduce)";
function usePrefersReducedMotion() {
  return useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia(REDUCED);
      mq.addEventListener("change", cb);
      return () => mq.removeEventListener("change", cb);
    },
    () => window.matchMedia(REDUCED).matches
  );
}

function StormBackground({ still }) {
  const videoRef = useRef(null);

  // Set muted on the element itself so browsers allow autoplay.
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    v.muted = true;
    v.play().catch(() => { /* autoplay blocked: the poster stays up */ });
  }, [still]);

  return (
    <div className="fixed inset-0 z-0 overflow-hidden bg-[#0c0f1c]" aria-hidden="true">
      {/* max-w-none undoes Tailwind's base "img, video { max-width: 100% }". */}
      {still ? (
        <img src={STILL} alt="" className="absolute inset-0 w-full h-full max-w-none object-cover" />
      ) : (
        <video ref={videoRef} src={VIDEO} poster={POSTER} autoPlay muted loop playsInline preload="auto" className="absolute inset-0 w-full h-full max-w-none object-cover" />
      )}
      <div className="absolute inset-0 bg-black/45" />
    </div>
  );
}

function Card({ market, summary }) {
  return (
    <div data-rain-target className="flex-none [&>a]:h-full" style={{ width: CARD_W, height: CARD_H }}>
      <MarketCard market={market} summary={summary} />
    </div>
  );
}

/** One row. It fades in rising from the bottom of the screen and fades out near the top. */
function MarketRow({ index, reduced }) {
  const ref = useRef(null);
  const items = useMemo(() => rowItems(index), [index]);
  // 0 when the row's top reaches the bottom of the screen, 1 when its bottom leaves the top.
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const opacity = useTransform(scrollYProgress, [0, 0.14, 0.72, 0.9], [0, 1, 1, 0]);
  const y = useTransform(scrollYProgress, [0, 0.14], [36, 0]);

  const cards = items.map(({ market, summary }) => <Card key={market.id} market={market} summary={summary} />);
  return (
    <MotionDiv ref={ref} className="absolute inset-x-0" style={{ top: index * ROW_H, height: CARD_H, ...(reduced ? {} : { opacity, y }) }}>
      {reduced ? (
        <div className="flex h-full px-6 overflow-x-auto pz-scroll-x" style={{ gap: GAP }}>{cards}</div>
      ) : (
        <InfiniteSlider gap={GAP} speed={28 + (index % 3) * 8} speedOnHover={6} reverse={index % 2 === 1} className="h-full">
          {cards}
        </InfiniteSlider>
      )}
    </MotionDiv>
  );
}

/** Endless rows: only the rows near the screen are mounted, and more are added as you scroll down. */
function MarketRows({ reduced }) {
  const ref = useRef(null);
  const [view, setView] = useState({ first: 0, last: FIRST_ROWS - 1 });
  const [total, setTotal] = useState(FIRST_ROWS + AHEAD);

  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      const top = ref.current.getBoundingClientRect().top; // rows container, relative to the screen
      const first = Math.max(0, Math.floor(-top / ROW_H) - BUFFER);
      const last = Math.max(FIRST_ROWS - 1, Math.ceil((window.innerHeight - top) / ROW_H) + BUFFER);
      setView((v) => (v.first === first && v.last === last ? v : { first, last }));
      setTotal((t) => Math.max(t, last + 1 + AHEAD));
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  const rows = [];
  for (let i = view.first; i <= Math.min(view.last, total - 1); i++) rows.push(<MarketRow key={i} index={i} reduced={reduced} />);
  return (
    <section ref={ref} aria-label="Markets" className="relative" style={{ height: total * ROW_H }}>
      {rows}
    </section>
  );
}

export default function StormTest() {
  const reduced = usePrefersReducedMotion();

  return (
    <div data-theme="dark" className="relative min-h-[calc(100vh-60px)] text-tx">
      <StormBackground still={reduced} />
      {!reduced && (
        <div className="fixed inset-0 z-10 pointer-events-none">
          <RainCanvas targets={rainTargets} live />
        </div>
      )}
      <main className="relative z-20 pb-16">
        <h1 className="sr-only">Pryzm</h1>
        {/* The first screen shows the storm's title; the rows start under it. */}
        <div className="h-[58svh]" />
        <MarketRows reduced={reduced} />
      </main>
    </div>
  );
}
