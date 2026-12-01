import { useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { RefreshControl, ScrollView, TextInput, View } from "react-native";
import { Field, inputStyle } from "../../../src/components/forms";
import { ApiFailure, Button, Card, EmptyState, KV, LoadingState, PageScreen, Txt } from "../../../src/components/ui";
import { apiErrorMessage } from "../../../src/services/api/client";
import { createIdempotencyKey } from "../../../src/services/api/idempotency";
import { formatApiDate, formatPzc, mergePage, pzcInputToCents } from "../../../src/services/api/mobileData";
import { adminService } from "../../../src/services/api/adminService";
import { useStore } from "../../../src/store/AppStore";
import type { FundRequestResponse, UserResponse } from "../../../src/types/api";

type DepositIntent = { value: string; key: string };
const EMPTY_PAGE = { page: 0, size: 20, totalElements: 0, hasNext: false };

export default function AdminUserDetail() {
  const { c } = useStore();
  const params = useLocalSearchParams<{ id: string | string[] }>();
  const rawId = Array.isArray(params.id) ? params.id[0] : params.id;
  const userId = rawId && /^\d+$/.test(rawId) ? Number(rawId) : null;

  const [user, setUser] = useState<UserResponse | null>(null);
  const [requests, setRequests] = useState<FundRequestResponse[]>([]);
  const [page, setPage] = useState(EMPTY_PAGE);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [amount, setAmount] = useState("");
  const [refId, setRefId] = useState("");
  const [depositing, setDepositing] = useState(false);
  const [depositMessage, setDepositMessage] = useState<string | null>(null);
  const [confirmDeactivate, setConfirmDeactivate] = useState(false);
  const [deactivating, setDeactivating] = useState(false);
  const intentRef = useRef<DepositIntent | null>(null);

  const load = useCallback(async (refresh = false) => {
    if (userId === null) return;
    if (refresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const [detail, fundRequests] = await Promise.all([
        adminService.user(userId),
        adminService.userFundRequests(userId, 0, 20),
      ]);
      setUser(detail);
      setRequests(fundRequests.items);
      setPage({ page: fundRequests.page, size: fundRequests.size, totalElements: fundRequests.totalElements, hasNext: fundRequests.hasNext });
    } catch (reason) {
      setError(apiErrorMessage(reason));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [userId]);

  useEffect(() => {
    const timeout = setTimeout(() => { void load(); }, 0);
    return () => clearTimeout(timeout);
  }, [load]);

  const loadMore = async () => {
    if (userId === null || !page.hasNext || loading) return;
    setLoading(true);
    setError(null);
    try {
      const result = await adminService.userFundRequests(userId, page.page + 1, page.size);
      setRequests((current) => mergePage(current, result));
      setPage({ page: result.page, size: result.size, totalElements: result.totalElements, hasNext: result.hasNext });
    } catch (reason) {
      setError(apiErrorMessage(reason));
    } finally {
      setLoading(false);
    }
  };

  const changeDepositField = (setter: (value: string) => void) => (value: string) => {
    setter(value);
    intentRef.current = null;
    setDepositMessage(null);
    setError(null);
  };

  const deposit = async () => {
    if (userId === null) return;
    const amountCents = pzcInputToCents(amount);
    if (amountCents === null) {
      setError("Enter a positive PZC amount with no more than two decimal places.");
      return;
    }

    const intentValue = `${amountCents}:${refId.trim()}`;
    if (intentRef.current?.value !== intentValue) {
      intentRef.current = { value: intentValue, key: createIdempotencyKey(`admin-deposit-${userId}`) };
    }

    setDepositing(true);
    setError(null);
    setDepositMessage(null);
    try {
      const transaction = await adminService.deposit(
        userId,
        { amountCents, ...(refId.trim() ? { refId: refId.trim() } : {}) },
        intentRef.current.key,
      );
      intentRef.current = null;
      setAmount("");
      setRefId("");
      setDepositMessage(`Deposit transaction #${transaction.transactionId} completed with status ${transaction.status}.`);
      await load();
    } catch (reason) {
      setError(apiErrorMessage(reason));
    } finally {
      setDepositing(false);
    }
  };

  const deactivate = async () => {
    if (userId === null) return;
    setDeactivating(true);
    setError(null);
    try {
      await adminService.deactivateUser(userId);
      setConfirmDeactivate(false);
      await load();
    } catch (reason) {
      setError(apiErrorMessage(reason));
    } finally {
      setDeactivating(false);
    }
  };

  if (userId === null) {
    return <PageScreen title="User"><ApiFailure message="The user ID in this route is invalid." /></PageScreen>;
  }

  return (
    <PageScreen title={user?.username ?? "User details"}>
      <ScrollView
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { void load(true); }} tintColor={c.pr} />}
        contentContainerStyle={{ padding: 16, paddingBottom: 32, gap: 16 }}
        keyboardShouldPersistTaps="handled"
      >
        {error ? <ApiFailure message={error} retry={() => { void load(); }} /> : null}
        {loading && !user ? <LoadingState label="Loading user…" /> : null}

        {user ? (
          <Card style={{ padding: 16, gap: 10 }}>
            <Txt s={17} w={650}>Account</Txt>
            <KV k="User ID" v={String(user.id)} />
            <KV k="Username" v={user.username} mono={false} />
            <KV k="Email" v={user.email} mono={false} />
            <KV k="Roles" v={user.roles.join(", ")} mono={false} />
            <KV k="Status" v={user.accountEnabled ? "ACTIVE" : "DEACTIVATED"} vColor={user.accountEnabled ? c.yes : c.no} />
            <KV k="Deactivated" v={formatApiDate(user.deactivatedAt)} mono={false} />
          </Card>
        ) : null}

        {user?.accountEnabled ? (
          <Card style={{ padding: 16, gap: 12 }}>
            <View><Txt s={17} w={650}>Direct deposit</Txt><Txt s={12.5} c={c.mu} style={{ marginTop: 3 }}>Credit this user&apos;s wallet in PZC.</Txt></View>
            {depositMessage ? <View style={{ padding: 12, borderRadius: 10, backgroundColor: c.yess }}><Txt s={13.5} w={550} c={c.yes}>{depositMessage}</Txt></View> : null}
            <Field label="Amount (PZC)"><TextInput value={amount} onChangeText={changeDepositField(setAmount)} keyboardType="decimal-pad" placeholder="0.00" placeholderTextColor={c.mu} style={inputStyle(c)} /></Field>
            <Field label="Reference (optional)"><TextInput value={refId} onChangeText={changeDepositField(setRefId)} autoCapitalize="none" placeholder="Internal reference" placeholderTextColor={c.mu} style={inputStyle(c)} /></Field>
            <Button label={depositing ? "Depositing…" : "Deposit funds"} disabled={depositing} onPress={() => { void deposit(); }} bg={c.pr} color="#fff" />
            <Txt s={11.5} c={c.mu} center>Retrying an unchanged failed deposit reuses its idempotency key.</Txt>
          </Card>
        ) : null}

        <Card style={{ overflow: "hidden" }}>
          <View style={{ padding: 14, borderBottomWidth: 1, borderBottomColor: c.bd, flexDirection: "row", justifyContent: "space-between" }}><Txt s={16} w={620}>Fund requests</Txt><Txt s={12.5} mono c={c.mu}>{page.totalElements}</Txt></View>
          {!loading && requests.length === 0 ? <EmptyState title="No fund requests" /> : null}
          {requests.map((request) => (
            <View key={request.id} style={{ padding: 14, borderBottomWidth: 1, borderBottomColor: c.bd, gap: 5 }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 10 }}><Txt s={14} w={600}>{formatPzc(request.amountCents)} PZC</Txt><Txt s={11.5} w={650} c={request.status === "APPROVED" ? c.yes : request.status === "REJECTED" ? c.no : c.amt}>{request.status}</Txt></View>
              <Txt s={12.5} c={c.tx2}>{request.reason}</Txt>
              <Txt s={11.5} c={c.mu}>{formatApiDate(request.createdAt)}{request.processedAt ? ` · Processed ${formatApiDate(request.processedAt)}` : ""}</Txt>
            </View>
          ))}
          {page.hasNext ? <View style={{ padding: 14 }}><Button label={loading ? "Loading…" : "Load more requests"} disabled={loading} onPress={() => { void loadMore(); }} bg={c.sf} color={c.tx} border={c.bd2} /></View> : null}
        </Card>

        {user?.accountEnabled ? (
          <Card style={{ padding: 16, gap: 12 }}>
            <View><Txt s={17} w={650} c={c.no}>Deactivate account</Txt><Txt s={12.5} c={c.mu} style={{ marginTop: 3 }}>Access will be revoked and identity fields anonymized. Financial history remains retained.</Txt></View>
            {confirmDeactivate ? (
              <View style={{ gap: 9 }}>
                <View style={{ padding: 12, borderRadius: 10, backgroundColor: c.nos }}><Txt s={13} w={550} c={c.no}>Confirm deactivation of {user.username}. This cannot be reversed from this screen.</Txt></View>
                <View style={{ flexDirection: "row", gap: 8 }}><Button label="Cancel" disabled={deactivating} onPress={() => setConfirmDeactivate(false)} bg={c.sf} color={c.tx} border={c.bd2} style={{ flex: 1 }} /><Button label={deactivating ? "Deactivating…" : "Confirm"} disabled={deactivating} onPress={() => { void deactivate(); }} bg={c.no} color="#fff" style={{ flex: 1 }} /></View>
              </View>
            ) : <Button label="Deactivate user" onPress={() => setConfirmDeactivate(true)} bg={c.nos} color={c.no} border={c.no} />}
          </Card>
        ) : null}
      </ScrollView>
    </PageScreen>
  );
}
