import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.jsx";
import { ErrorNote, Page, PageHeader, Spinner, card } from "../components/ui.jsx";
import { AnimatedNumber } from "../components/motionComponents/AnimatedNumber.jsx";
import { Pop } from "../components/motionComponents/Pop.jsx";
import { fmt, signed } from "../lib/format.js";
import { getJSON, pageItems } from "../lib/markets.js";
import rankImages, { computeRank, formatRank } from "../lib/rankImages.js";
import { userIdOf } from "../lib/wallet.jsx";

const PAGE_SIZE = 50;

function Avatar({ name, size = "md" }) {
  const dimensions = size === "lg" ? "w-14 h-14 text-xl" : "w-9 h-9 text-sm";
  return (
    <span className={`${dimensions} rounded-full bg-prs text-prt flex items-center justify-center font-semibold flex-none`}>
      {String(name || "?").charAt(0).toUpperCase()}
    </span>
  );
}

function RankBadge({ points, className = "w-9" }) {
  const rank = computeRank(points);
  return <img src={rankImages[rank]} alt={formatRank(rank)} title={formatRank(rank)} className={`${className} block flex-none`} />;
}

function PodiumEntry({ entry, place }) {
  const first = place === 1;
  const heights = { 1: "h-32", 2: "h-28", 3: "h-24" };
  return (
    <div className={`flex flex-col items-center min-w-0 ${first ? "order-2" : place === 2 ? "order-1" : "order-3"}`}>
      <div className={`relative rounded-full ring-2 ${first ? "ring-am" : "ring-bd2"}`}>
        <Avatar name={entry.username} size="lg" />
        <span className="absolute -right-2 -bottom-1"><RankBadge points={entry.overallPoints} className="w-7" /></span>
      </div>
      <div className="mt-2 max-w-full truncate text-[14px] font-semibold">{entry.username}</div>
      <div className={`${heights[place]} mt-2 w-full rounded-t-xl border border-bd bg-sf flex flex-col items-center justify-center gap-1 shadow-sh`}>
        <span className="font-mono text-[24px] font-semibold text-amt"><AnimatedNumber quick>#{place}</AnimatedNumber></span>
        <span className={`font-mono text-[13px] font-semibold ${entry.overallPoints < 0 ? "text-no" : "text-tx2"}`}>
          <AnimatedNumber>{signed(entry.overallPoints)}</AnimatedNumber>
        </span>
        <span className="text-[11px] text-mu"><AnimatedNumber>{fmt(entry.resolvedMarketsCount)}</AnimatedNumber> resolved</span>
      </div>
    </div>
  );
}

export default function Leaderboard() {
  const { user } = useAuth();
  const currentUserId = userIdOf(user);
  const [entries, setEntries] = useState([]);
  const [page, setPage] = useState(0);
  const [totalElements, setTotalElements] = useState(0);
  const [hasNext, setHasNext] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadPage = useCallback(async (pageNumber, replace = false) => {
    setLoading(true);
    setError("");
    try {
      const response = await getJSON(`/api/v1/ranks/leaderboard?page=${pageNumber}&size=${PAGE_SIZE}`);
      const nextItems = pageItems(response);
      setEntries((current) => {
        const combined = replace ? nextItems : [...current, ...nextItems];
        const byUser = new Map(combined.map((entry) => [entry.userId, entry]));
        return [...byUser.values()].sort((a, b) => a.position - b.position);
      });
      setPage(Number(response?.page) || 0);
      setTotalElements(Number(response?.totalElements) || nextItems.length);
      setHasNext(Boolean(response?.hasNext));
    } catch (requestError) {
      setError(requestError?.message || "The leaderboard could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPage(0, true);
  }, [loadPage]);

  const currentEntry = useMemo(
    () => entries.find((entry) => Number(entry.userId) === Number(currentUserId)),
    [currentUserId, entries],
  );
  const topThree = entries.slice(0, 3);
  const remaining = entries.slice(3);

  return (
    <Page className="flex flex-col gap-7">
      <Pop>
      <PageHeader
        title="Leaderboard"
        subtitle="Overall all-time rankings from signed log-score points earned in resolved markets."
      >
        <div className="text-right">
          <div className="font-mono text-[22px] font-semibold"><AnimatedNumber>{fmt(totalElements)}</AnimatedNumber></div>
          <div className="text-[12.5px] text-mu">ranked predictors</div>
        </div>
      </PageHeader>
      </Pop>

      {error && entries.length === 0 ? (
        <Pop className="flex flex-col gap-3">
          <ErrorNote>{error}</ErrorNote>
          <button onClick={() => loadPage(0, true)} className="self-start h-10 px-4 rounded-none bg-act hover:bg-acth text-onact text-[14px] font-semibold border-0 cursor-pointer">
            Retry
          </button>
        </Pop>
      ) : null}

      {loading && entries.length === 0 ? <Spinner /> : null}

      {!loading && !error && entries.length === 0 ? (
        <Pop as="section" delay={0.1} className={`${card} px-6 py-16 text-center`}>
          <div className="text-[18px] font-semibold">No rankings yet</div>
          <p className="mt-2 text-[14px] text-mu">The leaderboard will populate after participating positions are settled.</p>
          <Link to="/markets" className="inline-flex mt-5 h-10 px-4 rounded-none bg-act hover:bg-acth text-onact text-[14px] font-semibold items-center">Browse markets</Link>
        </Pop>
      ) : null}

      {entries.length > 0 ? (
        <>
          {currentEntry ? (
            <Pop as="section" delay={0.1} className="rounded-2xl border border-[color-mix(in_oklab,var(--pr)_30%,transparent)] bg-prs px-5 py-4 flex flex-wrap items-center gap-4">
              <Avatar name={currentEntry.username} />
              <div className="flex-1 min-w-[160px]">
                <div className="text-[12.5px] text-prt">Your standing</div>
                <div className="mt-0.5 text-[17px] font-semibold"><AnimatedNumber quick>#{currentEntry.position}</AnimatedNumber> · {formatRank(computeRank(currentEntry.overallPoints))}</div>
              </div>
              <RankBadge points={currentEntry.overallPoints} />
              <div className="text-right">
                <div className={`font-mono text-[18px] font-semibold ${currentEntry.overallPoints < 0 ? "text-no" : "text-tx"}`}><AnimatedNumber>{signed(currentEntry.overallPoints)}</AnimatedNumber></div>
                <div className="text-[12px] text-mu">points</div>
              </div>
            </Pop>
          ) : null}

          <Pop as="section" delay={0.2} className={`${card} px-4 sm:px-8 pt-7 overflow-hidden`}>
            <div className="grid grid-cols-3 gap-2 sm:gap-5 items-end max-w-3xl mx-auto">
              {topThree.map((entry) => <PodiumEntry key={entry.userId} entry={entry} place={entry.position} />)}
            </div>
          </Pop>

          {remaining.length > 0 ? (
            <Pop as="section" delay={0.3} className={`${card} overflow-hidden`}>
              <div className="hidden sm:grid grid-cols-[56px_minmax(180px,1fr)_130px_150px] gap-4 px-5 py-3 border-b border-bd text-[11.5px] font-semibold uppercase tracking-[0.06em] text-mu">
                <span>Rank</span><span>Predictor</span><span>Markets</span><span className="text-right">Points</span>
              </div>
              {remaining.map((entry) => {
                const isCurrent = Number(entry.userId) === Number(currentUserId);
                return (
                  <div key={entry.userId} className={`grid grid-cols-[42px_minmax(0,1fr)_auto] sm:grid-cols-[56px_minmax(180px,1fr)_130px_150px] gap-3 sm:gap-4 items-center px-4 sm:px-5 py-3.5 border-b border-bd last:border-b-0 ${isCurrent ? "bg-prs" : "hover:bg-sf2"}`}>
                    <span className="font-mono text-[14px] font-semibold text-mu"><AnimatedNumber quick>#{entry.position}</AnimatedNumber></span>
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar name={entry.username} />
                      <div className="min-w-0">
                        <div className="truncate text-[14px] font-semibold">{entry.username}{isCurrent ? " (you)" : ""}</div>
                        <div className="sm:hidden text-[11.5px] text-mu"><AnimatedNumber>{fmt(entry.resolvedMarketsCount)}</AnimatedNumber> resolved</div>
                      </div>
                    </div>
                    <div className="hidden sm:block text-[13px] text-mu"><AnimatedNumber>{fmt(entry.resolvedMarketsCount)}</AnimatedNumber> resolved</div>
                    <div className="flex items-center justify-end gap-3">
                      <RankBadge points={entry.overallPoints} />
                      <span className={`w-[72px] text-right font-mono text-[14px] font-semibold ${entry.overallPoints < 0 ? "text-no" : "text-tx"}`}><AnimatedNumber>{signed(entry.overallPoints)}</AnimatedNumber></span>
                    </div>
                  </div>
                );
              })}
            </Pop>
          ) : null}

          {error ? <ErrorNote>{error}</ErrorNote> : null}
          {hasNext ? (
            <button
              onClick={() => loadPage(page + 1)}
              disabled={loading}
              className="self-center h-11 px-6 rounded-none bg-sf border border-bd hover:border-bd2 disabled:opacity-50 text-tx text-[14px] font-semibold cursor-pointer"
            >
              {loading ? "Loading…" : "Load more"}
            </button>
          ) : null}
        </>
      ) : null}
    </Page>
  );
}
