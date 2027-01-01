// Every outcome's price after each trade, worked out from the share counts.
// The AMM's price depends only on how many shares of each outcome are out, so undoing the trades
// one at a time from today's counts gives the exact price at each step, for every outcome and not
// just the one that was traded. Same LMSR formula as PricingServiceImpl.getSpotprice; keep in step.
import { toTime } from "./format.js";
import { RANGES } from "./history.js";

const SAMPLES = 160;

function spotPrices(shares, b) {
  const max = Math.max(...shares.map((q) => q / b));
  const weights = shares.map((q) => Math.exp(q / b - max));
  const sum = weights.reduce((s, w) => s + w, 0);
  return weights.map((w) => (w / sum) * 100);
}

/** [{ at, prices }] oldest first, one per trade. `market` must be as fresh as `trades`. */
function priceSteps(market, trades) {
  const b = Number(market?.liquidityB);
  const outcomes = market?.outcomes || [];
  if (!(b >= 1) || !outcomes.length) return [];
  const shares = outcomes.map((o) => Number(o.totalOutstanding) || 0);
  const newestFirst = (trades || [])
    .map((t) => ({ ...t, at: toTime(t.createdAt), i: outcomes.findIndex((o) => o.id === t.outcomeId) }))
    .filter((t) => Number.isFinite(t.at) && t.i >= 0)
    .sort((x, y) => y.at - x.at || y.id - x.id);

  const steps = newestFirst.map((t) => {
    const step = { at: t.at, prices: spotPrices(shares, b) };
    shares[t.i] += (t.side === "SELL" ? 1 : -1) * t.quantity;
    return step;
  });
  return steps.reverse();
}

/**
 * Price lines for a market, or null until it has a trade. They start at the first trade, or at the
 * start of the range when the first trade is older, and every outcome has a price all the way along.
 * @returns {{ times: number[], series: Record<string, number[]> } | null}
 */
export function priceLines(market, trades, range) {
  const steps = priceSteps(market, trades);
  if (!steps.length) return null;
  const last = steps.at(-1).at;
  const closed = market.status === "ACTIVE" ? NaN : toTime(market.endDate);
  // At least a minute wide, so a market's very first trade still draws a line.
  const end = Math.max(steps[0].at + 6e4, last, Math.min(Date.now(), Number.isNaN(closed) ? Infinity : closed));
  const start = Math.max(steps[0].at, end - (RANGES[range] ?? Infinity));

  // The trades themselves, plus evenly spaced points so the readout works anywhere on the line.
  const even = Array.from({ length: SAMPLES }, (_, i) => start + ((end - start) * i) / (SAMPLES - 1));
  const times = [...new Set([...even, ...steps.map((s) => s.at).filter((at) => at > start)])].sort((x, y) => x - y);

  let k = 0;
  const rows = times.map((t) => {
    while (k + 1 < steps.length && steps[k + 1].at <= t) k++;
    return steps[k].prices;
  });
  return { times, series: Object.fromEntries(market.outcomes.map((o, i) => [o.id, rows.map((r) => r[i])])) };
}

/** How many points an outcome has moved since `ms` ago, or null if it hadn't traded by then. */
export function priceChange(market, trades, outcomeId, ms) {
  const steps = priceSteps(market, trades);
  const before = steps.filter((s) => s.at <= Date.now() - ms).at(-1);
  const i = (market?.outcomes || []).findIndex((o) => o.id === outcomeId);
  return before && i >= 0 ? Math.round(steps.at(-1).prices[i]) - Math.round(before.prices[i]) : null;
}
