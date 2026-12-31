// Built with HeroUI Native. The provider and theme are scoped to this screen,
// so the rest of the app is unaffected.
import "../../global.css";

import { Href, router } from "expo-router";
import { HeroUINativeProvider, ListGroup, Separator } from "heroui-native";
import { Fragment, useCallback, useEffect, useLayoutEffect, useState } from "react";
import { RefreshControl, ScrollView, Text, useWindowDimensions, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ScopedTheme, Uniwind } from "uniwind";
import { CountingNumber, formatCount } from "../../src/components/CountingNumber";
import { RankBadge, XpBar } from "../../src/components/graphics";
import { ApiFailure, AppHeader, Card, EmptyState, Icon, IconName, IconTile, LoadingState, Txt } from "../../src/components/ui";
import { rankLabel, rankProgress, RANKS } from "../../src/data/pryzm";
import { openMarket } from "../../src/lib/market";
import { apiErrorMessage } from "../../src/services/api/client";
import { useStore } from "../../src/store/AppStore";

type Holding = { key: string; marketId: string; outcome?: number; title: string; side: string; shares: number; value: number; pnl: number };

type Props = {
  /** Amounts in PZC; null until loaded. */
  total: number | null; pnl: number | null; cash: number | null;
  points: number | null;
  /** Null until loaded. */
  holdings: Holding[] | null;
  decimals: number;
  error?: string | null; refreshing?: boolean; onRefresh?: () => void;
};

export default function Home() {
  const { fixtureDataEnabled, theme } = useStore();
  // HeroUI's surfaces follow Uniwind's global theme, which starts as the phone's own setting.
  useLayoutEffect(() => { Uniwind.setTheme(theme); }, [theme]);
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ScopedTheme theme={theme}>
        <HeroUINativeProvider config={{ devInfo: { stylingPrinciples: false } }}>
          {fixtureDataEnabled ? <FixtureHome /> : <ProductionHome />}
        </HeroUINativeProvider>
      </ScopedTheme>
    </GestureHandlerRootView>
  );
}

function FixtureHome() {
  const { user, bal, total, pl, pos, px, resolved, marketById } = useStore();
  const holdings = pos.flatMap((x): Holding[] => {
    const market = marketById(x.mid);
    const price = px[x.mid]?.[x.oi];
    if (!market || price === undefined) return [];
    return [{ key: `${x.mid}:${x.oi}`, marketId: x.mid, outcome: x.oi, title: market.title, side: market.o[x.oi][0], shares: x.qty, value: x.qty * price, pnl: x.qty * (price - x.avg) }];
  });
  const realized = resolved.reduce((sum, x) => sum + x.payout - x.cost, 0);
  return <HomeView total={total} cash={bal} pnl={pl + realized} points={user?.overall ?? null} holdings={holdings} decimals={0} />;
}

function ProductionHome() {
  const { wallet, myRank, apiPositions, positionsSummary, positionsPage, refreshAccountData, loadNextPositions, loadMyRank } = useStore();
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    () => Promise.all([
      refreshAccountData().then(() => setError(null), (reason: unknown) => setError(apiErrorMessage(reason))),
      // The rank is optional here: without it the screen still works.
      loadMyRank().catch(() => {}),
    ]),
    [loadMyRank, refreshAccountData],
  );
  useEffect(() => { void load(); }, [load]);

  // This screen lists every position, so keep going until the last page is in.
  useEffect(() => {
    if (positionsPage.state === "ready" && positionsPage.hasNext) {
      loadNextPositions().catch((reason: unknown) => setError(apiErrorMessage(reason)));
    }
  }, [loadNextPositions, positionsPage]);

  const refresh = () => {
    setRefreshing(true);
    void load().finally(() => setRefreshing(false));
  };

  // A position sold in full stays in the API with no shares.
  const holdings = apiPositions.filter((x) => x.quantity > 0).map((x): Holding => ({
    key: x.outcomeId, marketId: x.marketId, title: x.marketTitle, side: x.outcomeName, shares: x.quantity,
    value: x.marketValueCents / 100, pnl: x.unrealizedPnlCents / 100,
  }));

  return (
    <HomeView
      total={positionsSummary ? positionsSummary.netWorthCents / 100 : null}
      pnl={positionsSummary ? positionsSummary.totalPnlCents / 100 : null}
      cash={wallet ? wallet.balanceCents / 100 : null}
      points={myRank?.overallPoints ?? null}
      holdings={positionsSummary ? holdings : null}
      decimals={2}
      error={error}
      refreshing={refreshing}
      onRefresh={refresh}
    />
  );
}

const NUMERIC = { fontVariant: ["tabular-nums" as const] };
const tone = (value: number) => (value >= 0 ? "text-success" : "text-danger");

function HomeView({ total, pnl, cash, points, holdings, decimals, error, refreshing = false, onRefresh }: Props) {
  const { c } = useStore();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();

  // Sized for the final value, so the text does not shrink while it counts up.
  const totalText = formatCount(total ?? 0, { decimals });
  const size = Math.min(52, Math.floor((width - 90) / (totalText.length * 0.6)));
  const sorted = [...(holdings ?? [])].sort((a, b) => b.value - a.value);

  return (
    <View className="flex-1 bg-background" style={{ paddingTop: insets.top }}>
      <AppHeader />
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingTop: 16, paddingBottom: 32, paddingHorizontal: 20 }}
        showsVerticalScrollIndicator={false}
        refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={c.pr} /> : undefined}
      >
        {total !== null ? (
          <View className="gap-1">
            <Text className="font-medium text-sm text-muted">Portfolio value</Text>
            <Text numberOfLines={1} adjustsFontSizeToFit accessibilityLabel={`Portfolio value ${totalText} PZC`} className="font-semibold text-foreground" style={[NUMERIC, { fontSize: size, letterSpacing: size * -0.03 }]}>
              <CountingNumber value={total} decimals={decimals} />
              <Text className="font-medium text-muted" style={{ fontSize: 18, letterSpacing: 0 }}> PZC</Text>
            </Text>
          </View>
        ) : null}

        {points !== null || pnl !== null ? (
          <ListGroup className="mt-6 p-0">
            {points !== null ? <RankRow points={points} /> : null}
            {points !== null && pnl !== null ? <Separator className="mx-4" /> : null}
            {pnl !== null ? (
              <View className="flex-row items-center justify-between px-4 py-4">
                <Text className="font-medium text-base text-foreground">Total P&L</Text>
                <Text accessibilityLabel={`Total P&L ${formatCount(pnl, { decimals, signed: true })} PZC`} className={`font-semibold text-lg ${tone(pnl)}`} style={NUMERIC}>
                  <CountingNumber value={pnl} decimals={decimals} signed />
                </Text>
              </View>
            ) : null}
          </ListGroup>
        ) : null}

        <View className="mt-3 flex-row gap-3">
          <LinkCard icon="wallet-outline" bg={c.ams} color={c.amt} title="Wallet" detail={cash === null ? "Balance and funds" : `${formatCount(cash, { decimals })} PZC`} href="/wallet" />
          <LinkCard icon="podium-outline" bg={c.yess} color={c.yes} title="Leaderboard" detail="See the rankings" href="/leaderboard" />
        </View>

        {error ? <ApiFailure message={error} retry={onRefresh} /> : null}
        {holdings === null && !error ? <LoadingState label="Loading your account…" /> : null}

        {holdings !== null ? (
          <Text accessibilityRole="header" className="mb-3 mt-8 font-semibold text-xl text-foreground">Positions</Text>
        ) : null}
        {sorted.length ? (
          <ListGroup className="p-0">
            {sorted.map((h, i) => (
              <Fragment key={h.key}>
                {i ? <Separator className="mx-4" /> : null}
                <ListGroup.Item onPress={() => openMarket(h.marketId, h.outcome)}>
                  <ListGroup.ItemPrefix>
                    <View className="size-10 items-center justify-center rounded-full" style={{ backgroundColor: h.pnl >= 0 ? c.yess : c.nos }}>
                      <Icon name={h.pnl >= 0 ? "trending-up" : "trending-down"} size={18} color={h.pnl >= 0 ? c.yes : c.no} />
                    </View>
                  </ListGroup.ItemPrefix>
                  <ListGroup.ItemContent>
                    <ListGroup.ItemTitle numberOfLines={2}>{h.title}</ListGroup.ItemTitle>
                    <ListGroup.ItemDescription>{h.side} · {formatCount(h.shares)} {h.shares === 1 ? "share" : "shares"}</ListGroup.ItemDescription>
                  </ListGroup.ItemContent>
                  <View className="items-end gap-0.5">
                    <Text className="font-semibold text-base text-foreground" style={NUMERIC}><CountingNumber value={h.value} decimals={decimals} /></Text>
                    <Text className={`font-medium text-sm ${tone(h.pnl)}`} style={NUMERIC}><CountingNumber value={h.pnl} decimals={decimals} signed /></Text>
                  </View>
                </ListGroup.Item>
              </Fragment>
            ))}
          </ListGroup>
        ) : holdings !== null ? <EmptyState title="No open positions" /> : null}
      </ScrollView>
    </View>
  );
}

function LinkCard({ icon, bg, color, title, detail, href }: { icon: IconName; bg: string; color: string; title: string; detail: string; href: Href }) {
  const { c } = useStore();
  return (
    <Card onPress={() => router.push(href)} style={{ flex: 1, minWidth: 0, padding: 16, gap: 14, borderRadius: 24 }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <IconTile name={icon} bg={bg} color={color} size={38} radius={19} iconSize={19} />
        <Icon name="chevron-forward" size={17} color={c.mu} />
      </View>
      <View style={{ gap: 2 }}>
        <Txt s={15} w={600}>{title}</Txt>
        <Txt s={13} c={c.mu} numberOfLines={1}>{detail}</Txt>
      </View>
    </Card>
  );
}

function RankRow({ points }: { points: number }) {
  const { c } = useStore();
  const progress = rankProgress(points);
  const rank = RANKS[progress.i];
  return (
    <View className="flex-row items-center gap-4 px-4 py-4">
      <RankBadge rank={rank} width={44} />
      <View className="flex-1 gap-2">
        <View className="flex-row items-baseline justify-between gap-2">
          <Text className="font-semibold text-base text-foreground">{rankLabel(rank)}</Text>
          <Text className="font-normal text-xs text-muted" style={NUMERIC}>
            {progress.isMax ? `${formatCount(points)} XP` : `${formatCount(points)} / ${formatCount(progress.next)} XP to ${rankLabel(RANKS[progress.i + 1])}`}
          </Text>
        </View>
        <XpBar pct={progress.pct} h={6} track={c.sf2} from={c.pr} to={c.am} />
      </View>
    </View>
  );
}
