import { useEffect, useState } from "react";
import { Pressable, ScrollView, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MarketRow } from "../../src/components/MarketCards";
import { ApiFailure, Button, Chips, DataUnavailable, EmptyState, Icon, LoadingState, Segmented, Txt } from "../../src/components/ui";
import { cardData } from "../../src/lib/market";
import { MarketQueryKey, useStore } from "../../src/store/AppStore";
import { fontFamily } from "../../src/theme";
import type { MarketCategory } from "../../src/types/api";

const SORTS = ["Trending", "Volume", "Closing soon"] as const;
const TRENDING: [string, string][] = [["US Midterms", "House"], ["Interest Rates", "rate"], ["NHL", "Stanley"], ["Crypto", "Bitcoin"], ["AI", "GPT"]];

export default function Search() {
  const { c, px, watch, markets, categories, realDataUnavailable, fixtureDataEnabled } = useStore();
  const insets = useSafeAreaInsets();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("All");
  const [sort, setSort] = useState<(typeof SORTS)[number]>("Trending");

  if (!fixtureDataEnabled) return <ProductionSearch />;

  const cats = ["All", ...categories];
  const query = q.trim().toLowerCase();
  const list = markets.filter((m) => (cat === "All" || m.cat === cat) && (!query || m.title.toLowerCase().includes(query) || m.o.some((o) => o[0].toLowerCase().includes(query))));
  if (sort === "Volume") list.sort((a, b) => b.vol - a.vol);
  else if (sort === "Closing soon") list.sort((a, b) => a.end - b.end);
  else list.sort((a, b) => Math.abs(b.move) * Math.pow(b.vol, 0.3) - Math.abs(a.move) * Math.pow(a.vol, 0.3));

  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top }}>
      <View style={{ paddingTop: 4, paddingHorizontal: 16 }}>
        <Txt s={28} w={650} ls={-0.04} style={{ marginBottom: 12 }}>Search</Txt>
        <View style={{ height: 44, borderRadius: 12, backgroundColor: c.sf2, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12 }}>
          <Icon name="search-outline" size={18} color={c.mu} />
          <TextInput value={q} onChangeText={setQ} placeholder="Search markets or outcomes" placeholderTextColor={c.mu} autoCorrect={false} style={{ flex: 1, minWidth: 0, color: c.tx, fontSize: 15.5, fontFamily: fontFamily(400), height: 44 }} />
          {!!q && (
            <Pressable onPress={() => setQ("")} hitSlop={8}>
              <Icon name="close-circle" size={18} color={c.mu} />
            </Pressable>
          )}
        </View>
      </View>
      <View style={{ paddingTop: 12 }}>
        <Chips items={cats} value={cat} onChange={setCat} />
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, paddingVertical: 12, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: c.bd }}>
        <Txt s={12.5} c={c.mu} style={{ flexShrink: 1 }}>
          {list.length} markets{list.length !== markets.length ? " (filtered from " + markets.length + " total)" : ""}
        </Txt>
        <Segmented items={SORTS} value={sort} onChange={setSort} h={26} s={12} stretch={false} />
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 20 }} keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled">
        {realDataUnavailable ? (
          <DataUnavailable title="Real markets are not configured" />
        ) : list.length > 0 ? (
          list.map((m) => <MarketRow key={m.id} d={cardData(m, px, watch, c)} />)
        ) : (
          <View style={{ marginTop: 20, paddingVertical: 36, paddingHorizontal: 20, borderWidth: 1.5, borderStyle: "dashed", borderColor: c.bd2, borderRadius: 16, alignItems: "center", gap: 12 }}>
            <Txt s={15} w={600}>No markets match your filters.</Txt>
            <Button label="Clear filters" onPress={() => { setQ(""); setCat("All"); }} bg={c.sf} color={c.tx} border={c.bd2} h={38} s={14} radius={10} style={{ paddingHorizontal: 16 }} />
            <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 6, marginTop: 6 }}>
              {TRENDING.map(([label, term]) => (
                <Pressable key={label} onPress={() => { setQ(term); setCat("All"); }} style={{ height: 30, paddingHorizontal: 11, borderRadius: 999, backgroundColor: c.sf2, justifyContent: "center" }}>
                  <Txt s={12.5} c={c.tx2}>{label}</Txt>
                </Pressable>
              ))}
            </View>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const API_CATEGORIES: { label: string; value: MarketCategory | null }[] = [
  { label: "All", value: null },
  { label: "Sports", value: "SPORTS" },
  { label: "Politics", value: "POLITICS" },
  { label: "Finance", value: "FINANCE" },
  { label: "Entertainment", value: "ENTERTAINMENT" },
  { label: "Technology", value: "TECHNOLOGY" },
];
const API_SORTS = ["Title", "Closing soon", "Status"] as const;

function ProductionSearch() {
  const {
    c, apiPrices, marketQueries, watch, loadAllMarkets, loadMarketsByCategory,
    loadNextMarketQuery, loadMarketPrices,
  } = useStore();
  const insets = useSafeAreaInsets();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("All");
  const [sort, setSort] = useState<(typeof API_SORTS)[number]>("Title");
  const category = API_CATEGORIES.find((item) => item.label === cat)?.value ?? null;
  const queryKey: MarketQueryKey = category ? `category:${category}` : "all";
  const queryState = marketQueries[queryKey];

  useEffect(() => {
    const request = category ? loadMarketsByCategory(category) : loadAllMarkets();
    void request.catch(() => {});
  }, [category, loadAllMarkets, loadMarketsByCategory]);

  useEffect(() => {
    void Promise.allSettled((queryState?.items ?? []).map(loadMarketPrices));
  }, [loadMarketPrices, queryState?.items]);

  const search = q.trim().toLowerCase();
  const list = [...(queryState?.items ?? [])]
    .filter((market) => market.status === "ACTIVE" || market.status === "UPCOMING")
    .filter((market) => !search || market.title.toLowerCase().includes(search) || market.outcomes.some((outcome) => outcome.label.toLowerCase().includes(search)))
    .sort((a, b) => {
      if (sort === "Closing soon") return new Date(a.endDate).getTime() - new Date(b.endDate).getTime();
      if (sort === "Status") return a.status.localeCompare(b.status) || a.title.localeCompare(b.title);
      return a.title.localeCompare(b.title);
    });

  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top }}>
      <View style={{ paddingTop: 4, paddingHorizontal: 16 }}>
        <Txt s={28} w={650} ls={-0.04}>Markets</Txt>
        <Txt s={14} c={c.mu} style={{ marginTop: 2, marginBottom: 12 }}>Trade on the outcome of real-world events.</Txt>
        <View style={{ height: 44, borderRadius: 12, backgroundColor: c.sf2, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12 }}>
          <Icon name="search-outline" size={18} color={c.mu} />
          <TextInput value={q} onChangeText={setQ} placeholder="Search markets or outcomes" placeholderTextColor={c.mu} autoCorrect={false} style={{ flex: 1, color: c.tx, fontSize: 15.5, fontFamily: fontFamily(400), height: 44 }} />
          {!!q && <Pressable onPress={() => setQ("")} hitSlop={8}><Icon name="close-circle" size={18} color={c.mu} /></Pressable>}
        </View>
      </View>
      <View style={{ paddingTop: 12 }}><Chips items={API_CATEGORIES.map((item) => item.label)} value={cat} onChange={setCat} /></View>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, paddingVertical: 12, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: c.bd }}>
        <Txt s={12.5} c={c.mu}>{list.length} open market{list.length === 1 ? "" : "s"} loaded</Txt>
        <Segmented items={API_SORTS} value={sort} onChange={setSort} h={26} s={12} stretch={false} />
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24 }} keyboardDismissMode="on-drag">
        {queryState?.state === "loading" && !queryState.items.length ? <LoadingState label="Loading markets…" /> : null}
        {queryState?.state === "error" ? (
          <ApiFailure message={queryState.error ?? "Unable to load markets."} retry={() => { void (category ? loadMarketsByCategory(category) : loadAllMarkets()); }} />
        ) : null}
        {list.map((market) => <MarketRow key={market.id} d={cardData(market, apiPrices, watch, c)} />)}
        {queryState?.state === "ready" && !list.length ? <EmptyState title="No markets match" message="Try another category or search term." /> : null}
        {queryState?.hasNext ? (
          <Button label={queryState.state === "loading" ? "Loading…" : "Load more"} disabled={queryState.state === "loading"} onPress={() => { void loadNextMarketQuery(queryKey); }} bg={c.sf} color={c.tx} border={c.bd2} style={{ marginTop: 16 }} />
        ) : null}
      </ScrollView>
    </View>
  );
}
