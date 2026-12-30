import { useEffect, useState } from "react";
import { useStore } from "../store/AppStore";
import type { MarketResponse } from "../types/api";
import { clipHistory, OddsRange, rangeStart, tradeHistory, tradeTime } from "./odds";

const MAX_PAGES = 10;

/** Loads a market's trades far enough back to chart one outcome over `range`. */
export function useOddsHistory(market: MarketResponse, outcomeId: string, range: OddsRange) {
  const { apiPrices, tradesByMarket, tradePages, loadMarketTrades } = useStore();
  const [openedAt] = useState(() => Date.now());
  const trades = tradesByMarket[market.id] ?? [];
  const tradePage = tradePages[market.id];
  const now = Math.max(openedAt, trades.length ? tradeTime(trades[0].createdAt) : 0);
  const start = rangeStart(range, now);

  useEffect(() => {
    void loadMarketTrades(market.id, 0).catch(() => {});
  }, [loadMarketTrades, market.id]);

  // Trades arrive newest first; page back until the selected range is covered.
  const oldest = trades.length ? tradeTime(trades[trades.length - 1].createdAt) : now;
  const nextPage = (tradePage?.page ?? 0) + 1;
  const needsOlder = tradePage?.state === "ready" && tradePage.hasNext && oldest > start && nextPage < MAX_PAGES;
  useEffect(() => {
    if (needsOlder) void loadMarketTrades(market.id, nextPage).catch(() => {});
  }, [loadMarketTrades, market.id, needsOlder, nextPage]);

  const past = clipHistory(tradeHistory(market, outcomeId, trades), start);
  const spot = apiPrices[market.id]?.[outcomeId];
  const history = market.status === "ACTIVE" && spot !== undefined && past.length ? [...past, { t: now, p: spot }] : past;
  return { trades, tradePage, history };
}
