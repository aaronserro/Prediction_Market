import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LineChart } from "../../src/components/graphics";
import { ApiFailure, Badge, Button, Card, DataUnavailable, EmptyState, LoadingState, ScreenTitle, Segmented, Txt, UnderlineTabs } from "../../src/components/ui";
import { fmt, normSeries, sgn } from "../../src/data/pryzm";
import { openMarket, posRow } from "../../src/lib/market";
import { apiErrorMessage } from "../../src/services/api/client";
import { formatPzc } from "../../src/services/api/mobileData";
import { useStore } from "../../src/store/AppStore";
import { Palette } from "../../src/theme";

const RANGES = { "1D": [3, 0.4, "today"], "1W": [11, 1.6, "past week"], "1M": [23, 4.9, "past month"], ALL: [41, 18.4, "all time"] } as const;
type Range = keyof typeof RANGES;

function FixtureStat({ c, label, value, color, onPress, right, bottom }: { c: Palette; label: string; value: string; color?: string; onPress?: () => void; right?: boolean; bottom?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={{ width: "50%", paddingVertical: 13, paddingHorizontal: 16, borderRightWidth: right ? 1 : 0, borderBottomWidth: bottom ? 1 : 0, borderColor: c.bd }}>
      <Txt s={12} c={c.mu} style={{ marginBottom: 3 }}>{label}</Txt>
      <Txt s={17} w={600} mono ls={-0.03} c={color ?? c.tx}>{value}</Txt>
    </Pressable>
  );
}

export default function Portfolio() {
  const { c, bal, pos, px, posValue, pl, total, markets, resolved, realDataUnavailable, fixtureDataEnabled } = useStore();
  const insets = useSafeAreaInsets();
  const [range, setRange] = useState<Range>("1M");
  const [tab, setTab] = useState("Open");

  if (!fixtureDataEnabled) return <ProductionPortfolio />;

  const [seed, chg, lbl] = RANGES[range];
  const won = resolved.filter((r) => r.won).length;
  const rows = pos.map((x) => posRow(x, px, c, markets)).filter((row) => row !== null);

  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top }}>
      {realDataUnavailable ? (
        <><View style={{ padding: 16 }}><ScreenTitle title="Portfolio" sub="Track your active positions across markets" /></View><DataUnavailable title="Real portfolio data is not configured" /></>
      ) : (
      <ScrollView contentContainerStyle={{ paddingTop: 4, paddingHorizontal: 16, paddingBottom: 20, gap: 16 }} showsVerticalScrollIndicator={false}>
        <ScreenTitle title="Portfolio" sub="Track your active positions across markets" />

        <Card style={{ overflow: "hidden" }}>
          <View style={{ paddingTop: 16, paddingHorizontal: 16 }}>
            <Txt s={12.5} c={c.mu} style={{ marginBottom: 4 }}>Portfolio value</Txt>
            <View style={{ flexDirection: "row", alignItems: "baseline", gap: 7 }}>
              <Txt s={32} w={600} mono ls={-0.05}>{fmt(total)}</Txt>
              <Txt s={13} c={c.mu}>PZC</Txt>
            </View>
            <Txt s={12.5} w={500} mono c={c.yes} style={{ marginTop: 3 }}>
              {"+" + fmt((total * chg) / 100) + " (+" + chg.toFixed(1) + "%)"} <Txt s={12.5} c={c.mu}>{lbl}</Txt>
            </Txt>
          </View>
          <LineChart height={110} lines={[{ pts: normSeries(seed, 50), color: c.pr }]} area={{ color: c.prs }} style={{ marginTop: 12 }} />
          <View style={{ paddingTop: 10, paddingHorizontal: 16, paddingBottom: 14 }}>
            <Segmented items={Object.keys(RANGES) as Range[]} value={range} onChange={setRange} h={28} s={12.5} mono />
          </View>
          <View style={{ flexDirection: "row", flexWrap: "wrap", borderTopWidth: 1, borderTopColor: c.bd }}>
            <FixtureStat c={c} label="Cash balance" value={fmt(bal)} onPress={() => router.push("/wallet")} right bottom />
            <FixtureStat c={c} label="In positions" value={fmt(posValue)} bottom />
            <FixtureStat c={c} label="Open P/L" value={sgn(pl)} color={pl >= 0 ? c.yes : c.no} right />
            <FixtureStat c={c} label="Win rate" value={(resolved.length ? Math.round((won / resolved.length) * 100) : 0) + "%"} />
          </View>
        </Card>

        <Card style={{ overflow: "hidden" }}>
          <UnderlineTabs items={[{ label: "Open", count: pos.length }, { label: "Resolved", count: resolved.length }]} value={tab} onChange={setTab} />
          {tab === "Open" ? (
            rows.length ? (
              rows.map((p) => (
                <Pressable key={p.mid + p.oi} onPress={() => openMarket(p.mid)} style={{ paddingVertical: 14, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: c.bd, gap: 9 }}>
                  <View style={{ flexDirection: "row", gap: 10, alignItems: "flex-start" }}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Txt s={14} w={600} lh={1.35}>{p.title}</Txt>
                      <Txt s={12} c={c.mu} style={{ marginTop: 2 }}>{p.cat} · Closes {p.close}</Txt>
                    </View>
                    <Badge label={p.side} bg={p.sideBg} color={p.sideColor} />
                  </View>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                    <Txt s={12.5} mono c={c.mu}>{p.qtyFmt} sh</Txt>
                    <Txt s={12.5} mono c={c.mu}>{p.avg} → <Txt s={12.5} mono>{p.now}</Txt></Txt>
                    <Txt s={12.5} mono style={{ marginLeft: "auto" }}>{p.value}</Txt>
                    <Txt s={12.5} mono w={600} c={p.plColor}>{p.pl} <Txt s={11.5} mono c={p.plColor}>{p.plPct}</Txt></Txt>
                  </View>
                </Pressable>
              ))
            ) : (
              <View style={{ paddingVertical: 32, paddingHorizontal: 20, alignItems: "center", gap: 8 }}>
                <Txt s={16} w={650}>No Positions Yet</Txt>
                <Txt s={13.5} lh={1.5} c={c.mu} center>You haven&apos;t made any trades yet. Start trading on markets to build your portfolio.</Txt>
                <Button label="Browse Markets" onPress={() => router.navigate("/(tabs)/search")} bg={c.am} color="#1d1300" h={42} s={14} radius={10} style={{ marginTop: 8, paddingHorizontal: 18 }} />
              </View>
            )
          ) : (
            resolved.map((r) => {
              const d = r.payout - r.cost;
              return (
                <View key={r.title} style={{ paddingVertical: 14, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: c.bd, gap: 9 }}>
                  <View style={{ flexDirection: "row", gap: 10, alignItems: "flex-start" }}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Txt s={14} w={600} lh={1.35}>{r.title}</Txt>
                      <Txt s={12} c={c.mu} style={{ marginTop: 2 }}>Resolved {r.date} · Your pick: {r.pick}</Txt>
                    </View>
                    <Badge label={r.won ? "Won" : "Lost"} bg={r.won ? c.yess : c.nos} color={r.won ? c.yes : c.no} />
                  </View>
                  <View style={{ flexDirection: "row", gap: 12 }}>
                    <Txt s={12.5} mono c={c.mu}>{fmt(r.qty)} sh</Txt>
                    <Txt s={12.5} mono c={c.mu}>Payout <Txt s={12.5} mono>{fmt(r.payout)}</Txt></Txt>
                    <Txt s={12.5} mono w={600} c={d >= 0 ? c.yes : c.no} style={{ marginLeft: "auto" }}>{sgn(d)}</Txt>
                  </View>
                </View>
              );
            })
          )}
        </Card>
      </ScrollView>
      )}
    </View>
  );
}

function ProductionPortfolio() {
  const {
    c, wallet, apiPositions, positionsPage, refreshAccountData,
    loadNextPositions, setApiSheet,
  } = useStore();
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState("Open");
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState<string | null>(null);

  useEffect(() => {
    void refreshAccountData().catch((error: unknown) => setRefreshError(apiErrorMessage(error)));
  }, [refreshAccountData]);

  const refresh = async () => {
    setRefreshing(true);
    setRefreshError(null);
    try {
      await refreshAccountData();
    } catch (error) {
      setRefreshError(apiErrorMessage(error));
    } finally {
      setRefreshing(false);
    }
  };

  const open = apiPositions.filter((position) => position.quantity > 0);
  const settled = apiPositions.filter((position) => position.quantity === 0 || position.realizedPnlCents !== 0);
  const visible = tab === "Open" ? open : settled;
  const marketValue = open.reduce((sum, position) => sum + position.marketValueCents, 0);
  const unrealized = open.reduce((sum, position) => sum + position.unrealizedPnlCents, 0);
  const realized = apiPositions.reduce((sum, position) => sum + position.realizedPnlCents, 0);

  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top }}>
      <ScrollView
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { void refresh(); }} tintColor={c.pr} />}
        contentContainerStyle={{ paddingTop: 4, paddingHorizontal: 16, paddingBottom: 24, gap: 16 }}
      >
        <ScreenTitle title="Portfolio" sub="Server-authoritative balances and positions" />
        <Card style={{ padding: 16, gap: 12 }}>
          <View><Txt s={12.5} c={c.mu}>Portfolio value</Txt><Txt s={32} w={600} mono>{formatPzc((wallet?.balanceCents ?? 0) + marketValue)} <Txt s={13} c={c.mu}>PZC</Txt></Txt></View>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
            <Summary label="Cash" value={formatPzc(wallet?.balanceCents ?? 0)} />
            <Summary label="Positions" value={formatPzc(marketValue)} />
            <Summary label="Unrealized P/L" value={`${unrealized >= 0 ? "+" : "−"}${formatPzc(Math.abs(unrealized))}`} color={unrealized >= 0 ? c.yes : c.no} />
            <Summary label="Realized P/L" value={`${realized >= 0 ? "+" : "−"}${formatPzc(Math.abs(realized))}`} color={realized >= 0 ? c.yes : c.no} />
          </View>
        </Card>

        {refreshError ? <ApiFailure message={refreshError} retry={() => { void refresh(); }} /> : null}
        {positionsPage.state === "error" ? <ApiFailure message={positionsPage.error ?? "Unable to load positions."} retry={() => { void refresh(); }} /> : null}

        <Card style={{ overflow: "hidden" }}>
          <UnderlineTabs items={[{ label: "Open", count: open.length }, { label: "Resolved", count: settled.length }]} value={tab} onChange={setTab} />
          {positionsPage.state === "loading" && !apiPositions.length ? <LoadingState label="Loading positions…" /> : null}
          {visible.map((position) => {
            const row = posRow(position, c);
            return (
              <Pressable key={`${position.marketId}:${position.outcomeId}`} onPress={() => openMarket(position.marketId)} style={{ padding: 14, borderBottomWidth: 1, borderBottomColor: c.bd, gap: 9 }}>
                <View style={{ flexDirection: "row", gap: 10 }}>
                  <View style={{ flex: 1 }}><Txt s={14} w={600}>{row.title}</Txt><Txt s={12} c={c.mu}>{row.side}</Txt></View>
                  <Badge label={position.quantity > 0 ? "Open" : "Settled"} bg={position.quantity > 0 ? c.prs : c.sf2} color={position.quantity > 0 ? c.prt : c.tx2} />
                </View>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
                  <Txt s={12.5} mono c={c.mu}>{row.qtyFmt} shares</Txt>
                  <Txt s={12.5} mono c={c.mu}>Avg {formatPzc(position.avgBuyPriceCents)}</Txt>
                  <Txt s={12.5} mono>Value {row.value}</Txt>
                  <Txt s={12.5} mono w={600} c={row.plColor}>{row.pl} ({row.plPct})</Txt>
                  {position.quantity > 0 ? <Button label="Sell" onPress={() => setApiSheet({ marketId: position.marketId, outcomeId: position.outcomeId, side: "SELL" })} bg={c.nos} color={c.no} h={32} s={12.5} radius={8} style={{ marginLeft: "auto", paddingHorizontal: 12 }} /> : null}
                </View>
                {position.realizedPnlCents !== 0 ? <Txt s={12} c={position.realizedPnlCents >= 0 ? c.yes : c.no}>Realized: {position.realizedPnlCents >= 0 ? "+" : "−"}{formatPzc(Math.abs(position.realizedPnlCents))} PZC</Txt> : null}
              </Pressable>
            );
          })}
          {positionsPage.state === "ready" && !visible.length ? <EmptyState title={tab === "Open" ? "No open positions" : "No settled positions"} message={tab === "Open" ? "Browse markets to place your first trade." : "Settled positions will appear here."} /> : null}
          {positionsPage.hasNext ? <View style={{ padding: 14 }}><Button label={positionsPage.state === "loading" ? "Loading…" : "Load more"} disabled={positionsPage.state === "loading"} onPress={() => { void loadNextPositions(); }} bg={c.sf} color={c.tx} border={c.bd2} /></View> : null}
        </Card>
      </ScrollView>
    </View>
  );
}

function Summary({ label, value, color }: { label: string; value: string; color?: string }) {
  const { c } = useStore();
  return <View style={{ width: "47%" }}><Txt s={12} c={c.mu}>{label}</Txt><Txt s={15} w={600} mono c={color}>{value}</Txt></View>;
}
