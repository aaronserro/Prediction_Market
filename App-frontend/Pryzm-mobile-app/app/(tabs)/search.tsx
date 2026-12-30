import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { ALL_MARKETS, ExploreMarkets } from "../../src/components/ExploreMarkets";
import { ApiFailure, EmptyState, LoadingState } from "../../src/components/ui";
import { cpt, Market } from "../../src/data/pryzm";
import { cardData } from "../../src/lib/market";
import { closeDate } from "../../src/lib/odds";
import { useStore } from "../../src/store/AppStore";
import type { MarketCategory, MarketResponse } from "../../src/types/api";

export default function Markets() {
  const { fixtureDataEnabled } = useStore();
  return fixtureDataEnabled ? <FixtureMarkets /> : <ProductionMarkets />;
}

const NO_MATCHES = <EmptyState title="No markets match" message="Try another category or search term." />;

const API_CATEGORIES: { label: string; value: MarketCategory | null }[] = [
  { label: ALL_MARKETS, value: null },
  { label: "Finance", value: "FINANCE" },
  { label: "Technology", value: "TECHNOLOGY" },
  { label: "Politics", value: "POLITICS" },
  { label: "Sports", value: "SPORTS" },
  { label: "Entertainment", value: "ENTERTAINMENT" },
  { label: "Other", value: "OTHER" },
];
const endTime = (market: MarketResponse) => new Date(market.endDate).getTime();

function ProductionMarkets() {
  const { c, apiPrices, marketQueries, tradePages, tradeFeedState, watch, loadTradeFeed, loadMarketPrices } = useStore();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState(ALL_MARKETS);
  const [refreshing, setRefreshing] = useState(false);
  const all = marketQueries.all;
  const markets = all?.items;

  useFocusEffect(useCallback(() => { void loadTradeFeed(); }, [loadTradeFeed]));

  const refresh = () => {
    setRefreshing(true);
    void loadTradeFeed(true).finally(() => setRefreshing(false));
  };

  const showPrice = useCallback((id: string) => {
    const market = markets?.find((item) => item.id === id);
    // A two-way row only shows its first outcome, so the other price can wait.
    if (market) void loadMarketPrices(market, market.outcomes.length === 2 ? market.outcomes.slice(0, 1) : market.outcomes).catch(() => {});
  }, [loadMarketPrices, markets]);

  // Hold the list until trade counts are in, so it does not reorder on screen.
  const [ordered, setOrdered] = useState(false);
  if (!ordered && (tradeFeedState === "ready" || tradeFeedState === "error")) setOrdered(true);

  const search = q.trim().toLowerCase();
  const category = API_CATEGORIES.find((item) => item.label === cat)?.value ?? null;
  const tradeCount = (market: MarketResponse) => tradePages[market.id]?.totalElements ?? 0;
  const list = !ordered ? [] : (markets ?? [])
    .filter((market) => market.status === "ACTIVE" || market.status === "UPCOMING")
    .filter((market) => !category || market.category === category)
    .filter((market) => !search || market.title.toLowerCase().includes(search) || market.outcomes.some((outcome) => outcome.label.toLowerCase().includes(search)))
    // Trending, as on the website: most traded first.
    .sort((a, b) => tradeCount(b) - tradeCount(a) || endTime(a) - endTime(b));

  return (
    <ExploreMarkets
      categories={API_CATEGORIES.map((item) => item.label)}
      category={cat}
      onCategory={setCat}
      query={q}
      onQuery={setQ}
      onRowShown={showPrice}
      refreshing={refreshing}
      onRefresh={refresh}
      rows={list.map((market) => {
        const d = cardData(market, apiPrices, watch, c);
        return {
          id: market.id, title: market.title,
          detail: `${d.upcoming ? "Upcoming · " : ""}Closes ${closeDate(market.endDate)}`,
          price: d.bin ? d.yes : d.top.pct,
          outcome: d.bin ? market.outcomes[0].label : d.top.label,
        };
      })}
      footer={
        !ordered ? <LoadingState label="Loading markets…" />
        : all?.state === "error" ? <ApiFailure message={all.error ?? "Unable to load markets."} retry={refresh} />
        : list.length ? null : NO_MATCHES
      }
    />
  );
}

const heat = (market: Market) => Math.abs(market.move) * Math.pow(market.vol, 0.3);

function FixtureMarkets() {
  const { c, px, watch, markets, categories } = useStore();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState(ALL_MARKETS);

  const search = q.trim().toLowerCase();
  const list = markets
    .filter((m) => (cat === ALL_MARKETS || m.cat === cat) && (!search || m.title.toLowerCase().includes(search) || m.o.some((o) => o[0].toLowerCase().includes(search))))
    .sort((a, b) => heat(b) - heat(a));

  return (
    <ExploreMarkets
      categories={[ALL_MARKETS, ...categories]}
      category={cat}
      onCategory={setCat}
      query={q}
      onQuery={setQ}
      rows={list.map((m) => {
        const d = cardData(m, px, watch, c);
        return { id: m.id, title: m.title, detail: `${m.up ? "Upcoming · " : ""}${cpt(m.vol)} PZC vol`, price: d.bin ? d.yes : d.top.pct, outcome: d.bin ? "Yes" : d.top.label };
      })}
      footer={list.length ? null : NO_MATCHES}
    />
  );
}
