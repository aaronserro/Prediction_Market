import type { TradeResponse } from "../types/api";
import { tradeTime } from "./odds";

/**
 * One newest-first history from each market's loaded pages. A market with older
 * pages still to load may have trades anywhere before its oldest loaded one, so
 * the history stops there: nothing shown can later turn out to have a gap.
 */
export function mergeTradeFeed(
  tradesByMarket: Record<string, TradeResponse[]>,
  pages: Record<string, { hasNext: boolean } | undefined>,
): { trades: TradeResponse[]; /** Markets to load another page of, to extend the history. */ next: string[] } {
  const oldest = Object.entries(tradesByMarket)
    .filter(([id, trades]) => pages[id]?.hasNext && trades.length)
    .map(([id, trades]) => ({ id, at: Math.min(...trades.map((trade) => tradeTime(trade.createdAt))) }));
  const horizon = Math.max(-Infinity, ...oldest.map((item) => item.at));
  return {
    trades: Object.values(tradesByMarket).flat()
      .filter((trade) => tradeTime(trade.createdAt) >= horizon)
      .sort((a, b) => tradeTime(b.createdAt) - tradeTime(a.createdAt) || b.id - a.id),
    // Those holding it back the most; one alone might only add a trade or two.
    next: oldest.sort((a, b) => b.at - a.at).slice(0, 6).map((item) => item.id),
  };
}
