import { router } from "expo-router";
import { useState } from "react";
import { ScrollView, TextInput, View } from "react-native";
import { ErrorBox, Field, inputStyle } from "../../../src/components/forms";
import { Button, Card, Chips, PageScreen, Txt } from "../../../src/components/ui";
import { adminDateToApi } from "../../../src/lib/admin";
import { apiErrorMessage } from "../../../src/services/api/client";
import { adminService } from "../../../src/services/api/adminService";
import { useStore } from "../../../src/store/AppStore";
import { fontFamily } from "../../../src/theme";
import type { MarketCategory } from "../../../src/types/api";

const CATEGORIES: MarketCategory[] = ["SPORTS", "POLITICS", "FINANCE", "ENTERTAINMENT", "TECHNOLOGY", "OTHER"];

export default function AdminMarketCreate() {
  const { c } = useStore();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<MarketCategory>("SPORTS");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [resolutionSource, setResolutionSource] = useState("");
  const [outcomes, setOutcomes] = useState(["Yes", "No"]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const updateOutcome = (index: number, value: string) => {
    setOutcomes((current) => current.map((outcome, outcomeIndex) => outcomeIndex === index ? value : outcome));
    setError(null);
  };

  const createMarket = async () => {
    const normalizedTitle = title.trim();
    const normalizedSource = resolutionSource.trim();
    const normalizedOutcomes = outcomes.map((outcome) => outcome.trim()).filter(Boolean);
    const startDateApi = adminDateToApi(startDate);
    const endDateApi = adminDateToApi(endDate);

    if (!normalizedTitle) return setError("Market title is required.");
    if (!normalizedSource) return setError("Resolution source is required.");
    if (!startDateApi || !endDateApi) return setError("Enter start and end dates as YYYY-MM-DDTHH:mm.");
    if (new Date(endDateApi).getTime() <= new Date(startDateApi).getTime()) return setError("End date must be after start date.");
    if (normalizedOutcomes.length < 2) return setError("At least two non-empty outcomes are required.");
    if (new Set(normalizedOutcomes.map((outcome) => outcome.toLowerCase())).size !== normalizedOutcomes.length) return setError("Outcome labels must be unique.");

    setSubmitting(true);
    setError(null);
    try {
      const created = await adminService.createMarket({
        title: normalizedTitle,
        ...(description.trim() ? { description: description.trim() } : {}),
        category,
        outcomes: normalizedOutcomes,
        startDate: startDateApi,
        endDate: endDateApi,
        resolutionSource: normalizedSource,
      });
      router.replace({ pathname: "/admin/markets/[id]", params: { id: created.id } });
    } catch (reason) {
      setError(apiErrorMessage(reason));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PageScreen title="Create market">
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 32 }} keyboardShouldPersistTaps="handled">
        <Card style={{ padding: 16, gap: 14 }}>
          <View><Txt s={18} w={650}>New prediction market</Txt><Txt s={12.5} c={c.mu} style={{ marginTop: 3 }}>Dates use your device&apos;s local time.</Txt></View>
          {error ? <ErrorBox msg={error} /> : null}
          <Field label="Title"><TextInput value={title} onChangeText={(value) => { setTitle(value); setError(null); }} placeholder="Market question" placeholderTextColor={c.mu} style={inputStyle(c)} /></Field>
          <Field label="Description (optional)"><TextInput value={description} onChangeText={(value) => { setDescription(value); setError(null); }} multiline placeholder="Context and resolution criteria" placeholderTextColor={c.mu} style={[inputStyle(c), { minHeight: 92, height: undefined, paddingTop: 13, textAlignVertical: "top" }]} /></Field>
          <Field label="Category"><Chips items={CATEGORIES} value={category} onChange={(value) => { setCategory(value); setError(null); }} style={{ paddingHorizontal: 0 }} /></Field>
          <Field label="Starts"><TextInput value={startDate} onChangeText={(value) => { setStartDate(value); setError(null); }} autoCapitalize="none" placeholder="2026-12-15T09:00" placeholderTextColor={c.mu} style={inputStyle(c)} /><Txt s={11.5} c={c.mu}>Format: YYYY-MM-DDTHH:mm</Txt></Field>
          <Field label="Closes"><TextInput value={endDate} onChangeText={(value) => { setEndDate(value); setError(null); }} autoCapitalize="none" placeholder="2026-12-31T17:00" placeholderTextColor={c.mu} style={inputStyle(c)} /><Txt s={11.5} c={c.mu}>Format: YYYY-MM-DDTHH:mm</Txt></Field>
          <Field label="Resolution source"><TextInput value={resolutionSource} onChangeText={(value) => { setResolutionSource(value); setError(null); }} placeholder="Official source used to resolve" placeholderTextColor={c.mu} style={inputStyle(c)} /></Field>

          <View style={{ gap: 9 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}><Txt s={13} w={550} c={c.tx2}>Outcomes</Txt><Button label="Add" onPress={() => setOutcomes((current) => [...current, ""])} bg={c.sf} color={c.tx} border={c.bd2} h={34} s={13} radius={9} style={{ paddingHorizontal: 14 }} /></View>
            {outcomes.map((outcome, index) => (
              <View key={index} style={{ flexDirection: "row", gap: 8 }}>
                <TextInput value={outcome} onChangeText={(value) => updateOutcome(index, value)} placeholder={`Outcome ${index + 1}`} placeholderTextColor={c.mu} style={[inputStyle(c), { flex: 1, fontFamily: fontFamily(400) }]} />
                {outcomes.length > 2 ? <Button label="Remove" onPress={() => { setOutcomes((current) => current.filter((_, outcomeIndex) => outcomeIndex !== index)); setError(null); }} bg={c.nos} color={c.no} h={50} s={12.5} radius={10} style={{ paddingHorizontal: 10 }} /> : null}
              </View>
            ))}
          </View>

          <Button label={submitting ? "Creating…" : "Create market"} disabled={submitting} onPress={() => { void createMarket(); }} bg={c.pr} color="#fff" />
        </Card>
      </ScrollView>
    </PageScreen>
  );
}
