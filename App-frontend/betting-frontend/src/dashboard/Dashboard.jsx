import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { MotionConfig, motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { useAuth } from "../auth/AuthContext.jsx";
import { useWallet, userIdOf } from "../lib/wallet.jsx";
import { getJSON, pageItems } from "../lib/markets.js";
import { fmt, fmtPzc } from "../lib/format.js";
import rankImages, { RANK_KEYS, computeRank, formatRank, rankProgress } from "../lib/rankImages.js";
import { SiteFooter } from "../components/ui.jsx";
import { AnimatedNumber } from "../components/motionComponents/AnimatedNumber.jsx";
import { Pop } from "../components/motionComponents/Pop.jsx";
import { isOpenPosition, totals } from "../lib/positions.js";
import DashboardOverview, { LoadError } from "./DashboardOverview.jsx";

// [greeting, what follows the username]
const GREETINGS = [
  ["Welcome back,", ""],
  ["Good to see you,", ""],
  ["Hey there,", ""],
  ["Trust your instincts,", ""],
  ["Let’s make some calls,", ""],
  ["Ready to call it,", "?"],
  ["What’s your next call,", "?"],
  ["Back for more,", "?"],
];

// The last one shown, so the same greeting never comes up twice in a row.
let lastShown = null;
function pickGreeting() {
  const choices = GREETINGS.filter((g) => g !== lastShown);
  return choices[Math.floor(Math.random() * choices.length)];
}

const Fill = motion.div;

// Below this height the greeting may not fit on screen, so it scrolls away instead of
// staying put and fading. Keep in step with the min-height query on the section.
const MIN_PIN_HEIGHT = 600;

/** Fades its content out as the page scrolls between two points, in screen heights. */
function FadeOnScroll({ from, to, className, children }) {
  const { scrollY } = useScroll();
  const reduced = useReducedMotion();
  const gone = useTransform(scrollY, (y) =>
    window.innerHeight < MIN_PIN_HEIGHT ? 0 : Math.max(0, Math.min(1, (y / window.innerHeight - from) / (to - from)))
  );
  const opacity = useTransform(gone, (g) => 1 - g);
  const visibility = useTransform(gone, (g) => (g === 1 ? "hidden" : "visible"));
  const y = useTransform(gone, (g) => (reduced ? 0 : g * -48));
  const scale = useTransform(gone, (g) => (reduced ? 1 : 1 - g * 0.12));
  return <Fill style={{ opacity, visibility, y, scale }} className={className}>{children}</Fill>;
}

/** How far through the current rank, and what comes next. */
function RankProgress({ points }) {
  const { have, need, pct, isMax } = rankProgress(points);
  const next = isMax ? null : formatRank(RANK_KEYS[RANK_KEYS.indexOf(computeRank(points)) + 1]);
  const label = isMax ? "Top rank reached" : `${fmt(have)} / ${fmt(need)} XP`;
  return (
    <div className="w-[240px]">
      <div
        role="progressbar"
        aria-label="Rank progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(pct)}
        aria-valuetext={next ? `${label} to ${next}` : label}
        className="h-2 rounded-full bg-bd overflow-hidden"
      >
        <MotionConfig reducedMotion="user">
          <Fill
            initial={{ scaleX: 0 }}
            animate={{ scaleX: pct / 100 }}
            transition={{ duration: 1, delay: 0.4, ease: "easeOut" }}
            className="h-full origin-left bg-[linear-gradient(90deg,var(--pr),var(--yes))]"
          />
        </MotionConfig>
      </div>
      <div className="mt-2 text-[13px] text-mu">
        {next ? <><AnimatedNumber quick>{label}</AnimatedNumber> to {next}</> : label}
      </div>
    </div>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const { balance, failed: walletFailed, refresh: refreshWallet } = useWallet();
  const userId = userIdOf(user);
  const overview = useRef(null);
  const reduced = useReducedMotion();
  const [picked] = useState(pickGreeting);
  const [greeting, end] = picked;
  // Each is null until it loads, and has its own `failed` flag.
  const [positions, setPositions] = useState(null);
  const [rank, setRank] = useState(null);
  const [failed, setFailed] = useState({});

  const load = useCallback((key, promise, set) => {
    setFailed((f) => ({ ...f, [key]: false }));
    promise.then(set).catch(() => setFailed((f) => ({ ...f, [key]: true })));
  }, []);
  const loadPositions = useCallback(() => load("positions", getJSON("/api/v1/positions/me").then(pageItems), setPositions), [load]);
  const loadRank = useCallback(() => { if (userId) load("rank", getJSON(`/api/v1/ranks/${userId}`), setRank); }, [load, userId]);

  useEffect(() => { lastShown = picked; }, [picked]);
  useEffect(() => { loadPositions(); }, [loadPositions]);
  useEffect(() => { loadRank(); }, [loadRank]);

  const retryValue = () => {
    if (failed.positions) loadPositions();
    if (walletFailed) refreshWallet();
  };

  // Cash plus open positions; unknown until both have loaded.
  const value = balance === null || !positions ? null : balance + totals(positions.filter(isOpenPosition)).value;
  const points = Number(rank?.overallPoints) || 0;
  const rankKey = rank && computeRank(points);

  return (
    <>
    <main>
      {/* Fills the screen (below the 61px top bar where there is one) and stays put while the
          overview scrolls up over it. The lowest part fades first, before the overview reaches it. */}
      <section className="relative [@media(min-height:600px)]:sticky top-[61px] lg:top-0 min-h-[calc(100svh-61px)] lg:min-h-[100svh] max-w-page mx-auto px-6 py-9 flex flex-col items-center justify-center gap-10 text-center">
      <FadeOnScroll from={0.16} to={0.44} className="max-w-full">
      <Pop className="max-w-full">
        <h1 className="m-0 text-[clamp(28px,4vw,44px)] font-[750] tracking-[-0.035em] leading-tight [overflow-wrap:anywhere]">
          <span className="text-mu">{greeting}</span> {user?.username}{end}
        </h1>
      </Pop>
      </FadeOnScroll>

      {/* The rank and value pop in once they load; their space is held so nothing jumps. */}
      <FadeOnScroll from={0.1} to={0.36} className="min-h-[216px] flex items-center justify-center">
        {rankKey ? (
          <Pop delay={0.15} className="flex flex-col items-center gap-3">
            <img src={rankImages[rankKey]} alt="" className="block w-[104px]" />
            <div className="text-2xl font-[650] tracking-[-0.03em]">{formatRank(rankKey)}</div>
            <RankProgress points={points} />
          </Pop>
        ) : failed.rank ? (
          <Pop><LoadError onRetry={loadRank}>Your rank couldn’t be loaded.</LoadError></Pop>
        ) : null}
      </FadeOnScroll>

      <FadeOnScroll from={0.03} to={0.27} className="min-h-[104px] flex items-center justify-center">
        {value !== null ? (
          <Pop delay={0.3}>
            <div className="text-[15px] text-mu mb-2">Portfolio value</div>
            <div className="flex items-baseline justify-center gap-2.5 flex-wrap">
              <span className="font-mono text-[clamp(44px,8vw,80px)] font-semibold tracking-[-0.05em] leading-none"><AnimatedNumber>{fmtPzc(value)}</AnimatedNumber></span>
              <span className="text-[17px] text-mu">PZC</span>
            </div>
          </Pop>
        ) : failed.positions || walletFailed ? (
          <Pop><LoadError onRetry={retryValue}>Your portfolio value couldn’t be loaded.</LoadError></Pop>
        ) : null}
      </FadeOnScroll>

      <FadeOnScroll from={0} to={0.1} className="absolute bottom-5 [@media(max-height:699px)]:hidden">
        <button
          onClick={() => overview.current.scrollIntoView({ behavior: reduced ? "auto" : "smooth" })}
          aria-label="Show positions, top 3 and open markets"
          className="w-11 h-11 p-0 rounded-full border-0 bg-transparent text-mu hover:text-tx flex items-center justify-center cursor-pointer transition-colors"
        >
          <ChevronDown size={24} aria-hidden="true" />
        </button>
      </FadeOnScroll>
      </section>

      {/* The veil quiets the stars behind the text, since these sections have no panels. */}
      <div ref={overview} className="relative isolate min-h-[calc(100svh-61px)] lg:min-h-[100svh] scroll-mt-[61px] lg:scroll-mt-0">
        <div aria-hidden="true" className="absolute inset-0 -z-10 bg-[linear-gradient(to_bottom,transparent,color-mix(in_oklab,var(--bg)_78%,transparent)_140px,color-mix(in_oklab,var(--bg)_78%,transparent)_calc(100%_-_60px),transparent)]" />
        <DashboardOverview userId={userId} positions={positions} positionsFailed={failed.positions} onRetryPositions={loadPositions} />
      </div>
    </main>
    <SiteFooter />
    </>
  );
}
