// The second half of the dashboard, which animates in as the greeting fades away:
// open positions, the top 3 and open markets. No panels: the data itself is the decoration.
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { MotionConfig, motion } from "framer-motion";
import { AnimatedNumber } from "../components/motionComponents/AnimatedNumber.jsx";
import { Pop } from "../components/motionComponents/Pop.jsx";
import { OutcomePill, Spinner } from "../components/ui.jsx";
import { catLabel, fmt, fmtPzc, fmtShortDate, signed, signedPct, signedPzc, toTime } from "../lib/format.js";
import { fetchMarkets, getJSON, pageItems, summarize, useMarketData } from "../lib/markets.js";
import { isOpenPosition, positionStats } from "../lib/positions.js";
import rankImages, { computeRank, formatRank } from "../lib/rankImages.js";

const MAX_POSITIONS = 4;
const MAX_MARKETS = 6;

const Bar = motion.div;
const ONCE = { once: true, amount: 0.3 };
const clampPct = (n) => Math.max(0, Math.min(100, n));

/** A failed load says so, so it never looks like an empty account. */
export function LoadError({ children, onRetry }) {
  return (
    <div role="alert" className="text-[14px] text-no">
      {children}{" "}
      <button onClick={onRetry} className="p-0 border-0 bg-transparent text-[14px] font-medium text-pr hover:text-prh underline cursor-pointer">
        Try again
      </button>
    </div>
  );
}

function SectionHead({ title, to, link }) {
  return (
    <div className="flex items-baseline justify-between gap-4 mb-5">
      <h2 className="m-0 text-[24px] font-[750] tracking-[-0.03em] leading-tight">{title}</h2>
      <Link to={to} className="group flex-none inline-flex items-center gap-1.5 text-[13.5px] font-medium text-tx2 hover:text-pr transition-colors">
        {link}
        <ArrowRight size={14} aria-hidden="true" className="transition-transform group-hover:translate-x-0.5" />
      </Link>
    </div>
  );
}

/* ── positions ──────────────────────────────────────────────────────── */
/** Where the price was when they bought (tick) and where it is now (dot), from 0 to 1 PZC. */
function PriceTrack({ avg, now, up }) {
  const from = clampPct(avg);
  const to = clampPct(now);
  const color = up ? "var(--yes)" : "var(--no)";
  return (
    <div>
      <div aria-hidden="true" className="relative h-3">
        <div className="absolute inset-x-0 top-1/2 h-px bg-bd2" />
        <Bar
          initial={{ scaleX: 0 }}
          whileInView={{ scaleX: 1 }}
          viewport={ONCE}
          transition={{ duration: 0.8, delay: 0.3, ease: "easeOut" }}
          className="absolute top-1/2 h-[3px] -mt-px"
          style={{ left: `${Math.min(from, to)}%`, width: `${Math.abs(to - from)}%`, background: color, originX: to >= from ? 0 : 1 }}
        />
        <div className="absolute inset-y-0 w-px bg-mu" style={{ left: `${from}%` }} />
        <div
          className="absolute top-1/2 w-[9px] h-[9px] -mt-[4.5px] -ml-[4.5px] rounded-full"
          style={{ left: `${to}%`, background: color, boxShadow: `0 0 10px ${color}` }}
        />
      </div>
      <div className="mt-1 flex justify-between text-[12px] text-mu">
        <span>Paid <span className="font-mono">{fmtPzc(avg)}</span></span>
        <span>Now <span className="font-mono text-tx2">{fmtPzc(now)}</span></span>
      </div>
    </div>
  );
}

function Position({ position }) {
  const s = positionStats(position);
  const up = s.pl >= 0;
  return (
    <Link
      to={`/markets/${position.marketId}`}
      className="group grid grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)_132px] items-center gap-x-6 gap-y-3 py-4 border-b border-bd last:border-b-0 text-tx"
    >
      <div className="min-w-0">
        <div className="line-clamp-2 leading-[1.35] text-[15.5px] font-semibold tracking-[-0.01em] group-hover:text-pr transition-colors">{position.marketTitle || "Market"}</div>
        <div className="mt-1.5 flex items-center gap-2 text-[12.5px] text-mu">
          <span className="min-w-0"><OutcomePill label={position.outcomeName || "Outcome"} /></span>
          <span className="flex-none">{fmt(s.qty)} share{s.qty === 1 ? "" : "s"}</span>
        </div>
      </div>
      <div className="order-last col-span-2 sm:order-none sm:col-span-1"><PriceTrack avg={s.avg} now={s.now} up={up} /></div>
      <div className="text-right">
        <div className="font-mono text-[20px] font-semibold tracking-[-0.03em] leading-tight"><AnimatedNumber>{fmtPzc(s.value)}</AnimatedNumber></div>
        <div className={`mt-0.5 flex justify-end gap-2 font-mono text-[12.5px] font-medium ${up ? "text-yes" : "text-no"}`}>
          <AnimatedNumber>{signedPzc(s.pl)}</AnimatedNumber>
          <AnimatedNumber>{signedPct(s.plPct)}</AnimatedNumber>
        </div>
      </div>
    </Link>
  );
}

function Positions({ positions, failed, onRetry }) {
  const open = useMemo(
    () => positions && positions.filter(isOpenPosition).sort((a, b) => positionStats(b).value - positionStats(a).value),
    [positions],
  );
  return (
    <>
      <SectionHead title="Your positions" to="/portfolio" link={open?.length > MAX_POSITIONS ? `All ${open.length}` : "Portfolio"} />
      {open?.length ? (
        <div className="-mt-3">
          {open.slice(0, MAX_POSITIONS).map((p) => <Position key={`${p.marketId}-${p.outcomeId}`} position={p} />)}
        </div>
      ) : open ? (
        <p className="m-0 text-[14.5px] text-mu">Nothing open yet. Buy shares in a market and they’ll show up here.</p>
      ) : failed ? (
        <LoadError onRetry={onRetry}>Your positions couldn’t be loaded.</LoadError>
      ) : <Spinner />}
    </>
  );
}

/* ── top 3 ──────────────────────────────────────────────────────────── */
// Laid out 2nd, 1st, 3rd. Each stands on a beam of light; taller is higher.
const STEPS = [
  { order: "order-2", height: 196, color: "var(--am)", delay: 0.45 },
  { order: "order-1", height: 148, color: "var(--pr)", delay: 0.3 },
  { order: "order-3", height: 112, color: "var(--star-aqua)", delay: 0.15 },
];

function Podium({ entry, step, isYou }) {
  const { order, height, color, delay } = step;
  const rank = computeRank(entry.overallPoints);
  return (
    <Bar
      initial={{ opacity: 0, y: height / 2 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ type: "spring", bounce: 0.25, duration: 0.9, delay }}
      className={`${order} min-w-0 flex flex-col items-center text-center`}
    >
      <img src={rankImages[rank]} alt={formatRank(rank)} className="block w-11" />
      <div className="mt-2 max-w-full truncate text-[14.5px] font-semibold">{entry.username}</div>
      {isYou && <div className="text-[12px] font-medium text-prt">You</div>}
      <div
        className="relative mt-3 w-full overflow-hidden"
        style={{ height, background: `linear-gradient(to bottom, color-mix(in oklab, ${color} 42%, transparent), transparent)` }}
      >
        <div className="absolute inset-x-0 top-0 h-[3px]" style={{ background: color, boxShadow: `0 0 18px ${color}` }} />
        <div className="pt-4 text-[44px] font-[750] tracking-[-0.05em] leading-none">{entry.position}</div>
        <div className={`mt-1.5 font-mono text-[13px] font-semibold ${entry.overallPoints < 0 ? "text-no" : "text-tx2"}`}>
          <AnimatedNumber>{signed(entry.overallPoints)}</AnimatedNumber>
        </div>
      </div>
    </Bar>
  );
}

function TopThree({ userId }) {
  const [entries, setEntries] = useState(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(() => {
    setFailed(false);
    getJSON("/api/v1/ranks/leaderboard?page=0&size=3")
      .then((r) => setEntries(pageItems(r).sort((a, b) => a.position - b.position).slice(0, 3)))
      .catch(() => setFailed(true));
  }, []);
  useEffect(() => { load(); }, [load]);

  return (
    <>
      <SectionHead title="Top 3" to="/leaderboard" link="Leaderboard" />
      {entries?.length ? (
        <div className="grid grid-cols-3 items-end gap-1.5">
          {entries.map((e, i) => <Podium key={e.userId} entry={e} step={STEPS[i]} isYou={Number(e.userId) === Number(userId)} />)}
        </div>
      ) : entries ? (
        <p className="m-0 text-[14.5px] text-mu">No rankings yet. They start once markets are settled.</p>
      ) : failed ? (
        <LoadError onRetry={load}>The leaderboard couldn’t be loaded.</LoadError>
      ) : <Spinner />}
    </>
  );
}

/* ── open markets ───────────────────────────────────────────────────── */
/** The line across the top is the chance itself, filled that far. */
function Market({ market, prices }) {
  const s = summarize(market, prices);
  const top = s.binary ? { pct: s.yes, label: "Yes" } : { pct: s.rows[0]?.pct ?? null, label: s.rows[0]?.label };
  return (
    <Link to={`/markets/${market.id}`} className="group block text-tx">
      <div aria-hidden="true" className="relative h-[3px] bg-bd">
        <Bar
          initial={{ scaleX: 0 }}
          whileInView={{ scaleX: clampPct(top.pct ?? 0) / 100 }}
          viewport={{ once: true }}
          transition={{ duration: 1, delay: 0.25, ease: "easeOut" }}
          className="pz-hue absolute inset-0 origin-left"
        />
      </div>
      <div className="flex items-start justify-between gap-5 pt-3.5">
        <div className="min-w-0">
          <div className="text-[12.5px] text-mu">{catLabel(market.category)} · Closes {fmtShortDate(market.endDate)}</div>
          <div className="mt-1.5 text-[16px] font-semibold leading-[1.35] tracking-[-0.01em] line-clamp-2 group-hover:text-pr transition-colors">{market.title}</div>
        </div>
        <div className="flex-none max-w-[110px] text-right">
          <div className="font-mono text-[34px] font-semibold tracking-[-0.05em] leading-none"><AnimatedNumber quick>{top.pct ?? "—"}%</AnimatedNumber></div>
          {top.label && <div className="mt-1 truncate text-[12.5px] text-mu">{top.label}</div>}
        </div>
      </div>
    </Link>
  );
}

function OpenMarkets() {
  const [markets, setMarkets] = useState(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(() => {
    setFailed(false);
    fetchMarkets().then(setMarkets).catch(() => setFailed(true));
  }, []);
  useEffect(() => { load(); }, [load]);

  // The ones closing soonest, so only these need their prices loaded.
  const shown = useMemo(() => {
    const closes = (m) => toTime(m.endDate) || Infinity;
    return (markets || [])
      .filter((m) => m.status === "ACTIVE" && closes(m) > Date.now())
      .sort((a, b) => closes(a) - closes(b))
      .slice(0, MAX_MARKETS);
  }, [markets]);
  const { prices } = useMarketData(shown);

  return (
    <>
      <Pop inView><SectionHead title="Open markets" to="/markets" link="All markets" /></Pop>
      {shown.length ? (
        <div className="grid gap-x-10 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((m, i) => (
            <Pop key={m.id} inView delay={(i % 3) * 0.08} className="min-w-0"><Market market={m} prices={prices[m.id]} /></Pop>
          ))}
        </div>
      ) : markets ? (
        <p className="m-0 text-[14.5px] text-mu">No markets are open right now.</p>
      ) : failed ? (
        <LoadError onRetry={load}>Markets couldn’t be loaded.</LoadError>
      ) : <Spinner />}
    </>
  );
}

export default function DashboardOverview({ userId, positions, positionsFailed, onRetryPositions }) {
  return (
    <MotionConfig reducedMotion="user">
      <div className="max-w-page mx-auto px-6 pt-24 pb-24 grid gap-x-16 gap-y-16 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <Pop as="section" inView className="min-w-0">
          <Positions positions={positions} failed={positionsFailed} onRetry={onRetryPositions} />
        </Pop>
        <Pop as="section" inView delay={0.12} className="min-w-0"><TopThree userId={userId} /></Pop>
        <section className="min-w-0 lg:col-span-2"><OpenMarkets /></section>
      </div>
    </MotionConfig>
  );
}
