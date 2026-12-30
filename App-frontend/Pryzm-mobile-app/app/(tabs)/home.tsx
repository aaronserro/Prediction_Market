// Design mockup: Home rebuilt with HeroUI Native. The provider and theme are
// scoped to this screen, so the rest of the app is unaffected.
import "../../global.css";

import { router } from "expo-router";
import { Button, Chip, HeroUINativeProvider, ListGroup, Separator, Tabs } from "heroui-native";
import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { RefreshControl, ScrollView, Text, useWindowDimensions, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ScopedTheme } from "uniwind";
import { CountingNumber, formatCount } from "../../src/components/CountingNumber";
import { NetWorthChart } from "../../src/components/NetWorthChart";
import { ApiFailure, Icon, IconName } from "../../src/components/ui";
import { normSeries } from "../../src/data/pryzm";
import { openMarket } from "../../src/lib/market";
import { apiErrorMessage } from "../../src/services/api/client";
import { useStore } from "../../src/store/AppStore";

type Holding = { key: string; marketId: string; outcome?: number; title: string; side: string; shares: number; value: number; pnl: number };

type Props = {
  /** Amounts in PZC; null until loaded. */
  cash: number | null; invested: number | null; pnl: number | null;
  holdings: Holding[];
  decimals: number;
  error?: string | null; refreshing?: boolean; onRefresh?: () => void;
};

export default function Home() {
  const { fixtureDataEnabled, theme } = useStore();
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
  const { bal, posValue, pl, pos, px, marketById } = useStore();
  const holdings = pos.flatMap((x): Holding[] => {
    const market = marketById(x.mid);
    const price = px[x.mid]?.[x.oi];
    if (!market || price === undefined) return [];
    return [{ key: `${x.mid}:${x.oi}`, marketId: x.mid, outcome: x.oi, title: market.title, side: market.o[x.oi][0], shares: x.qty, value: x.qty * price, pnl: x.qty * (price - x.avg) }];
  });
  return <HomeView cash={bal} invested={posValue} pnl={pl} holdings={holdings} decimals={0} />;
}

function ProductionHome() {
  const { wallet, apiPositions, positionsPage, refreshAccountData } = useStore();
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    () => refreshAccountData().then(() => setError(null), (reason: unknown) => setError(apiErrorMessage(reason))),
    [refreshAccountData],
  );
  useEffect(() => { void load(); }, [load]);

  const refresh = () => {
    setRefreshing(true);
    void load().finally(() => setRefreshing(false));
  };

  // Never show a zero balance before the real one has loaded.
  const ready = positionsPage.state === "ready" || apiPositions.length > 0;
  const holdings = apiPositions.map((x): Holding => ({
    key: x.outcomeId, marketId: x.marketId, title: x.marketTitle, side: x.outcomeName, shares: x.quantity,
    value: x.marketValueCents / 100, pnl: x.unrealizedPnlCents / 100,
  }));

  return (
    <HomeView
      cash={wallet ? wallet.balanceCents / 100 : null}
      invested={ready ? apiPositions.reduce((sum, x) => sum + x.marketValueCents, 0) / 100 : null}
      pnl={ready ? apiPositions.reduce((sum, x) => sum + x.unrealizedPnlCents, 0) / 100 : null}
      holdings={holdings}
      decimals={2}
      error={error}
      refreshing={refreshing}
      onRefresh={refresh}
    />
  );
}

const RANGES = ["1W", "1M", "3M", "1Y", "All"];
const NUMERIC = { fontVariant: ["tabular-nums" as const] };

function HomeView({ cash, invested, pnl, holdings, decimals, error, refreshing = false, onRefresh }: Props) {
  const { c } = useStore();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [range, setRange] = useState("1M");
  // There is no net-worth history in the backend yet, so the curve is a labelled sample.
  const sample = useMemo(() => normSeries(41 + RANGES.indexOf(range) * 17, 26), [range]);

  const total = cash === null || invested === null ? null : cash + invested;
  const totalText = total === null ? "—" : formatCount(total, { decimals });
  // Sized for the final value, so the text does not shrink while it counts up.
  const size = Math.min(56, Math.floor((width - 90) / (totalText.length * 0.6)));
  const cost = invested !== null && pnl !== null ? invested - pnl : 0;
  const top = [...holdings].sort((a, b) => b.value - a.value).slice(0, 4);

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerStyle={{ paddingTop: insets.top + 28, paddingBottom: 32 }}
      showsVerticalScrollIndicator={false}
      refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={c.pr} /> : undefined}
    >
      <View className="items-center gap-3 px-5">
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          accessibilityLabel={total === null ? "Net worth loading" : `Net worth ${totalText} PZC`}
          className="font-semibold text-foreground"
          style={[NUMERIC, { fontSize: size, letterSpacing: size * -0.03 }]}
        >
          {total === null ? "—" : <CountingNumber value={total} decimals={decimals} />}
          <Text className="font-medium text-muted" style={{ fontSize: 18, letterSpacing: 0 }}> PZC</Text>
        </Text>
        {pnl !== null ? (
          <Chip variant="soft" size="lg" className="self-center" color={pnl >= 0 ? "success" : "danger"} accessibilityLabel={`Open P/L ${formatCount(pnl, { decimals, signed: true })} PZC`}>
            <Icon name={pnl >= 0 ? "arrow-up" : "arrow-down"} size={13} color={pnl >= 0 ? c.yes : c.no} />
            <Chip.Label style={NUMERIC}>
              <CountingNumber value={pnl} decimals={decimals} signed />
              {cost > 0 ? ` (${Math.abs((pnl / cost) * 100).toFixed(1)}%)` : ""} open P/L
            </Chip.Label>
          </Chip>
        ) : null}
      </View>

      {error ? <ApiFailure message={error} retry={onRefresh} /> : null}

      <View className="mt-6">
        <NetWorthChart values={sample} color={c.pr} />
      </View>
      <Tabs value={range} onValueChange={setRange} className="mt-4 px-5">
        <Tabs.List className="w-full">
          <Tabs.Indicator />
          {RANGES.map((label) => (
            <Tabs.Trigger key={label} value={label} className="flex-1">
              <Tabs.Label>{label}</Tabs.Label>
            </Tabs.Trigger>
          ))}
        </Tabs.List>
      </Tabs>
      <Text className="mt-2 text-center font-normal text-xs text-muted">Sample chart, not your real history</Text>

      <View className="mt-6 flex-row gap-3 px-5">
        <Button size="lg" className="flex-1 rounded-full" onPress={() => router.push("/search")}>
          <Button.Label>Trade</Button.Label>
        </Button>
        <Button size="lg" variant="tertiary" className="flex-1 rounded-full" onPress={() => router.push("/wallet")}>
          <Button.Label>Add funds</Button.Label>
        </Button>
      </View>

      <Section title="Accounts">
        <AccountRow icon="wallet-outline" title="Cash" detail="Ready to trade" value={cash} decimals={decimals} onPress={() => router.push("/wallet")} />
        <Separator className="mx-4" />
        <AccountRow icon="trending-up-outline" title="Predictions" detail={invested === null ? "Loading" : `${holdings.length} open ${holdings.length === 1 ? "position" : "positions"}`} value={invested} decimals={decimals} onPress={() => router.push("/portfolio")} />
      </Section>

      {top.length ? (
        <Section title="Top holdings" action={<Button size="sm" variant="ghost" onPress={() => router.push("/portfolio")}><Button.Label className="text-accent">See all</Button.Label></Button>}>
          {top.map((h, i) => (
            <Fragment key={h.key}>
              {i ? <Separator className="mx-4" /> : null}
              <ListGroup.Item onPress={() => openMarket(h.marketId, h.outcome)}>
                <ListGroup.ItemContent>
                  <ListGroup.ItemTitle numberOfLines={2}>{h.title}</ListGroup.ItemTitle>
                  <ListGroup.ItemDescription>{h.side} · {formatCount(h.shares)} shares</ListGroup.ItemDescription>
                </ListGroup.ItemContent>
                <View className="items-end gap-0.5">
                  <Text className="font-semibold text-base text-foreground" style={NUMERIC}><CountingNumber value={h.value} decimals={decimals} /></Text>
                  <Text className={`font-medium text-sm ${h.pnl >= 0 ? "text-success" : "text-danger"}`} style={NUMERIC}><CountingNumber value={h.pnl} decimals={decimals} signed /></Text>
                </View>
              </ListGroup.Item>
            </Fragment>
          ))}
        </Section>
      ) : null}
    </ScrollView>
  );
}

function Section({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <View className="mt-8 px-5">
      <View className="mb-2 min-h-9 flex-row items-center justify-between">
        <Text className="font-semibold text-xl text-foreground">{title}</Text>
        {action}
      </View>
      <ListGroup className="p-0">{children}</ListGroup>
    </View>
  );
}

function AccountRow({ icon, title, detail, value, decimals, onPress }: { icon: IconName; title: string; detail: string; value: number | null; decimals: number; onPress: () => void }) {
  const { c } = useStore();
  return (
    <ListGroup.Item onPress={onPress}>
      <ListGroup.ItemPrefix>
        <View className="size-10 items-center justify-center rounded-full bg-default">
          <Icon name={icon} size={19} color={c.tx} />
        </View>
      </ListGroup.ItemPrefix>
      <ListGroup.ItemContent>
        <ListGroup.ItemTitle>{title}</ListGroup.ItemTitle>
        <ListGroup.ItemDescription>{detail}</ListGroup.ItemDescription>
      </ListGroup.ItemContent>
      <Text className="font-semibold text-base text-foreground" style={NUMERIC}>
        {value === null ? "—" : <CountingNumber value={value} decimals={decimals} />}
      </Text>
      <ListGroup.ItemSuffix />
    </ListGroup.Item>
  );
}
