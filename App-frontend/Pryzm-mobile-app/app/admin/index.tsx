import { router } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";
import { ApiFailure, Card, EmptyState, Icon, IconName, LoadingState, PageScreen, Txt } from "../../src/components/ui";
import { apiErrorMessage } from "../../src/services/api/client";
import { formatApiDate, formatPzc } from "../../src/services/api/mobileData";
import { adminService } from "../../src/services/api/adminService";
import { marketService } from "../../src/services/api/marketService";
import { useStore } from "../../src/store/AppStore";
import type { ApiPage, FundRequestResponse, MarketResponse, UserResponse } from "../../src/types/api";

type AdminDestination = "/admin/users" | "/admin/fund-requests" | "/admin/markets" | "/admin/markets/create";

function StatCard({ label, value }: { label: string; value: number | null }) {
  const { c } = useStore();
  return (
    <Card style={{ flex: 1, minWidth: 145, padding: 16 }}>
      <Txt s={12.5} c={c.mu}>{label}</Txt>
      <Txt s={27} w={650} mono style={{ marginTop: 4 }}>{value ?? "—"}</Txt>
    </Card>
  );
}

function NavigationCard({ icon, title, message, href }: { icon: IconName; title: string; message: string; href: AdminDestination }) {
  const { c } = useStore();
  return (
    <Card onPress={() => router.push(href)} style={{ padding: 16, flexDirection: "row", alignItems: "center", gap: 13 }}>
      <View style={{ width: 38, height: 38, borderRadius: 11, backgroundColor: c.prs, alignItems: "center", justifyContent: "center" }}>
        <Icon name={icon} size={20} color={c.prt} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Txt s={15} w={620}>{title}</Txt>
        <Txt s={12.5} c={c.mu} style={{ marginTop: 2 }}>{message}</Txt>
      </View>
      <Icon name="chevron-forward" size={18} color={c.mu} />
    </Card>
  );
}

export default function AdminOverview() {
  const { c, signOut } = useStore();
  const [signingOut, setSigningOut] = useState(false);
  const [usersPage, setUsersPage] = useState<ApiPage<UserResponse> | null>(null);
  const [requestsPage, setRequestsPage] = useState<ApiPage<FundRequestResponse> | null>(null);
  const [marketsPage, setMarketsPage] = useState<ApiPage<MarketResponse> | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (refresh = false) => {
    if (refresh) setRefreshing(true);
    else setLoading(true);
    setError(null);

    try {
      const [users, requests, markets] = await Promise.all([
        adminService.users({ page: 0, size: 5 }),
        adminService.fundRequests({ status: "PENDING", page: 0, size: 5 }),
        marketService.list({ status: "ACTIVE", page: 0, size: 5 }),
      ]);
      setUsersPage(users);
      setRequestsPage(requests);
      setMarketsPage(markets);
    } catch (reason) {
      setError(apiErrorMessage(reason));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const timeout = setTimeout(() => { void load(); }, 0);
    return () => clearTimeout(timeout);
  }, [load]);

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await signOut();
    } catch {
      // Local session cleanup runs in the store even if the server is unreachable.
    } finally {
      router.replace("/");
    }
  };

  return (
    <PageScreen
      title="Admin overview"
      right={(
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Sign out"
          disabled={signingOut}
          onPress={() => { void handleSignOut(); }}
          hitSlop={8}
          style={{ width: 40, height: 40, alignItems: "center", justifyContent: "center", opacity: signingOut ? 0.5 : 1 }}
        >
          <Icon name="log-out-outline" size={20} color={c.no} />
        </Pressable>
      )}
    >
      <ScrollView
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { void load(true); }} tintColor={c.pr} />}
        contentContainerStyle={{ padding: 16, paddingBottom: 32, gap: 16 }}
      >
        <View>
          <Txt s={26} w={650} ls={-0.04}>Administrator console</Txt>
          <Txt s={13.5} c={c.mu} style={{ marginTop: 4 }}>Manage production users, funding, and market lifecycle.</Txt>
        </View>

        {error ? <ApiFailure message={error} retry={() => { void load(); }} /> : null}
        {loading && !usersPage && !requestsPage && !marketsPage ? <LoadingState label="Loading administrator overview…" /> : null}

        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
          <StatCard label="User accounts" value={usersPage?.totalElements ?? null} />
          <StatCard label="Pending requests" value={requestsPage?.totalElements ?? null} />
          <StatCard label="Active markets" value={marketsPage?.totalElements ?? null} />
        </View>

        <View style={{ gap: 10 }}>
          <NavigationCard icon="people-outline" title="Users" message="Create accounts, deposit funds, or deactivate access." href="/admin/users" />
          <NavigationCard icon="cash-outline" title="Fund requests" message="Review pending and processed funding requests." href="/admin/fund-requests" />
          <NavigationCard icon="analytics-outline" title="Markets" message="Filter and manage existing prediction markets." href="/admin/markets" />
          <NavigationCard icon="add-circle-outline" title="Create market" message="Configure a new market and its outcomes." href="/admin/markets/create" />
        </View>

        <Card style={{ overflow: "hidden" }}>
          <View style={{ padding: 14, borderBottomWidth: 1, borderBottomColor: c.bd }}>
            <Txt s={16} w={620}>Pending fund requests</Txt>
          </View>
          {requestsPage && requestsPage.items.length === 0 ? <EmptyState title="No pending requests" message="There are no requests awaiting an administrator decision." /> : null}
          {requestsPage?.items.map((request) => (
            <View key={request.id} style={{ flexDirection: "row", gap: 12, padding: 14, borderBottomWidth: 1, borderBottomColor: c.bd }}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Txt s={14} w={600} numberOfLines={1}>{request.username || `User ${request.userId}`}</Txt>
                <Txt s={12} c={c.mu} numberOfLines={1}>{request.reason} · {formatApiDate(request.createdAt)}</Txt>
              </View>
              <Txt s={13.5} w={600} mono>{formatPzc(request.amountCents)} PZC</Txt>
            </View>
          ))}
        </Card>

        <Card style={{ overflow: "hidden" }}>
          <View style={{ padding: 14, borderBottomWidth: 1, borderBottomColor: c.bd }}>
            <Txt s={16} w={620}>Active markets</Txt>
          </View>
          {marketsPage && marketsPage.items.length === 0 ? <EmptyState title="No active markets" message="No markets are currently open for trading." /> : null}
          {marketsPage?.items.map((market) => (
            <Card key={market.id} onPress={() => router.push({ pathname: "/admin/markets/[id]", params: { id: market.id } })} style={{ borderWidth: 0, borderRadius: 0, padding: 14, borderBottomWidth: 1, borderBottomColor: c.bd, shadowOpacity: 0 }}>
              <View style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Txt s={14} w={600} numberOfLines={2}>{market.title}</Txt>
                  <Txt s={12} c={c.mu} style={{ marginTop: 3 }}>Closes {formatApiDate(market.endDate)}</Txt>
                </View>
                <Icon name="chevron-forward" size={17} color={c.mu} />
              </View>
            </Card>
          ))}
        </Card>
      </ScrollView>
    </PageScreen>
  );
}
