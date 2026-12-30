import { useFocusEffect } from "expo-router";
import { ReactElement, useCallback, useMemo, useState } from "react";
import { FlatList, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ApiFailure, Avatar, Button, Chips, EmptyState, LoadingState, Txt } from "../../src/components/ui";
import { ago, DAY, fmt } from "../../src/data/pryzm";
import { openMarket } from "../../src/lib/market";
import { closeDate, tradeTime } from "../../src/lib/odds";
import { mergeTradeFeed } from "../../src/lib/tradeFeed";
import { formatPzc } from "../../src/services/api/mobileData";
import { useStore } from "../../src/store/AppStore";

const SORTS = ["Recently traded", "Largest"] as const;

/** One trade; `total` is only compared, `totalText` is shown. */
type Row = {
  id: string; marketId: string; market: string; user: string; mine: boolean; buy: boolean;
  shares: number; outcome: string; at: number; total: number; totalText: string;
};

export default function Activity() {
  const { fixtureDataEnabled } = useStore();
  return fixtureDataEnabled ? <FixtureActivity /> : <ProductionActivity />;
}

function FixtureActivity() {
  const { feed, marketById } = useStore();
  const rows = feed.flatMap((t): Row[] => {
    const market = marketById(t.mid);
    if (!market) return [];
    const total = t.qty * t.price;
    return [{ id: t.id, marketId: t.mid, market: market.title, user: t.user, mine: t.user.endsWith("(you)"), buy: t.side === "BUY", shares: t.qty, outcome: market.o[t.oi][0], at: t.at, total, totalText: fmt(total) }];
  });
  return <TradeHistory rows={rows} complete footer={rows.length ? null : <EmptyState title="No trades yet" />} />;
}

function ProductionActivity() {
  const { c, session, tradesByMarket, tradePages, tradeFeedState, loadTradeFeed, loadMarketTrades } = useStore();
  const [refreshing, setRefreshing] = useState(false);

  useFocusEffect(useCallback(() => { void loadTradeFeed(); }, [loadTradeFeed]));

  const refresh = () => {
    setRefreshing(true);
    void loadTradeFeed(true).finally(() => setRefreshing(false));
  };

  const { trades, next } = useMemo(() => mergeTradeFeed(tradesByMarket, tradePages), [tradesByMarket, tradePages]);
  const loading = tradeFeedState === "idle" || tradeFeedState === "loading";
  // Markets arrive one by one; wait for all of them before showing the first history.
  const [settled, setSettled] = useState(false);
  if (!settled && !loading) setSettled(true);
  const loadingMore = next.some((id) => tradePages[id]?.state === "loading");

  const rows = settled ? trades.map((t): Row => ({
    id: String(t.id), marketId: t.marketId, market: t.marketTitle, user: t.user, mine: t.user === session?.username, buy: t.side === "BUY",
    shares: t.quantity, outcome: t.outcomeName, at: tradeTime(t.createdAt), total: t.totalAmount, totalText: formatPzc(t.totalAmount),
  })) : [];

  return (
    <TradeHistory
      rows={rows}
      complete={!next.length && tradeFeedState !== "error"}
      refreshing={refreshing}
      onRefresh={refresh}
      footer={
        !settled ? <LoadingState label="Loading trades…" /> : (
          <>
            {tradeFeedState === "error" ? <ApiFailure message={rows.length ? "Some markets’ trades could not be loaded." : "Unable to load trades."} retry={() => { void loadTradeFeed(); }} /> : null}
            {tradeFeedState === "ready" && !rows.length ? <EmptyState title="No trades yet" /> : null}
            {next.length ? (
              <Button
                label={loadingMore ? "Loading…" : "Load more"} disabled={loadingMore || loading} bg={c.sf} color={c.tx} h={46} s={14} style={{ margin: 20 }}
                onPress={() => { void Promise.allSettled(next.map((id) => loadMarketTrades(id, (tradePages[id]?.page ?? 0) + 1))); }}
              />
            ) : null}
          </>
        )
      }
    />
  );
}

const when = (at: number) => (Date.now() - at < DAY ? `${ago(at)} ago` : closeDate(new Date(at).toISOString()));

function TradeHistory({ rows, complete, footer, refreshing = false, onRefresh }: { rows: Row[]; complete: boolean; footer: ReactElement | null; refreshing?: boolean; onRefresh?: () => void }) {
  const { c } = useStore();
  const insets = useSafeAreaInsets();
  const [sort, setSort] = useState<(typeof SORTS)[number]>("Recently traded");
  const sorted = [...rows].sort((a, b) => (sort === "Largest" ? b.total - a.total : 0) || b.at - a.at);

  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top }}>
      <View style={{ paddingVertical: 12 }}>
        <Chips items={SORTS} value={sort} onChange={setSort} style={{ paddingHorizontal: 20 }} />
        {sort === "Largest" && !complete && rows.length ? (
          <Txt s={12.5} c={c.mu} style={{ marginTop: 10, paddingHorizontal: 20 }}>{`Largest of the ${fmt(rows.length)} trades loaded so far`}</Txt>
        ) : null}
      </View>
      <FlatList
        data={sorted}
        keyExtractor={(row) => row.id}
        refreshing={refreshing}
        onRefresh={onRefresh}
        contentContainerStyle={{ paddingBottom: 24 }}
        ListFooterComponent={footer ?? undefined}
        renderItem={({ item: t }) => (
          <Pressable accessibilityRole="button" onPress={() => openMarket(t.marketId)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 13, paddingHorizontal: 20, backgroundColor: pressed ? c.sf : "transparent" })}>
            <Avatar name={t.user} size={38} s={14} bg={t.mine ? c.pr : c.sf2} color={t.mine ? "#fff" : c.tx2} />
            <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
              <Txt s={14.5} w={600} numberOfLines={1}>{t.market}</Txt>
              <Txt s={13} c={c.mu} numberOfLines={1}>
                {t.user} <Txt s={13} w={500} c={t.buy ? c.yes : c.no}>{t.buy ? "bought" : "sold"}</Txt> {fmt(t.shares)} {t.outcome}
              </Txt>
            </View>
            <View style={{ alignItems: "flex-end", gap: 3 }}>
              <Txt s={14.5} w={600} style={{ fontVariant: ["tabular-nums"] }}>{t.totalText}</Txt>
              <Txt s={12} c={c.mu}>{when(t.at)}</Txt>
            </View>
          </Pressable>
        )}
      />
    </View>
  );
}
