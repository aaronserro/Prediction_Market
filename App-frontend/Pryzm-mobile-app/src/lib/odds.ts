import type { OddsPoint } from "../components/graphics";
import type { MarketResponse, TradeResponse } from "../types/api";

export type OddsRange = "1D" | "1W" | "1M" | "ALL";
export const ODDS_RANGES: OddsRange[] = ["1D", "1W", "1M", "ALL"];

const DAY_MS = 864e5;
const RANGE_MS: Record<Exclude<OddsRange, "ALL">, number> = { "1D": DAY_MS, "1W": 7 * DAY_MS, "1M": 30 * DAY_MS };
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export const rangeStart = (range: OddsRange, now: number) => (range === "ALL" ? -Infinity : now - RANGE_MS[range]);

/** The API sends trade times without an offset; the server clock is UTC. */
export function tradeTime(value: string): number {
  return new Date(/(?:Z|[+-]\d{2}:?\d{2})$/.test(value) ? value : `${value}Z`).getTime();
}

/** Odds for one outcome, rebuilt from executed trades. In a two-way market the other side is its complement. */
export function tradeHistory(market: MarketResponse, outcomeId: string, trades: TradeResponse[]): OddsPoint[] {
  const twoWay = market.outcomes.length === 2;
  return trades
    .filter((trade) => twoWay || trade.outcomeId === outcomeId)
    .map((trade) => ({
      t: tradeTime(trade.createdAt),
      p: trade.outcomeId === outcomeId ? trade.pricePerShare : 100 - trade.pricePerShare,
    }))
    .filter((point) => Number.isFinite(point.t))
    .sort((a, b) => a.t - b.t);
}

/** Clip history to a range, carrying the last earlier price to the left edge. */
export function clipHistory(points: OddsPoint[], start: number): OddsPoint[] {
  const inside = points.filter((point) => point.t >= start);
  const before = points.filter((point) => point.t < start).pop();
  return before ? [{ t: start, p: before.p }, ...inside] : inside;
}

export function axisLabels(from: number, to: number): string[] {
  return [0, 1, 2, 3].map((i) => {
    const date = new Date(from + ((to - from) * i) / 3);
    return to - from <= 2 * DAY_MS
      ? `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`
      : `${MONTHS[date.getMonth()].toUpperCase()} ${date.getDate()}`;
  });
}

export function closeDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : `${MONTHS[date.getMonth()]} ${date.getDate()}, ${date.getFullYear()}`;
}
