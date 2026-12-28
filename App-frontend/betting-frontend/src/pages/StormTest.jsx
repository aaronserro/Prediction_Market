// /storm-test: the Pryzm storm video (glass "PRYZM" lit by lightning, built into
// the footage), canvas rain, and five rows of market cards in dark theme that
// slide in alternating directions. Rows fade in from the bottom of the screen and
// fade out near the top as you scroll. With reduced motion on, it shows a still
// frame, no rain, and rows you can swipe instead of rows that slide.
//
// Layers, back to front. The video is a fixed, full-screen background: nothing
// on the page moves or resizes it. Put new content in the content layer.
//   z-0   background: video (or still) + 45% dark overlay
//   z-10  rain canvas
//   z-20  content: cards and anything else
//   z-30  market switcher, docked at the bottom while a market is open
import { useCallback, useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { motion, useScroll, useTransform } from "framer-motion";
import { MarketCard } from "../components/ui.jsx";
import RainCanvas from "../components/RainCanvas.jsx";
import MarketDetail from "./MarketDetail.jsx";
import { InfiniteSlider } from "../components/motionComponents/InfiniteSlider.jsx";
import { FIXTURE_MARKETS, FIXTURE_PRICES, FIXTURE_TRADES } from "../fixtures/markets.js";
import { STORM_MARKETS, STORM_PRICES, STORM_TRADES } from "../fixtures/stormMarkets.js";
import { isOpenListing, summarize } from "../lib/markets.js";

// pryzm-storm-desktop.mp4 with its last 0.75s crossfaded into the start, so the loop has no visible seam.
const VIDEO = "/storm/pryzm-storm-desktop-loop.mp4";
const POSTER = "/storm/pryzm-storm-desktop-poster.jpg"; // first frame of the loop
const STILL = "/storm/pryzm-storm-desktop-still.jpg"; // a frame with the title lit, for reduced motion

const CARD_W = 336;
const CARD_H = 256; // fixed so every row is the same height, which keeps scrolling math simple
const GAP = 24;
const ROW_H = CARD_H + GAP;
const PER_ROW = 8;
const ROWS = 5;

// Every card the rows draw from: the new storm markets plus the open landing-page markets.
const POOL = [
  ...STORM_MARKETS.map((m) => ({ market: m, summary: summarize(m, STORM_PRICES[m.id], STORM_TRADES[m.id]) })),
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

function StormBackground({ still, dim }) {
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
      {/* Darker while a market panel is open; the storm keeps playing. */}
      <div className={`absolute inset-0 bg-black transition-opacity duration-300 ${dim ? "opacity-60" : "opacity-45"}`} />
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_22%_18%,rgba(70,130,255,.22),transparent_44%),radial-gradient(circle_at_82%_72%,rgba(80,255,210,.16),transparent_38%)]" />
    </div>
  );
}

function Card({ market, summary, onOpen, current }) {
  return (
    <div data-rain-target data-market-id={market.id} className={`flex-none [&>a]:h-full rounded-[14px] transition-shadow ${current ? "shadow-[0_0_0_2px_var(--pr),0_0_28px_-4px_var(--pr)]" : ""}`} style={{ width: CARD_W, height: CARD_H }}>
      <MarketCard market={market} summary={summary} onOpen={onOpen} variant="storm" />
    </div>
  );
}

/** One row. It fades in rising from the bottom of the screen and fades out near the top. */
function MarketRow({ index, reduced, onOpen, currentId }) {
  const ref = useRef(null);
  const items = useMemo(() => rowItems(index), [index]);
  // 0 when the row's top reaches the bottom of the screen, 1 when its bottom leaves the top.
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const opacity = useTransform(scrollYProgress, [0, 0.14, 0.72, 0.9], [0, 1, 1, 0]);
  const y = useTransform(scrollYProgress, [0, 0.14], [36, 0]);

  const cards = items.map(({ market, summary }) => <Card key={market.id} market={market} summary={summary} onOpen={onOpen} current={market.id === currentId} />);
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

/** The five rows, stacked; each slides sideways and fades in and out as it scrolls past. */
function MarketRows({ reduced, onOpen, currentId }) {
  return (
    <section aria-label="Markets" className="relative" style={{ height: ROWS * ROW_H - GAP }}>
      {Array.from({ length: ROWS }, (_, i) => <MarketRow key={i} index={i} reduced={reduced} onOpen={onOpen} currentId={currentId} />)}
    </section>
  );
}

const pctOf = ({ summary }) =>
  summary.binary ? `${summary.yes ?? "—"}%` : `${summary.rows[0]?.label ?? ""} ${summary.rows[0]?.pct ?? "—"}%`;

/**
 * While a market is open: every market in one sliding strip at the bottom of the
 * screen, plus previous/next, so switching never needs scrolling back to the rows.
 * The strip slows right down under the pointer; with reduced motion it's a list you swipe.
 */
function MarketDock({ currentId, reduced }) {
  const navigate = useNavigate();
  const at = POOL.findIndex((x) => x.market.id === currentId);
  const step = (d) => navigate(`/storm-test/${POOL[(at + d + POOL.length) % POOL.length].market.id}`);
  const listRef = useRef(null);

  // Reduced motion: keep the open market's chip in view.
  useEffect(() => {
    if (reduced) listRef.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [reduced, currentId]);

  const chips = POOL.map((x) => {
    const on = x.market.id === currentId;
    return (
      <Link
        key={x.market.id}
        to={`/storm-test/${x.market.id}`}
        aria-current={on ? "page" : undefined}
        className={`flex-none flex items-center gap-2.5 h-11 px-3.5 rounded-xl border text-[13px] transition-colors ${
          on ? "bg-[color-mix(in_oklab,var(--pr)_22%,transparent)] border-[color-mix(in_oklab,var(--pr)_45%,transparent)] text-tx" : "bg-white/[0.04] border-white/10 text-tx2 hover:bg-white/10 hover:text-tx"
        }`}
      >
        <span className="max-w-[230px] truncate">{x.market.title}</span>
        <span className={`font-mono font-semibold whitespace-nowrap ${on ? "text-prt" : "text-tx"}`}>{pctOf(x)}</span>
      </Link>
    );
  });
  const arrow = "flex-none w-11 h-11 grid place-items-center rounded-xl border border-white/10 bg-white/[0.04] text-tx2 hover:bg-white/10 hover:text-tx cursor-pointer transition-[transform,background-color] active:scale-95";

  return (
    <MotionDiv
      initial={reduced ? false : { y: 90, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ type: "spring", bounce: 0.15, duration: 0.5 }}
      className="fixed inset-x-0 bottom-0 z-30 border-t border-white/10 bg-[linear-gradient(180deg,rgba(7,8,16,.66),rgba(5,6,12,.9))] backdrop-blur-md"
    >
      <nav aria-label="Switch market" className="flex items-center gap-2.5 px-4 py-2.5">
        <button type="button" onClick={() => step(-1)} className={arrow} aria-label={`Previous market: ${POOL[(at - 1 + POOL.length) % POOL.length].market.title}`}>‹</button>
        <div ref={listRef} className="flex-1 min-w-0 overflow-hidden">
          {reduced ? (
            <div className="flex gap-2 overflow-x-auto pz-scroll-x">{chips}</div>
          ) : (
            <InfiniteSlider gap={8} speed={22} speedOnHover={3}>{chips}</InfiniteSlider>
          )}
        </div>
        <button type="button" onClick={() => step(1)} className={arrow} aria-label={`Next market: ${POOL[(at + 1) % POOL.length].market.title}`}>›</button>
      </nav>
    </MotionDiv>
  );
}

export default function StormTest() {
  const reduced = usePrefersReducedMotion();
  const { marketId } = useParams();
  const navigate = useNavigate();

  // Like the landing page, a card opens the market's page: here it shows in the space
  // above the rows (/storm-test/:marketId) instead of leaving the storm.
  const openMarket = useCallback((market) => navigate(`/storm-test/${market.id}`), [navigate]);
  useEffect(() => {
    if (marketId) window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
  }, [marketId, reduced]);

  return (
    <div data-theme="dark" className="relative min-h-[calc(100vh-60px)] text-tx">
      <StormBackground still={reduced} dim={Boolean(marketId)} />
      {!reduced && (
        <div className="fixed inset-0 z-10 pointer-events-none">
          <RainCanvas targets={rainTargets} live />
        </div>
      )}
      <main className={`relative z-20 ${marketId ? "pb-28" : "pb-16"}`}>
        {marketId ? (
          <div className="pb-6">
            <div className="max-w-page mx-auto px-6 pt-5 -mb-4">
              <Link to="/storm-test" className="text-[13px] text-mu hover:text-tx">← Back to the storm</Link>
            </div>
            {/* No key: switching markets keeps the page mounted, so it swaps content instead of flashing a spinner. */}
            <MarketDetail embedded basePath="/storm-test" reduced={reduced} />
          </div>
        ) : (
          <>
            <h1 className="sr-only">Pryzm</h1>
            {/* The first screen shows the storm's title; the rows start under it. */}
            <section className="max-w-page mx-auto px-6 pt-[16svh] pb-[18svh]">
              <MotionDiv
                initial={reduced ? false : { opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.7, ease: [0.2, 0.8, 0.2, 1] }}
                className="max-w-[740px] rounded-3xl border border-white/20 bg-[linear-gradient(180deg,rgba(8,11,22,.58),rgba(7,9,16,.82))] shadow-[inset_0_1px_0_rgba(255,255,255,.14),0_34px_72px_-42px_rgba(0,0,0,.95)] backdrop-blur-md px-7 py-7"
              >
                <p className="m-0 text-[12px] uppercase tracking-[0.22em] text-[#c2d2ff]">Pryzm Storm Markets</p>
                <h2 className="m-0 mt-2 text-[clamp(34px,6.2vw,62px)] leading-[0.95] tracking-[-0.04em] font-[680]">
                  Trade the weather.
                  <br />
                  Price the chaos.
                </h2>
                <p className="m-0 mt-4 max-w-[64ch] text-[15.5px] leading-[1.65] text-[#d3dcff]">
                  Live storm scenarios with animated market lanes. Open any card to dive into an upgraded charting and trading view, then switch markets instantly from the dock.
                </p>
              </MotionDiv>
            </section>
          </>
        )}
        {!marketId && <MarketRows reduced={reduced} onOpen={openMarket} currentId={marketId} />}
      </main>
      {marketId && <MarketDock currentId={marketId} reduced={reduced} />}
    </div>
  );
}
