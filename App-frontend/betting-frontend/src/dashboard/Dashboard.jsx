import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.jsx";
import { useWallet, userIdOf } from "../lib/wallet.jsx";
import { fetchMarkets, getJSON, pageItems, summarize, useMarketData } from "../lib/markets.js";
import { fmt, fmtPzc, signedPzc } from "../lib/format.js";
import rankImages, { RANK_KEYS, computeRank, formatRank, rankProgress } from "../lib/rankImages.js";
import { Chips, LineChart, LiveDot, MarketCard, Page, Segmented, card } from "../components/ui.jsx";
import PositionsTable from "../components/PositionsTable.jsx";
import { AnimatedGroup } from "../components/motionComponents/AnimatedGroup.jsx";
import { isOpenPosition, totals } from "../lib/positions.js";

const RANGES = ["1D", "1W", "1M", "ALL"];
const CHIPS = ["All", "Politics", "Sports", "Finance", "Technology", "Entertainment"];

function Stat({ label, children, className = "", last = false }) {
  return (
    <div className={`px-[22px] py-4 ${last ? "" : "border-r border-bd"}`}>
      <div className="text-[12.5px] text-mu mb-1">{label}</div>
      <div className={`font-mono text-[18px] font-semibold tracking-[-0.03em] ${className}`}>{children}</div>
    </div>
  );
}

function PortfolioCard({ balance, positions }) {
  const [range, setRange] = useState("1M");
  const t = totals(positions);
  const total = (balance ?? 0) + t.value;

  return (
    <div className={`${card} min-w-0 flex flex-col`}>
      <div className="px-[22px] pt-[22px] flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="text-[13px] text-mu mb-1.5">Portfolio value</div>
          <div className="flex items-baseline gap-2.5 flex-wrap">
            <span className="font-mono text-[38px] font-semibold tracking-[-0.05em] leading-none">{balance === null ? "—" : fmtPzc(total)}</span>
            <span className="text-[14px] text-mu">PZC</span>
          </div>
          {/* No portfolio-history endpoint yet, so the range change can't be computed. */}
          <div className="text-[13.5px] text-mu mt-1">Value history isn’t available yet</div>
        </div>
        <Segmented options={RANGES} value={range} onChange={setRange} mono />
      </div>
      <div className="mt-[18px] mx-[22px]">
        <LineChart height={170} area lines={[{ points: [50, 50], color: "var(--pr)" }]} />
      </div>
      <div className="mt-5 grid grid-cols-[repeat(auto-fit,minmax(140px,1fr))] border-t border-bd">
        <Stat label="Cash balance">{balance === null ? "—" : fmtPzc(balance)}</Stat>
        <Stat label="In positions">{fmtPzc(t.value)}</Stat>
        <Stat label="Open P/L" className={t.pl > 0 ? "text-yes" : t.pl < 0 ? "text-no" : ""}>{signedPzc(t.pl)}</Stat>
        <Stat label="Win rate" last>—</Stat>
      </div>
    </div>
  );
}

function RankCard({ rank }) {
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
  const { balance } = useWallet();
  const userId = userIdOf(user);
  const [positions, setPositions] = useState([]);
  const [rank, setRank] = useState(null);
  const [markets, setMarkets] = useState([]);
  const [chip, setChip] = useState("All");
  const open = useMemo(() => positions.filter(isOpenPosition), [positions]);

  useEffect(() => {
    getJSON("/api/v1/positions/me").then((d) => setPositions(pageItems(d))).catch(() => setPositions([]));
    fetchMarkets().then((d) => setMarkets((Array.isArray(d) ? d : []).filter((m) => m.status === "ACTIVE"))).catch(() => {});
  }, []);

  useEffect(() => {
    if (!userId) return;
    getJSON(`/api/v1/ranks/${userId}`).then(setRank).catch(() => setRank(null));
  }, [userId]);

  const live = useMemo(
    () => (chip === "All" ? markets : markets.filter((m) => m.category === chip.toUpperCase())).slice(0, 6),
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
          <Link to="/wallet" className="h-10 px-4 rounded-none bg-act hover:bg-acth text-onact text-[14px] font-[650] flex items-center">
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
        <PortfolioCard balance={balance} positions={open} />
        <RankCard rank={rank} />
      </AnimatedGroup>

      <AnimatedGroup preset="scale" delay={0.35}>
        <section className={`${card} overflow-hidden`}>
          <div className="flex items-center justify-between px-[22px] py-[18px]">
            <h2 className="m-0 text-[17px] font-[750] tracking-[-0.02em]">
              Open positions <span className="font-mono text-[13px] font-medium text-mu ml-1.5">{open.length}</span>
            </h2>
            <Link to="/portfolio" className="text-[13px] font-medium text-pr hover:text-prh">Full portfolio →</Link>
          </div>
          {open.length ? (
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
        {live.length ? (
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
