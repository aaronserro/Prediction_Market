import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { ALL_MARKETS, ExploreMarkets, FeaturedMarket } from "../../src/components/ExploreMarkets";
import { ApiFailure, Button, EmptyState, LoadingState, Txt } from "../../src/components/ui";
import { cpt, DAY, hash, isBin, Market, series, TODAY } from "../../src/data/pryzm";
import { cardData } from "../../src/lib/market";
import { closeDate } from "../../src/lib/odds";
import { useOddsHistory } from "../../src/lib/useOddsHistory";
import { categoryLabel } from "../../src/services/api/mobileData";
import { MarketQueryKey, useStore } from "../../src/store/AppStore";
import type { MarketCategory, MarketResponse } from "../../src/types/api";

const SUGGESTIONS: [string, string][] = [["US Midterms", "House"], ["Interest Rates", "rate"], ["NHL", "Stanley"], ["Crypto", "Bitcoin"], ["AI", "GPT"]];

export default function Explore() {
  const { fixtureDataEnabled } = useStore();
  return fixtureDataEnabled ? <FixtureExplore /> : <ProductionExplore />;
}

const next = <T,>(items: readonly T[], item: T) => items[(items.indexOf(item) + 1) % items.length];

/** Feature the open two-way market closing soonest, or any open market if there is none. */
function pickFeatured<T>(open: T[], twoWay: (market: T) => boolean, end: (market: T) => number): T | undefined {
  const sorted = [...open].sort((a, b) => end(a) - end(b));
  return sorted.find(twoWay) ?? sorted[0];
}

const API_CATEGORIES: { label: string; value: MarketCategory | null }[] = [
  { label: ALL_MARKETS, value: null },
  { label: "Finance", value: "FINANCE" },
  { label: "Technology", value: "TECHNOLOGY" },
  { label: "Politics", value: "POLITICS" },
  { label: "Sports", value: "SPORTS" },
  { label: "Entertainment", value: "ENTERTAINMENT" },
  { label: "Other", value: "OTHER" },
];
const API_SORTS = ["Closing soon", "Title", "Status"] as const;
const endTime = (market: MarketResponse) => new Date(market.endDate).getTime();

function ProductionExplore() {
  const { c, apiPrices, marketQueries, watch, loadAllMarkets, loadMarketsByCategory, loadNextMarketQuery, loadMarketPrices } = useStore();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState(ALL_MARKETS);
  const [sort, setSort] = useState<(typeof API_SORTS)[number]>("Closing soon");
  const category = API_CATEGORIES.find((item) => item.label === cat)?.value ?? null;
  const queryKey: MarketQueryKey = category ? `category:${category}` : "all";
  const queryState = marketQueries[queryKey];

  useEffect(() => {
    const request = category ? loadMarketsByCategory(category) : loadAllMarkets();
    void request.catch(() => {});
  }, [category, loadAllMarkets, loadMarketsByCategory]);

  useEffect(() => {
    void Promise.allSettled((queryState?.items ?? []).map((market) => loadMarketPrices(market)));
  }, [loadMarketPrices, queryState?.items]);

  const search = q.trim().toLowerCase();
  const list = (queryState?.items ?? [])
    .filter((market) => market.status === "ACTIVE" || market.status === "UPCOMING")
    .filter((market) => !search || market.title.toLowerCase().includes(search) || market.outcomes.some((outcome) => outcome.label.toLowerCase().includes(search)))
    .sort((a, b) => {
      if (sort === "Closing soon") return endTime(a) - endTime(b);
      if (sort === "Status") return a.status.localeCompare(b.status) || a.title.localeCompare(b.title);
      return a.title.localeCompare(b.title);
    });
  const featured = search ? undefined : pickFeatured(
    list.filter((market) => market.status === "ACTIVE" && market.outcomes.length > 0),
    (market) => market.outcomes.length === 2,
    endTime,
  );

  return (
    <ExploreMarkets
      categories={API_CATEGORIES.map((item) => item.label)}
      category={cat}
      onCategory={setCat}
      query={q}
      onQuery={setQ}
      sort={sort}
      onSort={() => setSort(next(API_SORTS, sort))}
      featured={featured ? <ProductionFeatured key={featured.id} market={featured} /> : null}
      rows={list.filter((market) => market.id !== featured?.id).map((market) => {
        const d = cardData(market, apiPrices, watch, c);
        return {
          id: market.id, category: d.cat, title: market.title,
          detail: `${d.upcoming ? "Upcoming · " : ""}Closes ${closeDate(market.endDate)}`,
          price: d.bin ? d.yes : d.top.pct,
          outcome: d.bin ? market.outcomes[0].label : d.top.label,
        };
      })}
      footer={
        <>
          {(!queryState || queryState.state === "loading") && !queryState?.items.length ? <LoadingState label="Loading markets…" /> : null}
          {queryState?.state === "error" ? (
            <ApiFailure message={queryState.error ?? "Unable to load markets."} retry={() => { void (category ? loadMarketsByCategory(category) : loadAllMarkets()).catch(() => {}); }} />
          ) : null}
          {queryState?.state === "ready" && !list.length ? <EmptyState title="No markets match" message="Try another category or search term." /> : null}
          {queryState?.hasNext ? (
            <Button label={queryState.state === "loading" ? "Loading…" : "Load more"} disabled={queryState.state === "loading"} onPress={() => { void loadNextMarketQuery(queryKey).catch(() => {}); }} bg={c.sf} color={c.tx} border={c.bd2} h={46} s={14} />
          ) : null}
        </>
      }
    />
  );
}

function ProductionFeatured({ market }: { market: MarketResponse }) {
  const { apiPrices } = useStore();
  const outcome = market.outcomes[0];
  const { history } = useOddsHistory(market, outcome.id, "1W");
  return <FeaturedMarket id={market.id} category={categoryLabel(market.category)} title={market.title} price={apiPrices[market.id]?.[outcome.id] ?? null} outcome={outcome.label} history={history} />;
}

const SORTS = ["Volume", "Trending", "Closing soon"] as const;
const heat = (market: Market) => Math.abs(market.move) * Math.pow(market.vol, 0.3);

function FixtureExplore() {
  const { c, px, watch, markets, categories } = useStore();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState(ALL_MARKETS);
  const [sort, setSort] = useState<(typeof SORTS)[number]>("Volume");

  const search = q.trim().toLowerCase();
  const list = markets
    .filter((m) => (cat === ALL_MARKETS || m.cat === cat) && (!search || m.title.toLowerCase().includes(search) || m.o.some((o) => o[0].toLowerCase().includes(search))))
    .sort((a, b) => (sort === "Volume" ? b.vol - a.vol : sort === "Closing soon" ? a.end - b.end : heat(b) - heat(a)));
  const featured = search ? undefined : pickFeatured(list.filter((m) => !m.up), isBin, (m) => m.end);

  return (
    <ExploreMarkets
      categories={[ALL_MARKETS, ...categories]}
      category={cat}
      onCategory={setCat}
      query={q}
      onQuery={setQ}
      sort={sort}
      onSort={() => setSort(next(SORTS, sort))}
      featured={featured ? (
        <FeaturedMarket
          id={featured.id} category={featured.cat} title={featured.title} price={px[featured.id][0]} outcome={featured.o[0][0]}
          // Same seed as the market page's 1W chart, so both show the same week.
          history={series(hash(featured.id) + 6, px[featured.id][0], 27, px[featured.id][0] > 20 ? 4 : 1.5).map((p, i, all) => ({ t: TODAY - 6 * DAY * (1 - i / (all.length - 1)), p }))}
        />
      ) : null}
      rows={list.filter((m) => m.id !== featured?.id).map((m) => {
        const d = cardData(m, px, watch, c);
        return { id: m.id, category: m.cat, title: m.title, detail: `${m.up ? "Upcoming · " : ""}${cpt(m.vol)} PZC vol`, price: d.bin ? d.yes : d.top.pct, outcome: d.bin ? "Yes" : d.top.label };
      })}
      footer={list.length ? null : (
        <View style={{ alignItems: "center", gap: 12 }}>
          <EmptyState title="No markets match" message="Try another category or one of these searches." />
          <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 6 }}>
            {SUGGESTIONS.map(([label, term]) => (
              <Pressable key={label} onPress={() => { setQ(term); setCat(ALL_MARKETS); }} style={{ height: 30, paddingHorizontal: 11, borderRadius: 8, backgroundColor: c.sf2, justifyContent: "center" }}>
                <Txt s={12} c={c.tx2}>{label}</Txt>
              </Pressable>
            ))}
          </View>
        </View>
      )}
    />
  );
}
