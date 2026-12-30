import { useEffect, useState } from "react";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { RankBadge } from "../src/components/graphics";
import { LeaderboardCard } from "../src/components/LeaderboardCard";
import { ApiFailure, Avatar, Chips, EmptyState, LoadingState, PageScreen, Segmented, Txt } from "../src/components/ui";
import { fmt, hash, rankIndex, rankLabel, rng } from "../src/data/pryzm";
import { myRank } from "../src/lib/market";
import { useStore } from "../src/store/AppStore";

const TYPES = ["Overall", "Trader", "Predictor"] as const;
const PERIODS = ["Week", "Month", "All time"] as const;

export default function Leaderboard() {
  const { fixtureDataEnabled } = useStore();
  return fixtureDataEnabled ? <FixtureLeaderboard /> : <LiveLeaderboard />;
}

function LiveLeaderboard() {
  const {
    c,
    session,
    sessionState,
    loadError,
    restoreSession,
    myRank: rank,
    rankState,
    leaderboardEntries,
    leaderboardPage,
    loadMyRank,
    loadLeaderboard,
    loadNextLeaderboard,
    ranks,
  } = useStore();
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (session?.userId === null || session?.userId === undefined) return;
    Promise.all([loadLeaderboard(0), loadMyRank()]).catch(() => {});
  }, [loadLeaderboard, loadMyRank, session?.userId]);

  if (sessionState === "idle" || sessionState === "loading") {
    return <PageScreen title="Leaderboard"><LoadingState label="Loading leaderboard…" /></PageScreen>;
  }
  if (!session) {
    return (
      <PageScreen title="Leaderboard">
        <ApiFailure message={loadError ?? "Sign in to view the leaderboard."} retry={() => { restoreSession().catch(() => {}); }} />
      </PageScreen>
    );
  }
  if ((leaderboardPage.state === "idle" || leaderboardPage.state === "loading") && leaderboardEntries.length === 0) {
    return <PageScreen title="Leaderboard"><LoadingState label="Loading leaderboard…" /></PageScreen>;
  }
  if (leaderboardPage.state === "error" && leaderboardEntries.length === 0) {
    return (
      <PageScreen title="Leaderboard">
        <ApiFailure message={leaderboardPage.error ?? "The leaderboard could not be loaded."} retry={() => { loadLeaderboard(0).catch(() => {}); }} />
      </PageScreen>
    );
  }

  const currentEntry = leaderboardEntries.find((entry) => entry.userId === session.userId);
  const currentPoints = currentEntry?.overallPoints ?? rank?.overallPoints ?? 0;
  const currentRank = ranks[rankIndex(currentPoints)];
  const footer = (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingTop: 12, paddingHorizontal: 16, paddingBottom: Math.max(insets.bottom, 12) + 4, backgroundColor: c.prs, borderTopWidth: 1, borderTopColor: c.bd }}>
      <Txt s={13} w={600} mono c={c.prt} style={{ width: 36 }}>{currentEntry ? `#${currentEntry.position}` : "—"}</Txt>
      <Avatar name={session.username ?? "Account"} size={32} s={13} bg={c.pr} color="#fff" />
      <Txt s={14} w={600} c={c.prt} style={{ flex: 1 }}>{session.username ?? "Account"} (you)</Txt>
      <RankBadge rank={currentRank} width={24} />
      <Txt s={14} w={600} mono c={c.prt}>{fmt(currentPoints)}</Txt>
    </View>
  );

  return (
    <PageScreen title="Leaderboard" footer={footer}>
      <ScrollView contentContainerStyle={{ paddingTop: 14, paddingHorizontal: 16, paddingBottom: 20, gap: 14 }}>
        {leaderboardEntries.length === 0 ? (
          <EmptyState title="No rankings yet" message="The leaderboard will populate after markets resolve." />
        ) : (
          <LeaderboardCard
            title="Overall"
            subtitle="All time · log-score points from resolved markets"
            rankings={leaderboardEntries.map((entry) => ({
              userId: String(entry.userId),
              userName: entry.username,
              rank: entry.position,
              value: entry.overallPoints,
              byline: `${rankLabel(ranks[rankIndex(entry.overallPoints)])} · ${entry.resolvedMarketsCount} resolved`,
            }))}
            currentUserId={String(session.userId)}
            total={leaderboardPage.totalElements}
            hasMore={leaderboardPage.hasNext}
            loading={leaderboardPage.state === "loading"}
            onLoadMore={loadNextLeaderboard}
          />
        )}
        {leaderboardPage.state === "error" ? <Txt s={12.5} c={c.no} center>{leaderboardPage.error}</Txt> : null}
        {rankState.state === "error" ? <Txt s={12.5} c={c.no} center>{rankState.error}</Txt> : null}
      </ScrollView>
    </PageScreen>
  );
}

function FixtureLeaderboard() {
  const { c, user, leaderboardUsers, ranks } = useStore();
  const insets = useSafeAreaInsets();
  const [type, setType] = useState<(typeof TYPES)[number]>("Overall");
  const [period, setPeriod] = useState<(typeof PERIODS)[number]>("Week");

  if (!user) {
    return <PageScreen title="Leaderboard"><EmptyState title="Fixture leaderboard is unavailable" /></PageScreen>;
  }

  const r = rng(hash(type + period));
  const initialPoints = period === "Week" ? 220 : period === "Month" ? 640 : 1480;
  const rows = leaderboardUsers.slice(0, 20).reduce<{
    n: number;
    user: string;
    pts: string;
    pl: string;
    rank: (typeof ranks)[number];
    rawPoints: number;
  }[]>((entries, name, index) => {
    const previousPoints = entries.at(-1)?.rawPoints ?? initialPoints;
    const points = previousPoints - Math.round(r() * previousPoints * 0.06 + 2);
    const profit = period === "All time" ? points : Math.round(points * 6.5);
    const entryRank = ranks[rankIndex(period === "All time" ? points : 200 + points)];
    return [...entries, { n: index + 1, user: name, pts: fmt(points), pl: "+" + fmt(profit * (6 + r() * 8)), rank: entryRank, rawPoints: points }];
  }, []);
  const me = {
    n: period === "Week" ? 37 : period === "Month" ? 52 : 118,
    pts: fmt(type === "Trader" ? user.trader : type === "Predictor" ? user.predictor : user.overall),
  };

  const footer = (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingTop: 12, paddingHorizontal: 16, paddingBottom: Math.max(insets.bottom, 12) + 4, backgroundColor: c.prs, borderTopWidth: 1, borderTopColor: c.bd }}>
      <Txt s={13} w={600} mono c={c.prt} style={{ width: 36 }}>#{me.n}</Txt>
      <Avatar name={user.name} size={32} s={13} bg={c.pr} color="#fff" />
      <Txt s={14} w={600} c={c.prt} style={{ flex: 1 }}>{user.name} (you)</Txt>
      <RankBadge rank={myRank(user).rk} width={24} />
      <Txt s={14} w={600} mono c={c.prt}>{me.pts}</Txt>
    </View>
  );

  return (
    <PageScreen title="Leaderboard" footer={footer}>
      <View style={{ paddingTop: 12, paddingHorizontal: 16, gap: 10 }}>
        <Segmented items={TYPES} value={type} onChange={setType} />
        <Chips items={PERIODS} value={period} onChange={setPeriod} h={30} s={12.5} scroll={false} />
      </View>
      <ScrollView contentContainerStyle={{ paddingTop: 14, paddingHorizontal: 16, paddingBottom: 16 }}>
        <LeaderboardCard
          key={type + period}
          title={type}
          subtitle={period === "All time" ? period : `This ${period.toLowerCase()}`}
          rankings={rows.map((entry) => ({
            userId: entry.user,
            userName: entry.user,
            rank: entry.n,
            value: entry.rawPoints,
            byline: `${rankLabel(entry.rank)} · ${entry.pl} PZC`,
          }))}
        />
      </ScrollView>
    </PageScreen>
  );
}
