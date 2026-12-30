import * as Haptics from "expo-haptics";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { MAX_SHARES } from "../src/components/MarketTicket";
import { OrderView, TradePlaced, TradeReview } from "../src/components/TradeFlow";
import { ApiFailure, EmptyState, LoadingState, PageScreen } from "../src/components/ui";
import { dstr, fmt, Market } from "../src/data/pryzm";
import { closeDate } from "../src/lib/odds";
import { useQuote } from "../src/lib/useQuote";
import { apiErrorMessage } from "../src/services/api/client";
import { createIdempotencyKey } from "../src/services/api/idempotency";
import { categoryLabel, formatPzc } from "../src/services/api/mobileData";
import { useStore } from "../src/store/AppStore";
import type { MarketResponse, OutcomeResponse, TradeResponse } from "../src/types/api";

/** Winning shares settle at 1.00 PZC each. */
const PAYOUT_CENTS = 100;
const pzc = (cents: number) => `${formatPzc(cents)} PZC`;

const nav = {
  onClose: () => router.back(),
  onMarkets: () => router.dismissTo("/(tabs)/search"),
  onPortfolio: () => router.dismissTo("/(tabs)/portfolio"),
};

export default function Trade() {
  const params = useLocalSearchParams<{ marketId: string; outcome: string; shares: string }>();
  const { fixtureDataEnabled, marketById, apiMarkets } = useStore();
  const shares = Number(params.shares), index = Number(params.outcome);
  const valid = Number.isInteger(shares) && shares > 0 && shares <= MAX_SHARES;

  if (fixtureDataEnabled) {
    const market = marketById(params.marketId);
    return valid && market?.o[index] && !market.up ? <FixtureTrade market={market} index={index} shares={shares} /> : <Unavailable />;
  }
  if (!valid) return <Unavailable />;
  const market = apiMarkets.find((item) => item.id === params.marketId);
  if (!market) return <LoadMarket id={params.marketId} />;
  const outcome = market.outcomes[index];
  return outcome ? <ProductionTrade market={market} outcome={outcome} shares={shares} /> : <Unavailable />;
}

function Unavailable() {
  return <PageScreen title="Trade review"><EmptyState title="This trade is unavailable" message="Go back and choose a market again." /></PageScreen>;
}

function LoadMarket({ id }: { id: string }) {
  const { loadMarket } = useStore();
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => loadMarket(id).then(() => setError(null), (reason: unknown) => setError(apiErrorMessage(reason))), [id, loadMarket]);
  useEffect(() => { void load(); }, [load]);
  return <PageScreen title="Trade review">{error ? <ApiFailure message={error} retry={() => { void load(); }} /> : <LoadingState label="Loading market…" />}</PageScreen>;
}

function ProductionTrade({ market, outcome, shares }: { market: MarketResponse; outcome: OutcomeResponse; shares: number }) {
  const { wallet, apiPositions, submitTrade } = useStore();
  const quote = useQuote(market.id, outcome.id, shares, "review");
  // One key for the life of this screen, so retrying after a dropped connection cannot buy twice.
  const [idempotencyKey] = useState(() => createIdempotencyKey("trade"));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<TradeResponse | null>(null);

  const cents = done ? done.totalAmount : quote.cents;
  const order: OrderView = {
    category: categoryLabel(market.category),
    title: market.title,
    closes: closeDate(market.endDate),
    outcome: outcome.label,
    shares: shares.toLocaleString("en-CA"),
    price: cents === null ? "—" : pzc(done ? done.pricePerShare : cents / shares),
    fees: pzc(0),
    total: cents === null ? "—" : pzc(cents),
    payout: pzc(shares * PAYOUT_CENTS),
    payoutPerShare: pzc(PAYOUT_CENTS),
  };

  if (done) {
    const held = apiPositions.find((item) => item.marketId === market.id && item.outcomeId === outcome.id)?.quantity ?? 0;
    return <TradePlaced order={order} owned={Math.max(held, done.quantity).toLocaleString("en-CA")} balanceAfter={pzc(done.walletBalanceAfterTrade)} orderId={`#${done.id}`} {...nav} />;
  }

  const closed = market.status !== "ACTIVE";
  const short = quote.cents !== null && wallet !== null && quote.cents > wallet.balanceCents;
  const place = async () => {
    setSubmitting(true);
    setError(null);
    try {
      setDone(await submitTrade({ marketId: market.id, outcomeId: outcome.id, quantity: shares, side: "BUY" }, idempotencyKey));
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    } catch (reason) {
      setError(apiErrorMessage(reason));
      quote.refresh();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <Stack.Screen options={{ gestureEnabled: !submitting }} />
      <TradeReview
        order={order}
        available={wallet ? `${pzc(wallet.balanceCents)} available` : null}
        error={error ?? quote.error ?? (closed ? "This market is not open for trading." : short ? "Insufficient wallet balance." : null)}
        submitting={submitting}
        canPlace={quote.cents !== null && !short && !closed}
        onBack={() => router.back()}
        onPlace={() => { void place(); }}
      />
    </>
  );
}

function FixtureTrade({ market, index, shares }: { market: Market; index: number; shares: number }) {
  const { px, bal, pos, confirmTrade } = useStore();
  const [filled, setFilled] = useState<number | null>(null);
  const price = filled ?? px[market.id][index];
  const total = price * shares;
  const order: OrderView = {
    category: market.cat, title: market.title, closes: dstr(market.end, true), outcome: market.o[index][0],
    shares: fmt(shares), price: `${price} PZC`, fees: "0 PZC", total: `${fmt(total)} PZC`,
    payout: `${fmt(shares * 100)} PZC`, payoutPerShare: "100 PZC",
  };
  if (filled !== null) {
    const held = pos.find((item) => item.mid === market.id && item.oi === index)?.qty ?? shares;
    return <TradePlaced order={order} owned={fmt(held)} balanceAfter={`${fmt(bal)} PZC`} orderId={null} {...nav} />;
  }
  return (
    <TradeReview
      order={order} available={`${fmt(bal)} PZC available`} error={total > bal ? "Insufficient balance." : null}
      submitting={false} canPlace={total <= bal} onBack={() => router.back()}
      onPlace={() => {
        confirmTrade({ mid: market.id, oi: index, side: "BUY" }, { shares, price, cost: total, payout: shares * 100 });
        setFilled(price);
      }}
    />
  );
}
