// Builds price-history series from a market's trade log. There is no
// dedicated price-history endpoint yet, so each trade's pricePerShare is
// treated as that outcome's price at the moment of the trade.

import { toTime } from "./format.js";

export const RANGES = {
  "1D": 864e5,
  "1W": 7 * 864e5,
  "1M": 30 * 864e5,
  ALL: Infinity,
};

const SAMPLES = 80;
const clamp = (v) => Math.max(0, Math.min(100, v));

/** One outcome's trades with a usable time and price, oldest first. */
const tradesOf = (trades, outcomeId) =>
  (trades || [])
    .filter((t) => t.outcomeId === outcomeId)
    .map((t) => ({ at: toTime(t.createdAt), p: Number(t.pricePerShare) }))
    .filter((t) => Number.isFinite(t.at) && Number.isFinite(t.p))
    .sort((a, b) => a.at - b.at);

/** How far an outcome's price has moved since `ms` ago, or null if no trade shows what it was then. */
export function changeSince(trades, outcomeId, current, ms) {
  const before = tradesOf(trades, outcomeId).filter((t) => t.at <= Date.now() - ms).at(-1);
  return before && current != null ? current - before.p : null;
}

/**
 * Starts at the first loaded trade. A point is null while an outcome hasn't traded yet: its price
 * then isn't known.
 * @returns {{ start: number, end: number, series: Record<outcomeId, (number | null)[]> }}
 */
export function buildHistory(market, trades, prices, range = "1M") {
  const end = Date.now();
  const outcomes = market?.outcomes || [];
  const own = Object.fromEntries(outcomes.map((o) => [o.id, tradesOf(trades, o.id)]));
  const first = Math.min(end, ...Object.values(own).flatMap((list) => list.slice(0, 1).map((t) => t.at)));
  const start = Math.max(first, end - (RANGES[range] ?? RANGES["1M"]));

  const series = {};
  outcomes.forEach((o) => {
    const list = own[o.id];
    const current = prices?.[o.id];
    let idx = 0;
    let value = null;

    const pts = [];
    for (let i = 0; i < SAMPLES; i++) {
      const t = start + ((end - start) * i) / (SAMPLES - 1);
      while (idx < list.length && list[idx].at <= t) { value = list[idx].p; idx++; }
      pts.push(value === null ? null : clamp(value));
    }
    if (list.length && current != null) pts[pts.length - 1] = clamp(current);
    series[o.id] = pts;
  });

  return { start, end, series };
}

/** Four evenly spaced x-axis labels, the last one "Now". */
export function xTicks(start, end, range) {
  const day = range === "1D";
  return [0, 1 / 3, 2 / 3, 1].map((f, i) => {
    if (i === 3) return "Now";
    const d = new Date(start + (end - start) * f);
    return day
      ? d.toLocaleTimeString("en-US", { hour: "numeric" }).replace(" AM", "a").replace(" PM", "p")
      : d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  });
}

/* SVG path over a CHART_W × h viewBox for values on a 0–100 scale. */
export const CHART_W = 600;

export function toPath(points, h) {
  const n = points.length;
  const from = points.findIndex((v) => v !== null); // unknown points only come first
  return points
    .map((v, i) => v === null ? "" : `${i === from ? "M" : "L"}${(n === 1 ? 0 : (i / (n - 1)) * CHART_W).toFixed(1)} ${(h - (v / 100) * h).toFixed(1)}`)
    .join(" ");
}
