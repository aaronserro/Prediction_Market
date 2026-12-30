import { useCallback, useEffect, useState } from "react";
import { useAuth } from "../auth/AuthContext.jsx";
import { useWallet, userIdOf } from "../lib/wallet.jsx";
import { getJSON, pageItems } from "../lib/markets.js";
import { fmtPzc } from "../lib/format.js";
import rankImages, { computeRank, formatRank } from "../lib/rankImages.js";
import { Page } from "../components/ui.jsx";
import { Pop } from "../components/motionComponents/Pop.jsx";
import { isOpenPosition, totals } from "../lib/positions.js";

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

/** A failed load says so, so it never looks like an empty account. */
function LoadError({ children, onRetry }) {
  return (
    <div role="alert" className="text-[14px] text-no">
      {children}{" "}
      <button onClick={onRetry} className="p-0 border-0 bg-transparent text-[14px] font-medium text-pr hover:text-prh underline cursor-pointer">
        Try again
      </button>
    </div>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const { balance, failed: walletFailed, refresh: refreshWallet } = useWallet();
  const userId = userIdOf(user);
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
  const rankKey = rank && computeRank(Number(rank.overallPoints) || 0);

  return (
    // Fills the screen above the footer (65px), and below the top bar (61px) where there is one.
    <Page className="!py-9 min-h-[calc(100svh-126px)] lg:min-h-[calc(100svh-65px)] flex flex-col items-center justify-center gap-10 text-center">
      <Pop className="max-w-full">
        <h1 className="m-0 text-[clamp(28px,4vw,44px)] font-[750] tracking-[-0.035em] leading-tight [overflow-wrap:anywhere]">
          <span className="text-mu">{greeting}</span> {user?.username}{end}
        </h1>
      </Pop>

      {/* The rank and value pop in once they load; their space is held so nothing jumps. */}
      <div className="min-h-[164px] flex items-center justify-center">
        {rankKey ? (
          <Pop delay={0.15} className="flex flex-col items-center gap-3">
            <img src={rankImages[rankKey]} alt="" className="block w-[104px]" />
            <div className="text-2xl font-[650] tracking-[-0.03em]">{formatRank(rankKey)}</div>
          </Pop>
        ) : failed.rank ? (
          <Pop><LoadError onRetry={loadRank}>Your rank couldn’t be loaded.</LoadError></Pop>
        ) : null}
      </div>

      <div className="min-h-[104px] flex items-center justify-center">
        {value !== null ? (
          <Pop delay={0.3}>
            <div className="text-[15px] text-mu mb-2">Portfolio value</div>
            <div className="flex items-baseline justify-center gap-2.5 flex-wrap">
              <span className="font-mono text-[clamp(44px,8vw,80px)] font-semibold tracking-[-0.05em] leading-none">{fmtPzc(value)}</span>
              <span className="text-[17px] text-mu">PZC</span>
            </div>
          </Pop>
        ) : failed.positions || walletFailed ? (
          <Pop><LoadError onRetry={retryValue}>Your portfolio value couldn’t be loaded.</LoadError></Pop>
        ) : null}
      </div>
    </Page>
  );
}
