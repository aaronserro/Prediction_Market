import { router } from "expo-router";
import { dstr, fmt, isBin, Market, Position, Prices, rankLabel, rankProgress, RANKS, sgn, UserProfile } from "../data/pryzm";
import { categoryLabel, formatApiDate, formatPzc, MarketPriceMap } from "../services/api/mobileData";
import { Palette, seriesColors } from "../theme";
import type { MarketResponse, PositionResponse } from "../types/api";

export type OutcomeRow = {
  id: string;
  index: number;
  label: string;
  pct: number | null;
  color: string;
};

export type CardData = {
  id: string;
  cat: string;
  title: string;
  status: string;
  bin: boolean;
  yes: number | null;
  no: number | null;
  rows: OutcomeRow[];
  close: string;
  upcoming: boolean;
  watched: boolean;
  watchIcon: "bookmark" | "bookmark-outline";
  watchColor: string;
  top: OutcomeRow;
  source: "api" | "fixture";
};

export function cardData(m: MarketResponse, prices: MarketPriceMap, watch: string[], c: Palette): CardData;
export function cardData(m: Market, prices: Prices, watch: string[], c: Palette): CardData;
export function cardData(m: MarketResponse | Market, prices: MarketPriceMap | Prices, watch: string[], c: Palette): CardData {
  const watched = watch.includes(m.id);
  const colors = seriesColors(c);

  if ("outcomes" in m) {
    const marketPrices = (prices as MarketPriceMap)[m.id];
    const rows = m.outcomes
      .map((outcome, index) => ({
        id: outcome.id,
        index,
        label: outcome.label,
        pct: marketPrices?.[outcome.id] ?? null,
        color: colors[index % colors.length],
      }))
      .sort((a, b) => (b.pct ?? -1) - (a.pct ?? -1));
    const fallback: OutcomeRow = { id: "unavailable", index: 0, label: "Price unavailable", pct: null, color: c.mu };
    return {
      id: m.id,
      cat: categoryLabel(m.category),
      title: m.title,
      status: m.status,
      bin: m.outcomes.length === 2,
      yes: m.outcomes[0] ? marketPrices?.[m.outcomes[0].id] ?? null : null,
      no: m.outcomes[1] ? marketPrices?.[m.outcomes[1].id] ?? null : null,
      rows,
      close: formatApiDate(m.endDate),
      upcoming: m.status === "UPCOMING",
      watched,
      watchIcon: watched ? "bookmark" : "bookmark-outline",
      watchColor: watched ? c.am : c.mu,
      top: rows[0] ?? fallback,
      source: "api",
    };
  }

  const fixturePrices = (prices as Prices)[m.id] ?? [];
  const rows = m.o
    .map((outcome, index) => ({
      id: `${m.id}:${index}`,
      index,
      label: outcome[0],
      pct: fixturePrices[index] ?? null,
      color: colors[index % colors.length],
    }))
    .sort((a, b) => (b.pct ?? -1) - (a.pct ?? -1));
  const fallback: OutcomeRow = { id: `${m.id}:0`, index: 0, label: "Price unavailable", pct: null, color: c.mu };
  return {
    id: m.id,
    cat: m.cat,
    title: m.title,
    status: m.up ? "UPCOMING" : "ACTIVE",
    bin: isBin(m),
    yes: fixturePrices[0] ?? null,
    no: fixturePrices[1] ?? null,
    rows,
    close: dstr(m.end),
    upcoming: Boolean(m.up),
    watched,
    watchIcon: watched ? "bookmark" : "bookmark-outline",
    watchColor: watched ? c.am : c.mu,
    top: rows[0] ?? fallback,
    source: "fixture",
  };
}

type FixturePositionRow = Position & {
  title: string; cat: string; close: string; side: string; sideBg: string; sideColor: string;
  qtyFmt: string; now: number; value: string; pl: string; plPct: string; plColor: string;
};

export type ApiPositionRow = PositionResponse & {
  title: string; side: string; sideBg: string; sideColor: string;
  qtyFmt: string; now: number; value: string; pl: string; plPct: string; plColor: string;
};

export function posRow(x: PositionResponse, c: Palette): ApiPositionRow;
export function posRow(x: Position, px: Prices, c: Palette, markets: Market[]): FixturePositionRow | null;
export function posRow(x: PositionResponse | Position, pxOrColors: Prices | Palette, fixtureColors?: Palette, markets: Market[] = []): ApiPositionRow | FixturePositionRow | null {
  if ("marketId" in x) {
    const c = pxOrColors as Palette;
    const pnlPct = (x.unrealizedPnlCents / (x.costBasisCents || 1)) * 100;
    return {
      ...x,
      title: x.marketTitle,
      side: x.outcomeName,
      sideBg: c.prs,
      sideColor: c.prt,
      qtyFmt: x.quantity.toLocaleString("en-CA"),
      now: x.currentPriceCents,
      value: formatPzc(x.marketValueCents),
      pl: `${x.unrealizedPnlCents >= 0 ? "+" : "−"}${formatPzc(Math.abs(x.unrealizedPnlCents))}`,
      plPct: `${pnlPct >= 0 ? "+" : "−"}${Math.abs(pnlPct).toFixed(1)}%`,
      plColor: x.unrealizedPnlCents >= 0 ? c.yes : c.no,
    };
  }

  const px = pxOrColors as Prices;
  const c = fixtureColors as Palette;
  const m = markets.find((market) => market.id === x.mid);
  const now = px[x.mid]?.[x.oi];
  if (!m || now === undefined) return null;
  const v = x.qty * now, d = x.qty * (now - x.avg), pct = ((now - x.avg) / x.avg) * 100, lab = m.o[x.oi][0];
  const side = lab === "Yes" ? [c.yess, c.yes] : lab === "No" ? [c.nos, c.no] : [c.prs, c.prt];
  return {
    ...x, title: m.title, cat: m.cat, close: dstr(m.end), side: lab, sideBg: side[0], sideColor: side[1],
    qtyFmt: fmt(x.qty), now, value: fmt(v), pl: sgn(d), plPct: `${pct >= 0 ? "+" : "−"}${Math.abs(pct).toFixed(1)}%`,
    plColor: d >= 0 ? c.yes : c.no,
  };
}

export function myRank(user: UserProfile) {
  const rp = rankProgress(user.overall), rk = RANKS[rp.i];
  return {
    rp, rk, label: rankLabel(rk), nextLabel: rankLabel(RANKS[Math.min(rp.i + 1, 8)]),
    xpText: `${user.overall} / ${rp.next} pts`, xpPct: rp.pct,
  };
}

/** Open a market, optionally with an outcome already picked in the trade ticket. */
export const openMarket = (id: string, outcome?: number) =>
  router.push({ pathname: "/market/[id]", params: outcome === undefined ? { id } : { id, outcome: String(outcome) } });

export const reviewTrade = (marketId: string, outcome: number, shares: number) =>
  router.push({ pathname: "/trade", params: { marketId, outcome: String(outcome), shares: String(shares) } });
