import { useCallback, useEffect, useState } from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import { ApiFailure, Button, Card, Chips, EmptyState, LoadingState, PageScreen, Txt } from "../../src/components/ui";
import { ApiError, apiErrorMessage } from "../../src/services/api/client";
import { formatApiDate, formatPzc, mergePage } from "../../src/services/api/mobileData";
import { adminService } from "../../src/services/api/adminService";
import { useStore } from "../../src/store/AppStore";
import type { FundRequestResponse, FundRequestStatus } from "../../src/types/api";

const STATUSES: FundRequestStatus[] = ["PENDING", "APPROVED", "REJECTED"];
type Action = "approve" | "reject";
type ListState = {
  items: FundRequestResponse[];
  page: number;
  size: number;
  totalElements: number;
  hasNext: boolean;
  loading: boolean;
  ready: boolean;
  error: string | null;
};

const emptyList = (): ListState => ({ items: [], page: 0, size: 20, totalElements: 0, hasNext: false, loading: false, ready: false, error: null });

export default function AdminFundRequests() {
  const { c } = useStore();
  const [status, setStatus] = useState<FundRequestStatus>("PENDING");
  const [lists, setLists] = useState<Record<FundRequestStatus, ListState>>({ PENDING: emptyList(), APPROVED: emptyList(), REJECTED: emptyList() });
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [confirmation, setConfirmation] = useState<{ id: number; action: Action } | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const current = lists[status];

  const load = useCallback(async (targetStatus: FundRequestStatus, pageNumber = 0, refresh = false) => {
    if (refresh) setRefreshing(true);
    setLists((all) => ({ ...all, [targetStatus]: { ...all[targetStatus], loading: true, error: null } }));
    try {
      const result = await adminService.fundRequests({ status: targetStatus, page: pageNumber, size: 20 });
      setLists((all) => ({
        ...all,
        [targetStatus]: {
          items: mergePage(all[targetStatus].items, result),
          page: result.page,
          size: result.size,
          totalElements: result.totalElements,
          hasNext: result.hasNext,
          loading: false,
          ready: true,
          error: null,
        },
      }));
    } catch (reason) {
      setLists((all) => ({ ...all, [targetStatus]: { ...all[targetStatus], loading: false, ready: true, error: apiErrorMessage(reason) } }));
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const timeout = setTimeout(() => { void load(status); }, 0);
    return () => clearTimeout(timeout);
  }, [load, status]);

  const processRequest = async (requestId: number, action: Action) => {
    setBusyId(requestId);
    setActionError(null);
    try {
      await (action === "approve" ? adminService.approveFundRequest(requestId) : adminService.rejectFundRequest(requestId));
      setLists((all) => ({
        ...all,
        PENDING: {
          ...all.PENDING,
          items: all.PENDING.items.filter((request) => request.id !== requestId),
          totalElements: Math.max(0, all.PENDING.totalElements - 1),
        },
      }));
      setConfirmation(null);
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 409) {
        setLists((all) => ({
          ...all,
          PENDING: {
            ...all.PENDING,
            items: all.PENDING.items.filter((request) => request.id !== requestId),
            totalElements: Math.max(0, all.PENDING.totalElements - 1),
          },
        }));
        setActionError(`Request #${requestId} was already processed by another administrator.`);
        setConfirmation(null);
      } else {
        setActionError(apiErrorMessage(reason));
      }
    } finally {
      setBusyId(null);
    }
  };

  return (
    <PageScreen title="Fund requests">
      <ScrollView
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { void load(status, 0, true); }} tintColor={c.pr} />}
        contentContainerStyle={{ padding: 16, paddingBottom: 32, gap: 14 }}
      >
        <Chips items={STATUSES} value={status} onChange={(next) => { setStatus(next); setConfirmation(null); setActionError(null); }} scroll={false} />
        {actionError ? <ApiFailure message={actionError} /> : null}
        {current.error ? <ApiFailure message={current.error} retry={() => { void load(status); }} /> : null}
        {current.loading && !current.ready ? <LoadingState label={`Loading ${status.toLowerCase()} requests…`} /> : null}
        {current.ready && current.items.length === 0 ? <EmptyState title={`No ${status.toLowerCase()} requests`} /> : null}

        <View style={{ gap: 10 }}>
          {current.items.map((request) => {
            const selected = confirmation?.id === request.id;
            return (
              <Card key={request.id} style={{ padding: 15, gap: 8 }}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 12 }}>
                  <View style={{ flex: 1, minWidth: 0 }}><Txt s={14.5} w={620} numberOfLines={1}>{request.username || `User ${request.userId}`}</Txt><Txt s={11.5} c={c.mu}>User ID {request.userId} · Request #{request.id}</Txt></View>
                  <Txt s={14} w={650} mono>{formatPzc(request.amountCents)} PZC</Txt>
                </View>
                <Txt s={13} c={c.tx2}>{request.reason}</Txt>
                <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}><Txt s={11.5} c={c.mu}>{formatApiDate(request.createdAt)}</Txt><Txt s={11.5} w={650} c={request.status === "APPROVED" ? c.yes : request.status === "REJECTED" ? c.no : c.amt}>{request.status}</Txt></View>
                {request.processedAt ? <Txt s={11.5} c={c.mu}>Processed {formatApiDate(request.processedAt)}</Txt> : null}

                {request.status === "PENDING" && !selected ? (
                  <View style={{ flexDirection: "row", gap: 8, marginTop: 4 }}><Button label="Approve" disabled={busyId !== null} onPress={() => setConfirmation({ id: request.id, action: "approve" })} bg={c.yess} color={c.yes} style={{ flex: 1 }} /><Button label="Reject" disabled={busyId !== null} onPress={() => setConfirmation({ id: request.id, action: "reject" })} bg={c.nos} color={c.no} style={{ flex: 1 }} /></View>
                ) : null}
                {request.status === "PENDING" && selected ? (
                  <View style={{ gap: 9, marginTop: 4 }}>
                    <View style={{ padding: 11, borderRadius: 10, backgroundColor: confirmation.action === "approve" ? c.yess : c.nos }}><Txt s={12.5} w={550} c={confirmation.action === "approve" ? c.yes : c.no}>Confirm {confirmation.action} for request #{request.id}.</Txt></View>
                    <View style={{ flexDirection: "row", gap: 8 }}><Button label="Cancel" disabled={busyId === request.id} onPress={() => setConfirmation(null)} bg={c.sf} color={c.tx} border={c.bd2} style={{ flex: 1 }} /><Button label={busyId === request.id ? "Processing…" : "Confirm"} disabled={busyId !== null} onPress={() => { void processRequest(request.id, confirmation.action); }} bg={confirmation.action === "approve" ? c.yes : c.no} color="#fff" style={{ flex: 1 }} /></View>
                  </View>
                ) : null}
              </Card>
            );
          })}
        </View>

        {current.hasNext ? <Button label={current.loading ? "Loading…" : "Load more requests"} disabled={current.loading} onPress={() => { void load(status, current.page + 1); }} bg={c.sf} color={c.tx} border={c.bd2} /> : null}
        {current.ready ? <Txt s={11.5} c={c.mu} center>{current.totalElements} {status.toLowerCase()} request{current.totalElements === 1 ? "" : "s"}</Txt> : null}
      </ScrollView>
    </PageScreen>
  );
}
