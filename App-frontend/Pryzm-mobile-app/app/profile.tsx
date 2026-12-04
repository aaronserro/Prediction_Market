import { router } from "expo-router";
import { useEffect } from "react";
import { ScrollView, View } from "react-native";
import { RankBadge, XpBar } from "../src/components/graphics";
import { ApiFailure, Avatar, Button, Card, DataUnavailable, EmptyState, HeaderIconButton, LoadingState, PageScreen, Txt } from "../src/components/ui";
import { fmt, rankLabel, rankProgress } from "../src/data/pryzm";
import { myRank } from "../src/lib/market";
import { formatApiDate } from "../src/services/api/mobileData";
import { useStore } from "../src/store/AppStore";

export default function Profile() {
  const {
    c, user, ranks, fixtureDataEnabled, session, sessionState, loadError, restoreSession,
    myRank: apiRank, rankState, loadMyRank,
    userAwards, userAwardsPage, loadUserAwards, loadNextUserAwards,
  } = useStore();

  useEffect(() => {
    if (fixtureDataEnabled || session?.userId === null || session?.userId === undefined) return;
    Promise.all([loadMyRank(), loadUserAwards(session.userId, 0)]).catch(() => {});
  }, [fixtureDataEnabled, loadMyRank, loadUserAwards, session?.userId]);

  if (!fixtureDataEnabled) {
    if (sessionState === "loading") {
      return <PageScreen title="Profile"><LoadingState label="Loading account…" /></PageScreen>;
    }
    if (!session) {
      return (
        <PageScreen title="Profile">
          <ApiFailure
            message={loadError ?? "No authenticated account is available."}
            retry={() => { restoreSession().catch(() => {}); }}
          />
        </PageScreen>
      );
    }
    return (
      <PageScreen title="Profile" right={<HeaderIconButton name="settings-outline" onPress={() => router.push("/settings")} />}>
        <ScrollView contentContainerStyle={{ paddingTop: 24, paddingHorizontal: 16, paddingBottom: 28, gap: 14 }}>
          <View style={{ alignItems: "center", gap: 7 }}>
            <Avatar name={session.username ?? "Account"} size={76} s={30} bg={c.prs} color={c.prt} />
            <Txt s={22} w={650} ls={-0.03}>{session.username ?? "Account"}</Txt>
            <Txt s={13} c={c.mu}>Production account</Txt>
          </View>
          <Card style={{ overflow: "hidden" }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", padding: 14, borderBottomWidth: 1, borderBottomColor: c.bd }}>
              <Txt s={14} c={c.mu}>User ID</Txt>
              <Txt s={14} mono>{session.userId ?? "Unavailable"}</Txt>
            </View>
            <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 16, padding: 14 }}>
              <Txt s={14} c={c.mu}>Roles</Txt>
              <Txt s={14} style={{ flex: 1, textAlign: "right" }}>{session.roles.join(", ") || "Unavailable"}</Txt>
            </View>
          </Card>
          {rankState.state === "loading" && !apiRank ? <LoadingState label="Loading rank…" /> : null}
          {rankState.state === "error" && !apiRank ? (
            <ApiFailure message={rankState.error ?? "Rank details could not be loaded."} retry={() => { loadMyRank().catch(() => {}); }} />
          ) : null}
          {apiRank ? (() => {
            const progress = rankProgress(apiRank.overallPoints);
            const rankKey = ranks[progress.i];
            return (
              <Card style={{ padding: 18, gap: 16 }}>
                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                  <Txt s={13} c={c.mu}>Your rank</Txt>
                  <Txt s={13} w={500} c={c.pr} onPress={() => router.push("/leaderboard")}>Leaderboard →</Txt>
                </View>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
                  <RankBadge rank={rankKey} width={72} />
                  <View style={{ flex: 1 }}>
                    <Txt s={24} w={650} ls={-0.03}>{rankLabel(rankKey)}</Txt>
                    <Txt s={13} c={c.mu} style={{ marginTop: 2 }}>{apiRank.resolvedMarketsCount} markets resolved</Txt>
                    <Txt s={18} w={650} mono style={{ marginTop: 5 }}>{fmt(apiRank.overallPoints)} points</Txt>
                  </View>
                </View>
                <View>
                  <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 7 }}>
                    <Txt s={12.5} c={c.mu}>{progress.isMax ? "Highest rank reached" : `Progress to ${rankLabel(ranks[Math.min(progress.i + 1, ranks.length - 1)])}`}</Txt>
                    <Txt s={12.5} mono c={c.tx2}>{progress.isMax ? "Max" : `${fmt(apiRank.overallPoints)} / ${fmt(progress.next)}`}</Txt>
                  </View>
                  <XpBar pct={progress.pct} h={8} track={c.sf2} from={c.pr} to={c.am} />
                </View>
                {apiRank.updatedAt ? <Txt s={11.5} c={c.mu}>Updated {formatApiDate(apiRank.updatedAt)}</Txt> : null}
              </Card>
            );
          })() : null}

          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 4 }}>
            <Txt s={14} w={600}>Rank history</Txt>
            <Txt s={12.5} c={c.mu}>{userAwardsPage.totalElements} awards</Txt>
          </View>
          {userAwardsPage.state === "loading" && userAwards.length === 0 ? <LoadingState label="Loading rank history…" /> : null}
          {userAwardsPage.state === "error" && userAwards.length === 0 ? (
            <ApiFailure
              message={userAwardsPage.error ?? "Rank history could not be loaded."}
              retry={() => { if (session.userId !== null) loadUserAwards(session.userId, 0).catch(() => {}); }}
            />
          ) : null}
          {userAwardsPage.state === "ready" && userAwards.length === 0 ? (
            <EmptyState title="No rank history yet" message="Points will appear here after a market you participated in resolves." />
          ) : null}
          {userAwards.length > 0 ? (
            <Card style={{ overflow: "hidden" }}>
              {userAwards.map((award) => (
                <View key={`${award.marketId}:${award.userId}`} style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderBottomWidth: 1, borderBottomColor: c.bd }}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Txt s={14} w={550} numberOfLines={2}>{award.marketTitle}</Txt>
                    <Txt s={11.5} c={c.mu} style={{ marginTop: 3 }}>{formatApiDate(award.createdAt)}</Txt>
                  </View>
                  <Txt s={15} w={650} mono c={award.points >= 0 ? c.yes : c.no}>{award.points >= 0 ? "+" : ""}{fmt(award.points)}</Txt>
                </View>
              ))}
            </Card>
          ) : null}
          {userAwardsPage.hasNext ? (
            <Button
              label={userAwardsPage.state === "loading" ? "Loading…" : "Load more"}
              onPress={() => { loadNextUserAwards().catch(() => {}); }}
              disabled={userAwardsPage.state === "loading"}
              bg={c.sf}
              color={c.tx}
              border={c.bd}
              h={44}
              s={14}
            />
          ) : null}
        </ScrollView>
      </PageScreen>
    );
  }

  if (!user) {
    return <PageScreen title="Profile"><DataUnavailable title="Fixture profile is unavailable" /></PageScreen>;
  }

  const rank = myRank(user), ri = rank.rp.i;

  const stats: [string, string, string?][] = [[String(user.resolved), "Resolved"], ["61%", "Win rate"], ["+6,200", "Best trade", c.yes]];

  return (
    <PageScreen title="Profile" right={<HeaderIconButton name="settings-outline" onPress={() => router.push("/settings")} />}>
      <ScrollView contentContainerStyle={{ paddingTop: 20, paddingHorizontal: 16, paddingBottom: 28, gap: 14 }}>
        <View style={{ alignItems: "center", gap: 6 }}>
          <Avatar name={user.name} size={76} s={30} bg={c.prs} color={c.prt} />
          <Txt s={22} w={650} ls={-0.03}>{user.name}</Txt>
          <Txt s={13} c={c.mu}>Member since {user.joined}</Txt>
        </View>

        <Card style={{ flexDirection: "row" }}>
          {stats.map(([v, l, col], i) => (
            <View key={l} style={{ flex: 1, padding: 13, alignItems: "center", borderRightWidth: i < 2 ? 1 : 0, borderRightColor: c.bd }}>
              <Txt s={18} w={600} mono c={col ?? c.tx}>{v}</Txt>
              <Txt s={11.5} c={c.mu}>{l}</Txt>
            </View>
          ))}
        </Card>

        <Card style={{ padding: 18, gap: 16 }}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <Txt s={13} c={c.mu}>Your rank</Txt>
            <Txt s={13} w={500} c={c.pr} onPress={() => router.push("/leaderboard")}>Leaderboard →</Txt>
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
            <RankBadge rank={rank.rk} width={72} />
            <View>
              <Txt s={24} w={650} ls={-0.03}>{rank.label}</Txt>
              <Txt s={13} c={c.mu} style={{ marginTop: 2 }}>{user.resolved} markets resolved · top 22%</Txt>
            </View>
          </View>
          <View>
            <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 7 }}>
              <Txt s={12.5} c={c.mu}>Progress to {rank.nextLabel}</Txt>
              <Txt s={12.5} mono c={c.tx2}>{rank.xpText}</Txt>
            </View>
            <XpBar pct={rank.xpPct} h={8} track={c.sf2} from={c.pr} to={c.am} />
          </View>
          <View style={{ flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", paddingTop: 14, borderTopWidth: 1, borderTopColor: c.bd }}>
            {ranks.map((k, i) => (
              <RankBadge key={k} rank={k} width={32} opacity={i === ri ? 1 : i < ri ? 0.55 : 0.28} grayscale={i > ri} />
            ))}
          </View>
        </Card>

        <Txt s={14} w={600} style={{ marginTop: 4 }}>Rank breakdown</Txt>
        {([["Overall", user.overall], ["Trader", user.trader], ["Predictor", user.predictor]] as const).map(([l, pts]) => {
          const g = rankProgress(pts), k = ranks[g.i];
          return (
            <View key={l} style={{ flexDirection: "row", alignItems: "center", gap: 14, backgroundColor: c.sf, borderWidth: 1, borderColor: c.bd, borderRadius: 14, padding: 14 }}>
              <RankBadge rank={k} width={40} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" }}>
                  <Txt s={12} c={c.mu}>{l}</Txt>
                  <Txt s={12} w={500} mono c={c.tx2}>{pts} pts</Txt>
                </View>
                <Txt s={16} w={620} style={{ marginTop: 1, marginBottom: 7 }}>{rankLabel(k)}</Txt>
                <View style={{ height: 6, borderRadius: 99, backgroundColor: c.sf2, overflow: "hidden" }}>
                  <View style={{ height: "100%", width: `${g.pct}%`, backgroundColor: c.pr, borderRadius: 99 }} />
                </View>
                <Txt s={11} c={c.mu} style={{ marginTop: 4 }}>{g.isMax ? "Max" : "Next at " + g.next}</Txt>
              </View>
            </View>
          );
        })}
      </ScrollView>
    </PageScreen>
  );
}
