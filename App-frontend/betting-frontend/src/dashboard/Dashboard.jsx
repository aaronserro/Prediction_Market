import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.jsx";
import { useWallet, userIdOf } from "../lib/wallet.jsx";
import { fetchMarkets, getJSON, pageItems, summarize, useMarketData } from "../lib/markets.js";
import { fmt, fmtPzc, signedPzc } from "../lib/format.js";
import rankImages, { RANK_KEYS, computeRank, formatRank, rankProgress } from "../lib/rankImages.js";
import { Chips, LiveDot, MarketCard, Page, Spinner, card } from "../components/ui.jsx";
import PositionsTable from "../components/PositionsTable.jsx";
import { AnimatedGroup } from "../components/motionComponents/AnimatedGroup.jsx";
import { isOpenPosition, totals } from "../lib/positions.js";

const CHIPS = ["All", "Politics", "Sports", "Finance", "Technology", "Entertainment"];

function Stat({ label, children, className = "", last = false }) {
  return (
    <div className={`min-w-0 px-3 sm:px-[22px] py-4 ${last ? "" : "border-r border-bd"}`}>
      <div className="text-[12.5px] text-mu mb-1">{label}</div>
      <div className={`font-mono text-[18px] font-semibold tracking-[-0.03em] ${className}`}>{children}</div>
    </div>
  );
}

/** A failed load: says so, with a way to retry, so it never looks like an empty account. */
function LoadError({ children, onRetry }) {
  return (
    <div role="alert" className="flex flex-col items-center gap-3 text-center text-[14px] text-no">
      <span>{children}</span>
      <button onClick={onRetry} className="h-9 px-3.5 border border-bd2 bg-sf text-tx text-[13.5px] font-medium cursor-pointer hover:bg-sf2">
        Try again
      </button>
    </div>
  );
}

/** `positions` is null until they load. A figure whose data is missing shows "—", never 0. */
function PortfolioCard({ balance, positions, failed, onRetry }) {
  const t = positions && totals(positions);
  const total = balance === null || !t ? null : balance + t.value;

  return (
    <div className={`${card} min-w-0 flex flex-col`}>
      {/* No portfolio-history endpoint yet, so there is no chart or change over time here. */}
      <div className="flex-1 px-[22px] py-7 flex flex-col justify-center">
        <div className="text-[14px] text-mu mb-2">Portfolio value</div>
        <div className="flex items-baseline gap-2.5 flex-wrap">
          <span className="font-mono text-[clamp(38px,5vw,56px)] font-semibold tracking-[-0.05em] leading-none">{total === null ? "—" : fmtPzc(total)}</span>
          <span className="text-[15px] text-mu">PZC</span>
        </div>
        {failed && (
          <div role="alert" className="mt-3 text-[13.5px] text-no">
            Some of your account couldn’t be loaded.{" "}
            <button onClick={onRetry} className="p-0 border-0 bg-transparent text-[13.5px] font-medium text-pr hover:text-prh underline cursor-pointer">Try again</button>
          </div>
        )}
      </div>
      <div className="grid grid-cols-3 border-t border-bd">
        <Stat label="Cash balance">{balance === null ? "—" : fmtPzc(balance)}</Stat>
        <Stat label="In positions">{t ? fmtPzc(t.value) : "—"}</Stat>
        <Stat label="Open P/L" className={t?.pl > 0 ? "text-yes" : t?.pl < 0 ? "text-no" : ""} last>{t ? signedPzc(t.pl) : "—"}</Stat>
      </div>
    </div>
  );
}

function RankCard({ rank, failed, onRetry }) {
  // Without the user's points any badge would be a guess.
  if (!rank) {
    return (
      <div className={`${card} min-w-0 min-h-[240px] p-[22px] flex flex-col`}>
        <div className="flex items-center justify-between">
          <span className="text-[13px] text-mu">Your rank</span>
          <Link to="/leaderboard" className="text-[13px] font-medium text-pr hover:text-prh">Leaderboard →</Link>
        </div>
        <div className="flex-1 flex items-center justify-center">
          {failed ? <LoadError onRetry={onRetry}>Your rank couldn’t be loaded.</LoadError> : <Spinner />}
        </div>
      </div>
    );
  }
  return <RankDetails rank={rank} />;
}

function RankDetails({ rank }) {
  const points = Number(rank?.overallPoints) || 0;
  const key = computeRank(points);
  const ri = RANK_KEYS.indexOf(key);
  const next = RANK_KEYS[Math.min(ri + 1, RANK_KEYS.length - 1)];
  const prog = rankProgress(points);
  const resolved = rank?.resolvedMarketsCount;

  return (
    <div className={`${card} min-w-0 p-[22px] flex flex-col gap-[18px]`}>
      <div className="flex items-center justify-between">
        <span className="text-[13px] text-mu">Your rank</span>
        <Link to="/leaderboard" className="text-[13px] font-medium text-pr hover:text-prh">Leaderboard →</Link>
      </div>
      <div className="flex items-center gap-[18px]">
        <img src={rankImages[key]} alt={formatRank(key)} className="w-[72px] block flex-none" />
        <div className="min-w-0">
          <div className="text-2xl font-[650] tracking-[-0.03em]">{formatRank(key)}</div>
          <div className="text-[13.5px] text-mu mt-0.5">
            {resolved != null ? `${resolved} market${resolved === 1 ? "" : "s"} resolved` : "Resolve markets to earn XP"}
          </div>
        </div>
      </div>
      <div>
        <div className="flex justify-between text-[12.5px] text-mu mb-[7px]">
          <span>Progress to {prog.isMax ? "top rank" : formatRank(next)}</span>
          <span className="font-mono text-tx2">{prog.isMax ? "Max" : `${fmt(prog.have)} / ${fmt(prog.need)} XP`}</span>
        </div>
        {/* The landing page's bar: violet into teal, square ends. */}
        <div className="h-2 bg-sf2 overflow-hidden">
          <div className="h-full" style={{ width: `${prog.pct}%`, background: "linear-gradient(90deg, var(--pr), var(--yes))" }} />
        </div>
      </div>
      <div className="mt-auto flex items-end gap-1 pt-4 border-t border-bd">
        {RANK_KEYS.map((k, i) => (
          <img
            key={k}
            src={rankImages[k]}
            alt={formatRank(k)}
            title={formatRank(k)}
            className="flex-[1_1_0] min-w-0 w-full block"
            style={{ opacity: i === ri ? 1 : i < ri ? 0.55 : 0.28, filter: i > ri ? "grayscale(1)" : "none" }}
          />
        ))}
      </div>
    </div>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const { balance, failed: walletFailed, refresh: refreshWallet } = useWallet();
  const userId = userIdOf(user);
  // Each is null until it loads, and has its own `failed` flag.
  const [positions, setPositions] = useState(null);
  const [rank, setRank] = useState(null);
  const [markets, setMarkets] = useState(null);
  const [failed, setFailed] = useState({});
  const [chip, setChip] = useState("All");
  const open = useMemo(() => positions && positions.filter(isOpenPosition), [positions]);

  const load = useCallback((key, promise, set) => {
    setFailed((f) => ({ ...f, [key]: false }));
    promise.then(set).catch(() => setFailed((f) => ({ ...f, [key]: true })));
  }, []);
  const loadPositions = useCallback(() => load("positions", getJSON("/api/v1/positions/me").then(pageItems), setPositions), [load]);
  const loadMarkets = useCallback(
    () => load("markets", fetchMarkets().then((d) => (Array.isArray(d) ? d : []).filter((m) => m.status === "ACTIVE")), setMarkets),
    [load]
  );
  const loadRank = useCallback(() => { if (userId) load("rank", getJSON(`/api/v1/ranks/${userId}`), setRank); }, [load, userId]);

  useEffect(() => { loadPositions(); loadMarkets(); }, [loadPositions, loadMarkets]);
  useEffect(() => { loadRank(); }, [loadRank]);

  const retryAccount = () => {
    if (failed.positions) loadPositions();
    if (walletFailed) refreshWallet();
  };

  const live = useMemo(
    () => (chip === "All" ? markets ?? [] : (markets ?? []).filter((m) => m.category === chip.toUpperCase())).slice(0, 6),
    [markets, chip]
  );
  const { prices, trades } = useMarketData(live, { trades: true });

  return (
    <Page className="flex flex-col gap-7">
      {/* Each block pops in (Motion-Primitives AnimatedGroup, "scale"), top to bottom. */}
      <AnimatedGroup preset="scale" className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-[14px] text-mu mb-1">Welcome back,</div>
          <h1 className="m-0 text-[32px] font-[750] tracking-[-0.035em] leading-tight">{user?.username}</h1>
        </div>
        <div className="flex gap-2">
          {/* From md up the nav has this button. */}
          <Link to="/wallet" className="md:hidden h-10 px-4 rounded-none bg-act hover:bg-acth text-onact text-[14px] font-[650] flex items-center">
            + Add Funds
          </Link>
          <Link to="/markets" className="h-10 px-4 rounded-none bg-sf border border-bd hover:border-bd2 text-tx text-[14px] font-[550] flex items-center">
            Trade →
          </Link>
        </div>
      </AnimatedGroup>

      {/* Wrappers stretch to the row height; the card inside fills its wrapper. */}
      <AnimatedGroup
        preset="scale"
        delay={0.15}
        className="grid gap-4 grid-cols-1 min-[900px]:grid-cols-[2fr_1fr]"
        itemClassName="min-w-0 flex [&>*]:flex-1"
      >
        <PortfolioCard balance={balance} positions={open} failed={failed.positions || walletFailed} onRetry={retryAccount} />
        <RankCard rank={rank} failed={failed.rank} onRetry={loadRank} />
      </AnimatedGroup>

      <AnimatedGroup preset="scale" delay={0.35}>
        <section className={`${card} overflow-hidden`}>
          <div className="flex items-center justify-between px-[22px] py-[18px]">
            <h2 className="m-0 text-[17px] font-[750] tracking-[-0.02em]">
              Open positions {open && <span className="font-mono text-[13px] font-medium text-mu ml-1.5">{open.length}</span>}
            </h2>
            <Link to="/portfolio" className="text-[13px] font-medium text-pr hover:text-prh">Full portfolio →</Link>
          </div>
          {!open ? (
            <div className="px-[22px] py-10 border-t border-bd">
              {failed.positions ? <LoadError onRetry={loadPositions}>Your positions couldn’t be loaded.</LoadError> : <Spinner />}
            </div>
          ) : open.length ? (
            <PositionsTable positions={open.slice(0, 5)} />
          ) : (
            <div className="px-[22px] py-10 border-t border-bd text-center text-[14px] text-mu">
              No open positions yet. <Link to="/markets" className="text-pr hover:text-prh font-medium">Browse markets →</Link>
            </div>
          )}
        </section>
      </AnimatedGroup>

      <section>
        <AnimatedGroup preset="scale" delay={0.45}>
          <div className="flex items-center justify-between gap-4 mb-3.5 flex-wrap">
            <h2 className="m-0 text-xl font-[750] tracking-[-0.025em] flex items-center gap-2.5">
              <LiveDot size={8} />Live markets
            </h2>
            <Chips options={CHIPS} value={chip} onChange={setChip} small />
          </div>
        </AnimatedGroup>
        {!markets ? (
          <div className="py-14 px-6 border border-dashed border-bd2">
            {failed.markets ? <LoadError onRetry={loadMarkets}>Live markets couldn’t be loaded.</LoadError> : <Spinner />}
          </div>
        ) : live.length ? (
          // Same columns as MarketGrid. Keyed by filter, so switching chips pops the new set in.
          <AnimatedGroup
            key={chip}
            preset="scale"
            delay={0.5}
            stagger={0.05}
            className="grid gap-3.5 grid-cols-[repeat(auto-fill,minmax(min(100%,340px),1fr))]"
            itemClassName="flex [&>*]:flex-1"
          >
            {live.map((m) => <MarketCard key={m.id} market={m} summary={summarize(m, prices[m.id], trades[m.id])} />)}
          </AnimatedGroup>
        ) : (
          <div className="py-14 px-6 text-center border border-dashed border-bd2 rounded-2xl text-mu text-[14.5px]">
            No live markets right now — check back soon.
          </div>
        )}
      </section>
    </Page>
  );
}
