import { router } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { RefreshControl, ScrollView, TextInput, View } from "react-native";
import { ApiFailure, Button, Card, Chips, EmptyState, LoadingState, PageScreen, Txt } from "../../../src/components/ui";
import { apiErrorMessage } from "../../../src/services/api/client";
import { categoryLabel, formatApiDate, mergePage } from "../../../src/services/api/mobileData";
import { marketService } from "../../../src/services/api/marketService";
import { useStore } from "../../../src/store/AppStore";
import { fontFamily } from "../../../src/theme";
import type { MarketCategory, MarketResponse, MarketStatus } from "../../../src/types/api";

const CATEGORIES = ["ALL", "SPORTS", "POLITICS", "FINANCE", "ENTERTAINMENT", "TECHNOLOGY", "OTHER"] as const;
const STATUSES = ["ALL", "UPCOMING", "ACTIVE", "CLOSED", "RESOLVED"] as const;
type CategoryFilter = (typeof CATEGORIES)[number];
type StatusFilter = (typeof STATUSES)[number];
const EMPTY_PAGE = { page: 0, size: 20, totalElements: 0, hasNext: false };

export default function AdminMarkets() {
  const { c } = useStore();
  const [markets, setMarkets] = useState<MarketResponse[]>([]);
  const [page, setPage] = useState(EMPTY_PAGE);
  const [category, setCategory] = useState<CategoryFilter>("ALL");
  const [status, setStatus] = useState<StatusFilter>("ALL");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (pageNumber = 0, refresh = false) => {
    if (refresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const result = await marketService.list({
        page: pageNumber,
        size: 20,
        ...(category === "ALL" ? {} : { category: category as MarketCategory }),
        ...(status === "ALL" ? {} : { status: status as MarketStatus }),
      });
      setMarkets((current) => mergePage(current, result));
      setPage({ page: result.page, size: result.size, totalElements: result.totalElements, hasNext: result.hasNext });
    } catch (reason) {
      setError(apiErrorMessage(reason));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [category, status]);

  useEffect(() => {
    const timeout = setTimeout(() => { void load(); }, 0);
    return () => clearTimeout(timeout);
  }, [load]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return query ? markets.filter((market) => market.title.toLowerCase().includes(query)) : markets;
  }, [markets, search]);

  return (
    <PageScreen
      title="Markets"
      right={<Button label="Create" onPress={() => router.push("/admin/markets/create")} bg={c.pr} color="#fff" h={34} s={13} radius={9} style={{ paddingHorizontal: 12 }} />}
    >
      <ScrollView
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { void load(0, true); }} tintColor={c.pr} />}
        contentContainerStyle={{ paddingVertical: 16, paddingBottom: 32, gap: 14 }}
        keyboardShouldPersistTaps="handled"
      >
        <View style={{ paddingHorizontal: 16, gap: 12 }}>
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search loaded markets by title"
            placeholderTextColor={c.mu}
            style={{ height: 46, borderWidth: 1, borderColor: c.bd2, borderRadius: 11, backgroundColor: c.sf, color: c.tx, paddingHorizontal: 13, fontFamily: fontFamily(400) }}
          />
          <View style={{ gap: 6 }}><Txt s={12.5} c={c.mu}>Status</Txt><Chips items={STATUSES} value={status} onChange={setStatus} style={{ paddingHorizontal: 0 }} /></View>
          <View style={{ gap: 6 }}><Txt s={12.5} c={c.mu}>Category</Txt><Chips items={CATEGORIES} value={category} onChange={setCategory} style={{ paddingHorizontal: 0 }} /></View>
        </View>

        {error ? <ApiFailure message={error} retry={() => { void load(); }} /> : null}
        {loading && markets.length === 0 ? <LoadingState label="Loading markets…" /> : null}
        {!loading && filtered.length === 0 ? <EmptyState title={search ? "No matching markets" : "No markets found"} message={search ? "Title search applies to the pages currently loaded." : "Try a different category or status filter."} /> : null}

        <View style={{ paddingHorizontal: 16, gap: 10 }}>
          {filtered.map((market) => (
            <Card key={market.id} onPress={() => router.push({ pathname: "/admin/markets/[id]", params: { id: market.id } })} style={{ padding: 15, gap: 7 }}>
              <View style={{ flexDirection: "row", gap: 10, justifyContent: "space-between" }}>
                <Txt s={15} w={620} style={{ flex: 1 }} numberOfLines={2}>{market.title}</Txt>
                <Txt s={11.5} w={650} c={market.status === "ACTIVE" ? c.yes : market.status === "RESOLVED" ? c.prt : c.amt}>{market.status}</Txt>
              </View>
              {market.description ? <Txt s={12.5} c={c.tx2} numberOfLines={2}>{market.description}</Txt> : null}
              <Txt s={11.5} c={c.mu}>{categoryLabel(market.category)} · {market.outcomes.length} outcomes</Txt>
              <Txt s={11.5} c={c.mu}>Closes {formatApiDate(market.endDate)}</Txt>
            </Card>
          ))}
        </View>

        <View style={{ paddingHorizontal: 16, gap: 9 }}>
          {page.hasNext ? <Button label={loading ? "Loading…" : "Load more markets"} disabled={loading} onPress={() => { void load(page.page + 1); }} bg={c.sf} color={c.tx} border={c.bd2} /> : null}
          {!loading ? <Txt s={11.5} c={c.mu} center>Showing {markets.length} of {page.totalElements} markets returned by these filters.</Txt> : null}
        </View>
      </ScrollView>
    </PageScreen>
  );
}
