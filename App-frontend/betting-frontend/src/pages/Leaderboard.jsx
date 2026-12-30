import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.jsx";
import { ErrorNote, Page, PageHeader, Spinner, card } from "../components/ui.jsx";
import { LeaderboardCard } from "../components/LeaderboardCard.jsx";
import { AnimatedNumber } from "../components/motionComponents/AnimatedNumber.jsx";
import { Pop } from "../components/motionComponents/Pop.jsx";
import { fmt } from "../lib/format.js";
import { getJSON, pageItems } from "../lib/markets.js";
import { toRanking } from "../lib/rankImages.js";
import { userIdOf } from "../lib/wallet.jsx";

const PAGE_SIZE = 50;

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
      setTotalElements(Number(response?.totalElements) || 0);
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

  const rankings = useMemo(() => entries.map(toRanking), [entries]);

  return (
    <Page className="flex flex-col gap-7">
      <Pop>
      <PageHeader
        title="Leaderboard"
        subtitle="Overall all-time rankings from signed log-score points earned in resolved markets."
      >
        {entries.length > 0 && <div className="text-right">
          <div className="font-mono text-[22px] font-semibold"><AnimatedNumber>{fmt(totalElements)}</AnimatedNumber></div>
          <div className="text-[12.5px] text-mu">ranked predictors</div>
        </div>}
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
          <Pop as="section" delay={0.1}>
            <LeaderboardCard
              title="Overall"
              subtitle="All time"
              rankings={rankings}
              currentUserId={String(currentUserId)}
              total={totalElements}
              hasMore={hasNext}
              loading={loading}
              onLoadMore={() => loadPage(page + 1)}
            />
          </Pop>

          {error ? <ErrorNote>{error}</ErrorNote> : null}
        </>
      ) : null}
    </Page>
  );
}
