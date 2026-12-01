import { useMemo, useState } from "react";
import { FlatList, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ApiFailure, Avatar, Button, Chips, DataUnavailable, EmptyState, LoadingState, PulseDot, Txt } from "../../src/components/ui";
import { ago, cpt, fmt, Trade } from "../../src/data/pryzm";
import { openMarket } from "../../src/lib/market";
import { formatApiDate, formatPzc } from "../../src/services/api/mobileData";
import { useStore } from "../../src/store/AppStore";

const FILTERS = ["All", "Buys", "Sells", "Whales"] as const;
const isWhale = (t: Trade) => t.qty * t.price >= 10000;

export default function Activity() {
  const { c, feed, marketById, realDataUnavailable, fixtureDataEnabled } = useStore();
  const insets = useSafeAreaInsets();
  const [f, setF] = useState<(typeof FILTERS)[number]>("All");

  if (!fixtureDataEnabled) return <ProductionActivity />;

  const rows = feed.filter((t) => f === "All" || (f === "Buys" && t.side === "BUY") || (f === "Sells" && t.side === "SELL") || (f === "Whales" && isWhale(t)));
  const volToday = cpt(feed.reduce((a, t) => a + t.qty * t.price, 0) * 40);

  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top }}>
      <View style={{ paddingTop: 4, paddingHorizontal: 16 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <Txt s={28} w={650} ls={-0.04}>Activity</Txt>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, backgroundColor: c.yess }}>
            <PulseDot color={c.yes} />
            <Txt s={11.5} w={650} c={c.yes}>LIVE</Txt>
          </View>
        </View>
        <Txt s={14} c={c.mu} style={{ marginTop: 2 }}>
          Every trade across Pryzm, as it happens · <Txt s={14} mono c={c.tx2}>{volToday}</Txt> PZC today
        </Txt>
      </View>
      <View style={{ paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: c.bd }}>
        <Chips items={FILTERS} value={f} onChange={setF} h={32} s={13} />
      </View>
      <FlatList
        data={rows}
        keyExtractor={(t) => t.id}
        ListEmptyComponent={realDataUnavailable ? <DataUnavailable title="Real activity data is not configured" /> : <Txt s={14} c={c.mu} center style={{ paddingVertical: 40, paddingHorizontal: 20 }}>No trades match this filter yet.</Txt>}
        renderItem={({ item: t }) => {
          const m = marketById(t.mid);
          if (!m) return null;
          const buy = t.side === "BUY", me = t.user.indexOf("(you)") > 0;
          return (
            <Pressable onPress={() => openMarket(t.mid)} style={{ flexDirection: "row", gap: 12, paddingVertical: 12, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: c.bd }}>
              <Avatar name={t.user} size={34} s={13} bg={me ? c.pr : c.sf2} color={me ? "#fff" : c.tx2} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Txt s={14} lh={1.4}>
                  <Txt s={14} w={600}>{t.user}</Txt>{" "}
                  <Txt s={14} w={550} c={buy ? c.yes : c.no}>{buy ? "bought" : "sold"}</Txt>{" "}
                  <Txt s={14} mono>{fmt(t.qty)}</Txt> {m.o[t.oi][0]} at <Txt s={14} mono>{t.price}</Txt>
                </Txt>
                <Txt s={12.5} c={c.mu} numberOfLines={1} style={{ marginTop: 2 }}>{m.title}</Txt>
              </View>
              <View style={{ alignItems: "flex-end" }}>
                <Txt s={13} w={600} mono>{fmt(t.qty * t.price)}</Txt>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 4, marginTop: 2 }}>
                  {isWhale(t) && (
                    <View style={{ paddingHorizontal: 5, borderRadius: 4, backgroundColor: c.ams }}>
                      <Txt s={10} w={650} c={c.amt}>WHALE</Txt>
                    </View>
                  )}
                  <Txt s={11.5} c={c.mu}>{ago(t.at)}</Txt>
                </View>
              </View>
            </Pressable>
          );
        }}
      />
    </View>
  );
}

const API_FILTERS = ["All", "Buys", "Sells"] as const;

function ProductionActivity() {
  const { c, apiMarkets, tradesByMarket, tradePages, loadMarketTrades } = useStore();
  const insets = useSafeAreaInsets();
  const [filter, setFilter] = useState<(typeof API_FILTERS)[number]>("All");
  const [marketId, setMarketId] = useState("");

  const activityMarkets = apiMarkets.filter((market) => market.status === "ACTIVE" || market.status === "CLOSED");
  const selectedMarket = activityMarkets.find((market) => market.id === marketId) ?? activityMarkets[0];
  const selectedMarketId = selectedMarket?.id ?? "";
  const marketLabel = (market: (typeof activityMarkets)[number]) => `${market.title} · ${market.status === "ACTIVE" ? "Active" : "Closed"}`;
  const selectedMarketLabel = selectedMarket ? marketLabel(selectedMarket) : "";
  const marketLabels = activityMarkets.map(marketLabel);

  const trades = useMemo(() => {
    const unique = new Map<number, (typeof tradesByMarket)[string][number]>();
    (selectedMarketId ? tradesByMarket[selectedMarketId] ?? [] : []).forEach((trade) => unique.set(trade.id, trade));
    return [...unique.values()]
      .filter((trade) => filter === "All" || (filter === "Buys" && trade.side === "BUY") || (filter === "Sells" && trade.side === "SELL"))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [filter, selectedMarketId, tradesByMarket]);
  const selectedPage = selectedMarketId ? tradePages[selectedMarketId] : undefined;

  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top }}>
      <View style={{ paddingTop: 4, paddingHorizontal: 16, gap: 5 }}>
        <Txt s={28} w={650} ls={-0.04}>Activity</Txt>
        <Txt s={14} c={c.mu}>Recent trades for the selected active or closed market.</Txt>
      </View>
      <View style={{ paddingVertical: 12, gap: 10, borderBottomWidth: 1, borderBottomColor: c.bd }}>
        <Chips items={API_FILTERS} value={filter} onChange={setFilter} h={32} s={13} />
        {activityMarkets.length ? (
          <Chips
            items={marketLabels}
            value={selectedMarketLabel}
            onChange={(label) => {
              const selected = activityMarkets.find((market) => marketLabel(market) === label);
              if (!selected) return;
              setMarketId(selected.id);
              void loadMarketTrades(selected.id, 0);
            }}
            h={30}
            s={11.5}
          />
        ) : null}
      </View>
      <FlatList
        data={trades}
        keyExtractor={(trade) => String(trade.id)}
        contentContainerStyle={{ paddingBottom: 24 }}
        ListHeaderComponent={
          <View style={{ paddingHorizontal: 16, paddingTop: 12, gap: 10 }}>
            {!activityMarkets.length ? <EmptyState title="No activity markets loaded" message="Open an active or closed market to make its trade history available here. Resolved and upcoming markets are excluded." /> : null}
            {selectedMarketId && !tradesByMarket[selectedMarketId] && selectedPage?.state !== "loading" ? <Button label="Load selected market history" onPress={() => { void loadMarketTrades(selectedMarketId, 0); }} bg={c.sf} color={c.tx} border={c.bd2} /> : null}
            {selectedPage?.state === "loading" && !trades.length ? <LoadingState label="Loading trade history…" /> : null}
            {selectedPage?.state === "error" ? <ApiFailure message={selectedPage.error ?? "Unable to load trade history."} retry={() => { void loadMarketTrades(selectedMarketId, selectedPage.page); }} /> : null}
          </View>
        }
        ListEmptyComponent={activityMarkets.length && selectedPage?.state !== "loading" ? <EmptyState title="No trades for this market" message="Select another active or closed market, or load this market's history." /> : undefined}
        ListFooterComponent={selectedPage?.hasNext ? <View style={{ padding: 16 }}><Button label="Load more for selected market" onPress={() => { void loadMarketTrades(selectedMarketId, selectedPage.page + 1); }} bg={c.sf} color={c.tx} border={c.bd2} /></View> : undefined}
        renderItem={({ item: trade }) => (
          <Pressable onPress={() => openMarket(trade.marketId)} style={{ flexDirection: "row", gap: 12, paddingVertical: 12, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: c.bd }}>
            <Avatar name={trade.user} size={34} s={13} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Txt s={14} lh={1.4}><Txt s={14} w={600}>{trade.user}</Txt> <Txt s={14} w={550} c={trade.side === "BUY" ? c.yes : c.no}>{trade.side === "BUY" ? "bought" : "sold"}</Txt> <Txt s={14} mono>{trade.quantity}</Txt> {trade.outcomeName}</Txt>
              <Txt s={12.5} c={c.mu} numberOfLines={1}>{trade.marketTitle}</Txt>
              <Txt s={11.5} c={c.mu}>{formatApiDate(trade.createdAt)}</Txt>
            </View>
            <View style={{ alignItems: "flex-end", gap: 2 }}>
              <Txt s={13} mono>{formatPzc(trade.totalAmount)} PZC</Txt>
              <Txt s={11.5} c={c.mu}>{formatPzc(trade.pricePerShare)} each</Txt>
            </View>
          </Pressable>
        )}
      />
    </View>
  );
}
