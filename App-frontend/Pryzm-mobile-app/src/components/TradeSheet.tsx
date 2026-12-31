import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { ReactNode, useEffect, useRef, useState } from "react";
import { Modal, Pressable, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { fmt, isBin, shareWord } from "../data/pryzm";
import { apiErrorMessage } from "../services/api/client";
import { createIdempotencyKey } from "../services/api/idempotency";
import { formatPzc } from "../services/api/mobileData";
import { ApiTradeSheet, Fill, Sheet, useStore } from "../store/AppStore";
import { fontFamily } from "../theme";
import type { TradeResponse } from "../types/api";
import { Button, Icon, KV, Segmented, Txt } from "./ui";

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "00", "0", "del"];
type FixtureDone = { verb: string; shares: string; label: string; price: number; total: string };
type RetainedIntent = { intent: string; key: string };

export default function TradeSheet() {
  const { fixtureDataEnabled, sheet, apiSheet } = useStore();
  if (fixtureDataEnabled) {
    return sheet ? <FixtureTradeSheet key={`${sheet.mid}:${sheet.oi}:${sheet.side}`} sheet={sheet} /> : <HiddenModal />;
  }
  return apiSheet ? <ProductionTradeSheet key={`${apiSheet.marketId}:${apiSheet.outcomeId}:${apiSheet.side}`} sheet={apiSheet} /> : <HiddenModal />;
}

function HiddenModal() {
  return <Modal visible={false} transparent />;
}

function SheetFrame({ close, bottom, children }: { close: () => void; bottom: number; children: ReactNode }) {
  const { c } = useStore();
  return (
    <Pressable onPress={close} style={{ flex: 1, backgroundColor: "rgba(10,8,20,0.55)", justifyContent: "flex-end" }}>
      <Pressable onPress={() => {}} style={{ backgroundColor: c.sf, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingTop: 8, paddingHorizontal: 16, paddingBottom: Math.max(bottom, 16) + 8, gap: 12 }}>
        <View style={{ width: 38, height: 5, borderRadius: 99, backgroundColor: c.bd2, alignSelf: "center", marginBottom: 2 }} />
        {children}
      </Pressable>
    </Pressable>
  );
}

function ProductionTradeSheet({ sheet }: { sheet: ApiTradeSheet }) {
  const { c, apiMarkets, apiPrices, apiPositions, wallet, setApiSheet, loadQuote, submitTrade } = useStore();
  const insets = useSafeAreaInsets();
  const [quantityText, setQuantityText] = useState("");
  const [quoteCents, setQuoteCents] = useState<number | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState<TradeResponse | null>(null);
  const retainedIntent = useRef<RetainedIntent | null>(null);

  const market = apiMarkets.find((item) => item.id === sheet.marketId);
  const outcome = market?.outcomes.find((item) => item.id === sheet.outcomeId);
  const quantity = /^\d+$/.test(quantityText) ? Number(quantityText) : 0;
  const position = apiPositions.find((item) => item.marketId === sheet.marketId && item.outcomeId === sheet.outcomeId);
  const held = position?.quantity ?? 0;
  const isBuy = sheet.side === "BUY";
  const spotCents = apiPrices[sheet.marketId]?.[sheet.outcomeId] ?? position?.currentPriceCents;

  useEffect(() => {
    if (!isBuy || !Number.isSafeInteger(quantity) || quantity <= 0) return;
    let active = true;
    const timer = setTimeout(() => {
      setQuoteLoading(true);
      void loadQuote(sheet.marketId, sheet.outcomeId, quantity)
        .then((value) => { if (active) setQuoteCents(value); })
        .catch((reason: unknown) => { if (active) setError(apiErrorMessage(reason)); })
        .finally(() => { if (active) setQuoteLoading(false); });
    }, 350);
    return () => { active = false; clearTimeout(timer); };
  }, [isBuy, loadQuote, quantity, sheet.marketId, sheet.outcomeId]);

  const close = () => setApiSheet(null);
  const changeQuantity = (value: string) => {
    setQuantityText(value.replace(/\D/g, "").slice(0, 9));
    setQuoteCents(null);
    setError(null);
  };
  const validationError = quantity <= 0
    ? "Enter a positive whole-share quantity."
    : !Number.isSafeInteger(quantity)
      ? "Quantity is too large."
      : !isBuy && quantity > held
        ? `You hold ${held.toLocaleString("en-CA")} ${shareWord(held)}.`
        : isBuy && quoteCents !== null && quoteCents > (wallet?.balanceCents ?? 0)
          ? "Insufficient wallet balance."
          : null;
  const canSubmit = !validationError && !submitting && (isBuy ? quoteCents !== null : spotCents !== undefined);

  const confirm = async () => {
    if (!canSubmit || !market || !outcome) return;
    const intent = `${sheet.marketId}:${sheet.outcomeId}:${sheet.side}:${quantity}`;
    if (retainedIntent.current?.intent !== intent) {
      retainedIntent.current = { intent, key: createIdempotencyKey("trade") };
    }
    setSubmitting(true);
    setError(null);
    try {
      const response = await submitTrade({ marketId: sheet.marketId, outcomeId: sheet.outcomeId, quantity, side: sheet.side }, retainedIntent.current.key);
      retainedIntent.current = null;
      setDone(response);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (reason) {
      setError(apiErrorMessage(reason));
    } finally {
      setSubmitting(false);
    }
  };

  if (!market || !outcome) {
    return (
      <Modal visible transparent animationType="slide" onRequestClose={close}>
        <SheetFrame close={close} bottom={insets.bottom}>
          <Txt s={16} w={600}>Market data is unavailable.</Txt>
          <Button label="Close" onPress={close} bg={c.sf2} color={c.tx} />
        </SheetFrame>
      </Modal>
    );
  }

  return (
    <Modal visible transparent animationType="slide" onRequestClose={close} statusBarTranslucent>
      <SheetFrame close={close} bottom={insets.bottom}>
        {!done ? (
          <>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <View style={{ flex: 1 }}><Txt s={13.5} w={550} c={c.tx2} numberOfLines={1}>{market.title}</Txt><Txt s={12.5} c={c.mu}>{outcome.label}</Txt></View>
              <Pressable onPress={close} style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: c.sf2, alignItems: "center", justifyContent: "center" }}><Icon name="close" size={17} color={c.tx2} /></Pressable>
            </View>
            <Segmented items={["Buy", "Sell"] as const} value={isBuy ? "Buy" : "Sell"} onChange={(label) => setApiSheet({ ...sheet, side: label === "Buy" ? "BUY" : "SELL" })} />
            <View style={{ alignItems: "center", gap: 5, paddingVertical: 8 }}>
              <TextInput value={quantityText} onChangeText={changeQuantity} keyboardType="number-pad" placeholder="0" placeholderTextColor={c.bd2} selectionColor={c.pr} style={{ minWidth: 160, textAlign: "center", color: c.tx, fontFamily: fontFamily(600, true), fontSize: 44, paddingVertical: 4 }} />
              <Txt s={14} c={c.mu}>whole {shareWord(quantity)}</Txt>
              {!isBuy ? <Txt s={12.5} c={c.mu}>Available: {held.toLocaleString("en-CA")}</Txt> : null}
            </View>
            <View style={{ gap: 8, padding: 14, borderRadius: 12, backgroundColor: c.sf2 }}>
              <KV k="Spot price" v={spotCents === undefined ? "Unavailable" : `${formatPzc(spotCents)} PZC / share`} />
              {isBuy ? <KV k="Server quote" v={quoteLoading ? "Loading…" : quoteCents === null ? "Enter quantity" : `${formatPzc(quoteCents)} PZC total`} /> : null}
              <KV k="Wallet balance" v={`${formatPzc(wallet?.balanceCents ?? 0)} PZC`} />
              {!isBuy && spotCents !== undefined ? <KV k="Estimated proceeds" v={`${formatPzc(spotCents * quantity)} PZC`} /> : null}
            </View>
            {error ? <Txt s={12.5} w={500} c={c.no} center>{error}</Txt> : null}
            {!error && quantityText && validationError ? <Txt s={12.5} w={500} c={c.no} center>{validationError}</Txt> : null}
            <Button label={submitting ? "Submitting…" : `${isBuy ? "Buy" : "Sell"} ${quantity || ""} ${outcome.label}`.trim()} disabled={!canSubmit} onPress={() => { void confirm(); }} bg={isBuy ? c.pr : c.tx} color={isBuy ? "#fff" : c.bg} radius={13} />
            <Txt s={11.5} c={c.mu} center>Retries of this exact intent reuse the same idempotency key.</Txt>
          </>
        ) : (
          <>
            <View style={{ alignItems: "center", gap: 8, paddingTop: 18, paddingBottom: 6 }}>
              <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: c.yess, alignItems: "center", justifyContent: "center" }}><Icon name="checkmark" size={34} color={c.yes} /></View>
              <Txt s={22} w={650}>Order filled</Txt>
              <Txt s={14.5} c={c.tx2} center>{done.side === "BUY" ? "Bought" : "Sold"} {done.quantity} {shareWord(done.quantity)} of {done.outcomeName}</Txt>
              <Txt s={12.5} c={c.mu} center>{done.marketTitle}</Txt>
            </View>
            <View style={{ gap: 8, padding: 14, borderRadius: 12, backgroundColor: c.sf2 }}>
              <KV k="Price per share" v={`${formatPzc(done.pricePerShare)} PZC`} />
              <KV k="Total" v={`${formatPzc(done.totalAmount)} PZC`} />
              <KV k="Wallet after trade" v={`${formatPzc(done.walletBalanceAfterTrade)} PZC`} />
            </View>
            <View style={{ flexDirection: "row", gap: 8 }}>
              <Button label="View portfolio" style={{ flex: 1 }} onPress={() => { close(); router.navigate("/(tabs)/portfolio"); }} bg={c.sf} color={c.tx} border={c.bd2} />
              <Button label="Done" style={{ flex: 1 }} onPress={close} bg={c.pr} color="#fff" />
            </View>
          </>
        )}
      </SheetFrame>
    </Modal>
  );
}

function FixtureTradeSheet({ sheet }: { sheet: Sheet }) {
  const { c, setSheet, px, bal, pos, confirmTrade, marketById } = useStore();
  const insets = useSafeAreaInsets();
  const [amount, setAmount] = useState("");
  const [done, setDone] = useState<FixtureDone | null>(null);
  const market = marketById(sheet.mid);
  if (!market) return <HiddenModal />;
  const prices = px[market.id], binary = isBin(market), isBuy = sheet.side === "BUY";
  const price = isBuy ? prices[sheet.oi] : Math.max(1, prices[sheet.oi] - 1);
  const entered = +amount || 0;
  const held = pos.find((item) => item.mid === sheet.mid && item.oi === sheet.oi)?.qty ?? 0;
  let calculation: Fill, error = "";
  if (isBuy) {
    const shares = Math.floor(entered / price);
    calculation = { shares, price, cost: shares * price, payout: shares * 100 };
    if (entered > bal) error = "Insufficient balance.";
    else if (entered > 0 && shares === 0) error = `Minimum is ${price} PZC.`;
  } else {
    calculation = { shares: entered, price, cost: entered * price, payout: 0 };
    if (entered > held) error = `You hold ${fmt(held)} ${shareWord(held)}.`;
  }
  const label = market.o[sheet.oi][0], canSubmit = calculation.shares > 0 && !error;
  const close = () => setSheet(null);
  const press = (key: string) => setAmount((value) => key === "del" ? value.slice(0, -1) : value.length < 6 ? (value + key).replace(/^0+/, "") : value);
  const confirm = () => {
    if (!canSubmit) return;
    confirmTrade(sheet, calculation);
    setDone({ verb: isBuy ? "Bought" : "Sold", shares: fmt(calculation.shares), label, price: calculation.price, total: fmt(calculation.cost) });
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={close} statusBarTranslucent>
      <SheetFrame close={close} bottom={insets.bottom}>
        {!done ? (
          <>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}><Txt s={13.5} w={550} c={c.tx2} numberOfLines={1} style={{ flex: 1 }}>{market.title}</Txt><Pressable onPress={close}><Icon name="close" size={20} color={c.tx2} /></Pressable></View>
            <Segmented items={["Buy", "Sell"] as const} value={isBuy ? "Buy" : "Sell"} onChange={(value) => setSheet({ ...sheet, side: value === "Buy" ? "BUY" : "SELL" })} />
            {!binary ? <Txt c={c.mu} center>{label}</Txt> : null}
            <View style={{ alignItems: "center" }}><Txt s={46} w={600} mono>{amount || "0"}</Txt><Txt c={c.mu}>{isBuy ? "PZC" : shareWord(amount)}</Txt></View>
            <KV k="Price" v={`${price} PZC / share`} />
            {error ? <Txt c={c.no} center>{error}</Txt> : null}
            <Button label={!amount ? "Enter an amount" : `${isBuy ? "Buy" : "Sell"} ${label}`} onPress={confirm} disabled={!canSubmit} bg={c.pr} color="#fff" />
            <View style={{ flexDirection: "row", flexWrap: "wrap" }}>{KEYS.map((key) => <Pressable key={key} onPress={() => press(key)} style={{ width: "33.333%", height: 46, alignItems: "center", justifyContent: "center" }}>{key === "del" ? <Icon name="backspace-outline" size={22} color={c.tx} /> : <Txt s={22} mono>{key}</Txt>}</Pressable>)}</View>
          </>
        ) : (
          <><Txt s={22} w={650} center>Order filled</Txt><Txt center>{done.verb} {done.shares} {shareWord(done.shares)} of {done.label} at {done.price} PZC</Txt><KV k="Total" v={`${done.total} PZC`} /><Button label="Done" onPress={close} bg={c.pr} color="#fff" /></>
        )}
      </SheetFrame>
    </Modal>
  );
}
