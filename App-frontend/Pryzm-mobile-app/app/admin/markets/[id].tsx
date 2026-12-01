import { useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { RefreshControl, ScrollView, TextInput, View } from "react-native";
import { Field, inputStyle } from "../../../src/components/forms";
import { ApiFailure, Button, Card, Chips, KV, LoadingState, PageScreen, Txt } from "../../../src/components/ui";
import { adminDateInput, adminDateToApi } from "../../../src/lib/admin";
import { ApiError, apiErrorMessage } from "../../../src/services/api/client";
import { categoryLabel, formatApiDate } from "../../../src/services/api/mobileData";
import { adminService } from "../../../src/services/api/adminService";
import { marketService } from "../../../src/services/api/marketService";
import { useStore } from "../../../src/store/AppStore";
import type { MarketCategory, MarketResponse, MarketStatus, UpdateMarketRequest } from "../../../src/types/api";

const CATEGORIES: MarketCategory[] = ["SPORTS", "POLITICS", "FINANCE", "ENTERTAINMENT", "TECHNOLOGY", "OTHER"];
const EDITABLE_STATUSES: Exclude<MarketStatus, "RESOLVED">[] = ["UPCOMING", "ACTIVE", "CLOSED"];

export default function AdminMarketDetail() {
  const { c } = useStore();
  const params = useLocalSearchParams<{ id: string | string[] }>();
  const marketId = Array.isArray(params.id) ? params.id[0] : params.id;
  const [market, setMarket] = useState<MarketResponse | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<MarketCategory>("SPORTS");
  const [status, setStatus] = useState<Exclude<MarketStatus, "RESOLVED">>("UPCOMING");
  const [endDate, setEndDate] = useState("");
  const [resolutionSource, setResolutionSource] = useState("");
  const [winnerId, setWinnerId] = useState("");
  const [dirty, setDirty] = useState(false);
  const dirtyRef = useRef(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [resolving, setResolving] = useState(false);
  const [confirmResolve, setConfirmResolve] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const initializeForm = useCallback((value: MarketResponse) => {
    setTitle(value.title);
    setDescription(value.description ?? "");
    setCategory(value.category);
    if (value.status !== "RESOLVED") setStatus(value.status);
    setEndDate(adminDateInput(value.endDate));
    setResolutionSource(value.resolutionSource);
    setWinnerId(value.winningOutcomeId ?? "");
    dirtyRef.current = false;
    setDirty(false);
  }, []);

  const load = useCallback(async (refresh = false, resetForm = false) => {
    if (!marketId) return;
    if (refresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const result = await marketService.get(marketId);
      setMarket(result);
      if (!dirtyRef.current || resetForm) initializeForm(result);
    } catch (reason) {
      setError(apiErrorMessage(reason));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [initializeForm, marketId]);

  useEffect(() => {
    const timeout = setTimeout(() => { void load(); }, 0);
    return () => clearTimeout(timeout);
  }, [load]);

  const change = <T,>(setter: (value: T) => void) => (value: T) => {
    setter(value);
    dirtyRef.current = true;
    setDirty(true);
    setError(null);
    setMessage(null);
  };

  const save = async () => {
    if (!market || market.status === "RESOLVED") return;
    const normalizedTitle = title.trim();
    const normalizedSource = resolutionSource.trim();
    const endDateApi = adminDateToApi(endDate);
    if (!normalizedTitle) return setError("Market title is required.");
    if (!normalizedSource) return setError("Resolution source is required.");
    if (!endDateApi) return setError("Enter the close date as YYYY-MM-DDTHH:mm.");

    const body: UpdateMarketRequest = {};
    if (normalizedTitle !== market.title) body.title = normalizedTitle;
    if (description.trim() !== (market.description ?? "")) body.description = description.trim();
    if (category !== market.category) body.category = category;
    if (status !== market.status) body.status = status;
    if (endDateApi !== market.endDate) body.endDate = endDateApi;
    if (normalizedSource !== market.resolutionSource) body.resolutionSource = normalizedSource;

    if (Object.keys(body).length === 0) {
      dirtyRef.current = false;
      setDirty(false);
      setMessage("No changes to save.");
      return;
    }

    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const updated = await adminService.updateMarket(market.id, body);
      setMarket(updated);
      initializeForm(updated);
      setMessage("Market updated successfully.");
    } catch (reason) {
      setError(apiErrorMessage(reason));
    } finally {
      setSaving(false);
    }
  };

  const resolve = async () => {
    if (!market || market.status !== "CLOSED" || !winnerId) return;
    setResolving(true);
    setError(null);
    setMessage(null);
    try {
      await adminService.resolveMarket(market.id, winnerId);
      setConfirmResolve(false);
      dirtyRef.current = false;
      setDirty(false);
      await load(false, true);
      setMessage("Market resolved and settlement completed.");
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 409) {
        setError(`${apiErrorMessage(reason)} Retry resolution with the same winning outcome.`);
      } else {
        setError(apiErrorMessage(reason));
      }
    } finally {
      setResolving(false);
    }
  };

  if (!marketId) return <PageScreen title="Market"><ApiFailure message="The market ID in this route is invalid." /></PageScreen>;
  const resolved = market?.status === "RESOLVED";
  const winner = market?.outcomes.find((outcome) => outcome.id === market.winningOutcomeId);

  return (
    <PageScreen title="Manage market">
      <ScrollView
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { if (dirty) setError("Save or discard your edits before refreshing."); else void load(true); }} tintColor={c.pr} />}
        contentContainerStyle={{ padding: 16, paddingBottom: 32, gap: 15 }}
        keyboardShouldPersistTaps="handled"
      >
        {error ? <ApiFailure message={error} retry={!market ? () => { void load(); } : undefined} /> : null}
        {message ? <View style={{ padding: 12, borderRadius: 10, backgroundColor: c.yess }}><Txt s={13.5} w={550} c={c.yes}>{message}</Txt></View> : null}
        {loading && !market ? <LoadingState label="Loading market…" /> : null}

        {market ? (
          <>
            <Card style={{ padding: 16, gap: 9 }}>
              <Txt s={19} w={650} lh={1.25}>{market.title}</Txt>
              <KV k="Market ID" v={market.id} />
              <KV k="Category" v={categoryLabel(market.category)} mono={false} />
              <KV k="Status" v={market.status} vColor={market.status === "ACTIVE" ? c.yes : market.status === "RESOLVED" ? c.prt : c.amt} />
              <KV k="Created" v={formatApiDate(market.createdAt)} mono={false} />
              <KV k="Starts" v={formatApiDate(market.startDate)} mono={false} />
              <KV k="Closes" v={formatApiDate(market.endDate)} mono={false} />
              {winner ? <KV k="Winner" v={winner.label} mono={false} vColor={c.yes} /> : null}
            </Card>

            <Card style={{ padding: 16, gap: 13 }}>
              <View><Txt s={17} w={650}>Market details</Txt>{resolved ? <Txt s={12.5} c={c.mu} style={{ marginTop: 3 }}>Resolved markets cannot be edited.</Txt> : null}</View>
              <Field label="Title"><TextInput editable={!resolved} value={title} onChangeText={change(setTitle)} placeholderTextColor={c.mu} style={inputStyle(c)} /></Field>
              <Field label="Description"><TextInput editable={!resolved} value={description} onChangeText={change(setDescription)} multiline placeholder="Description" placeholderTextColor={c.mu} style={[inputStyle(c), { minHeight: 88, height: undefined, paddingTop: 13, textAlignVertical: "top" }]} /></Field>
              {resolved ? <KV k="Category" v={categoryLabel(category)} mono={false} /> : <Field label="Category"><Chips items={CATEGORIES} value={category} onChange={change(setCategory)} style={{ paddingHorizontal: 0 }} /></Field>}
              {!resolved ? <Field label="Status"><Chips items={EDITABLE_STATUSES} value={status} onChange={change(setStatus)} style={{ paddingHorizontal: 0 }} /></Field> : null}
              <Field label="Closes"><TextInput editable={!resolved} value={endDate} onChangeText={change(setEndDate)} autoCapitalize="none" placeholder="YYYY-MM-DDTHH:mm" placeholderTextColor={c.mu} style={inputStyle(c)} /></Field>
              <Field label="Resolution source"><TextInput editable={!resolved} value={resolutionSource} onChangeText={change(setResolutionSource)} placeholderTextColor={c.mu} style={inputStyle(c)} /></Field>
              {!resolved ? <View style={{ flexDirection: "row", gap: 8 }}><Button label="Discard" disabled={!dirty || saving} onPress={() => initializeForm(market)} bg={c.sf} color={c.tx} border={c.bd2} style={{ flex: 1 }} /><Button label={saving ? "Saving…" : "Save changes"} disabled={!dirty || saving} onPress={() => { void save(); }} bg={c.pr} color="#fff" style={{ flex: 1 }} /></View> : null}
            </Card>

            <Card style={{ overflow: "hidden" }}>
              <View style={{ padding: 14, borderBottomWidth: 1, borderBottomColor: c.bd }}><Txt s={16} w={620}>Outcomes</Txt></View>
              {market.outcomes.map((outcome) => (
                <View key={outcome.id} style={{ padding: 14, borderBottomWidth: 1, borderBottomColor: c.bd, gap: 3 }}><Txt s={14} w={600}>{outcome.label}</Txt><Txt s={11.5} mono c={c.mu}>{outcome.id}</Txt></View>
              ))}
            </Card>

            {market.status === "CLOSED" ? (
              <Card style={{ padding: 16, gap: 12 }}>
                <View><Txt s={17} w={650}>Resolve market</Txt><Txt s={12.5} c={c.mu} style={{ marginTop: 3 }}>Select the winning outcome. Settlement cannot be undone.</Txt></View>
                <Field label="Winning outcome"><Chips items={market.outcomes.map((outcome) => outcome.id)} value={winnerId} onChange={(value) => { setWinnerId(value); setConfirmResolve(false); setError(null); }} /></Field>
                {winnerId ? <Txt s={13} c={c.tx2}>Winner: {market.outcomes.find((outcome) => outcome.id === winnerId)?.label}</Txt> : null}
                {!confirmResolve ? <Button label="Resolve market" disabled={!winnerId} onPress={() => setConfirmResolve(true)} bg={c.ams} color={c.amt} border={c.am} /> : (
                  <View style={{ gap: 9 }}>
                    <View style={{ padding: 12, borderRadius: 10, backgroundColor: c.nos }}><Txt s={13} w={550} c={c.no}>Confirm irreversible settlement for {market.outcomes.find((outcome) => outcome.id === winnerId)?.label}.</Txt></View>
                    <View style={{ flexDirection: "row", gap: 8 }}><Button label="Cancel" disabled={resolving} onPress={() => setConfirmResolve(false)} bg={c.sf} color={c.tx} border={c.bd2} style={{ flex: 1 }} /><Button label={resolving ? "Resolving…" : "Confirm"} disabled={resolving} onPress={() => { void resolve(); }} bg={c.no} color="#fff" style={{ flex: 1 }} /></View>
                  </View>
                )}
              </Card>
            ) : null}
          </>
        ) : null}
      </ScrollView>
    </PageScreen>
  );
}
