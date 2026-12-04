import { useEffect, useState } from "react";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { RankBadge } from "../src/components/graphics";
import { ApiFailure, Avatar, Button, Card, Chips, EmptyState, LoadingState, PageScreen, Segmented, Txt } from "../src/components/ui";
import { fmt, hash, rankIndex, rng } from "../src/data/pryzm";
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
  const podium = leaderboardEntries.length >= 3
    ? [leaderboardEntries[1], leaderboardEntries[0], leaderboardEntries[2]]
    : leaderboardEntries;
  const listedRows = leaderboardEntries.length >= 3
    ? leaderboardEntries.slice(3)
    : [];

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
        <View style={{ gap: 3 }}>
          <Txt s={18} w={650}>Overall · All time</Txt>
          <Txt s={13} c={c.mu}>Signed log-score points from resolved markets</Txt>
        </View>
        {leaderboardEntries.length === 0 ? (
          <EmptyState title="No rankings yet" message="The leaderboard will populate after markets resolve." />
        ) : (
          <>
            <View style={{ flexDirection: "row", gap: 8, alignItems: "flex-end" }}>
              {podium.map((entry) => {
                const first = entry.position === 1;
                const height = first ? 98 : entry.position === 2 ? 74 : 58;
                const size = first ? 54 : entry.position === 2 ? 44 : 40;
                return (
                  <View key={entry.userId} style={{ flex: 1, alignItems: "center", gap: 6 }}>
                    <View style={{ borderRadius: 99, borderWidth: 2, borderColor: c.am }}>
                      <Avatar name={entry.username} size={size} s={17} bg={c.prs} color={c.prt} />
                    </View>
                    <Txt s={12.5} w={600} numberOfLines={1}>{entry.username}</Txt>
                    <View style={{ width: "100%", height, borderTopLeftRadius: 12, borderTopRightRadius: 12, borderBottomLeftRadius: 4, borderBottomRightRadius: 4, backgroundColor: c.sf, borderWidth: 1, borderColor: c.bd, alignItems: "center", justifyContent: "center", gap: 2 }}>
                      <Txt s={20} w={600} mono c={c.amt}>{entry.position}</Txt>
                      <Txt s={11.5} w={500} mono c={c.mu}>{fmt(entry.overallPoints)}</Txt>
                    </View>
                  </View>
                );
              })}
            </View>
            {listedRows.length > 0 ? (
              <Card style={{ overflow: "hidden" }}>
                {listedRows.map((entry) => (
                  <View key={entry.userId} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, paddingHorizontal: 14, borderBottomWidth: 1, borderBottomColor: c.bd }}>
                    <Txt s={13} w={600} mono c={c.mu} center style={{ width: 24 }}>{entry.position}</Txt>
                    <Avatar name={entry.username} size={32} s={12.5} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Txt s={14} w={550} numberOfLines={1}>{entry.username}</Txt>
                      <Txt s={11} c={c.mu}>{entry.resolvedMarketsCount} resolved</Txt>
                    </View>
                    <RankBadge rank={ranks[rankIndex(entry.overallPoints)]} width={24} />
                    <Txt s={13.5} w={600} mono>{fmt(entry.overallPoints)}</Txt>
                  </View>
                ))}
              </Card>
            ) : null}
            {leaderboardPage.hasNext ? (
              <Button
                label={leaderboardPage.state === "loading" ? "Loading…" : "Load more"}
                onPress={() => { loadNextLeaderboard().catch(() => {}); }}
                disabled={leaderboardPage.state === "loading"}
                bg={c.sf}
                color={c.tx}
                border={c.bd}
                h={44}
                s={14}
              />
            ) : null}
          </>
        )}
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
  const podium = [rows[1], rows[0], rows[2]].map((entry, index) => ({ ...entry, h: [74, 98, 58][index], size: [44, 54, 40][index] }));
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
        <View style={{ flexDirection: "row", gap: 8, alignItems: "flex-end", marginBottom: 14 }}>
          {podium.map((entry) => (
            <View key={entry.user} style={{ flex: 1, alignItems: "center", gap: 6 }}>
              <View style={{ borderRadius: 99, borderWidth: 2, borderColor: c.am }}>
                <Avatar name={entry.user} size={entry.size} s={17} bg={c.prs} color={c.prt} />
              </View>
              <Txt s={12.5} w={600} numberOfLines={1}>{entry.user}</Txt>
              <View style={{ width: "100%", height: entry.h, borderTopLeftRadius: 12, borderTopRightRadius: 12, borderBottomLeftRadius: 4, borderBottomRightRadius: 4, backgroundColor: c.sf, borderWidth: 1, borderColor: c.bd, alignItems: "center", justifyContent: "center", gap: 2 }}>
                <Txt s={20} w={600} mono c={c.amt}>{entry.n}</Txt>
                <Txt s={11.5} w={500} mono c={c.mu}>{entry.pts}</Txt>
              </View>
            </View>
          ))}
        </View>
        <Card style={{ overflow: "hidden" }}>
          {rows.slice(3).map((entry) => (
            <View key={entry.user} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, paddingHorizontal: 14, borderBottomWidth: 1, borderBottomColor: c.bd }}>
              <Txt s={13} w={600} mono c={c.mu} center style={{ width: 24 }}>{entry.n}</Txt>
              <Avatar name={entry.user} size={32} s={12.5} />
              <Txt s={14} w={550} style={{ flex: 1, minWidth: 0 }}>{entry.user}</Txt>
              <RankBadge rank={entry.rank} width={24} />
              <View style={{ alignItems: "flex-end", width: 70 }}>
                <Txt s={13.5} w={600} mono>{entry.pts}</Txt>
                <Txt s={11} mono c={c.yes}>{entry.pl}</Txt>
              </View>
            </View>
          ))}
        </Card>
      </ScrollView>
    </PageScreen>
  );
}
