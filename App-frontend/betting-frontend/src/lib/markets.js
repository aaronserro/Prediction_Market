// Shared data access for markets, prices and trades.
import { useEffect, useState } from "react";

export const API_BASE =
  import.meta.env.VITE_API_URL || (import.meta.env.PROD ? "https://api.pryzm.ca" : "http://localhost:8080");

/** The categories offered as filters on the Markets page. */
export const CATEGORIES = ["SPORTS", "FINANCE", "ENTERTAINMENT", "TECHNOLOGY"];

/** Builds an Error from a failed response. The API returns
 *  { status, error, message, code }; older endpoints may return plain text. */
export async function errorFromResponse(res) {
  const text = await res.text().catch(() => "");
  let body = null;
  try { body = text ? JSON.parse(text) : null; } catch { /* plain text */ }
  const message = body && typeof body === "object"
    ? body.message || body.error
    : text;
  const err = new Error(message || `Request failed (${res.status})`);
  err.status = res.status;
  err.code = body?.code ?? null;
  return err;
}

export async function getJSON(path, opts = {}) {
  const res = await fetch(`${API_BASE}${path}`, { credentials: "include", ...opts });
  if (!res.ok) throw await errorFromResponse(res);
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

export function pageItems(data) {
  return Array.isArray(data) ? data : Array.isArray(data?.items) ? data.items : [];
}

/** Every market, in any status. The API sends them in pages, open and finished ones mixed. */
export async function fetchMarkets() {
  const byId = new Map(); // a market can repeat if the list shifts between pages
  for (let page = 0, more = true; more; page += 1) {
    const data = await getJSON(`/api/v1/markets?page=${page}&size=100`);
    pageItems(data).forEach((m) => byId.set(m.id, m));
    more = Boolean(data?.hasNext);
  }
  return [...byId.values()];
}

export const isOpenListing = (m) => m.status === "ACTIVE" || m.status === "UPCOMING";

/** Normalise a price response (int cents, decimal 0–1, or object) to an integer 0–100. */
export function toCents(raw) {
  let v = raw;
  if (v && typeof v === "object") v = v.price ?? v.currentPrice ?? v.value ?? v.pricePerShare;
  const n = Number(v);
  if (v === null || v === undefined || !Number.isFinite(n)) return null;
  return Math.round(n > 0 && n < 1 ? n * 100 : n);
}

/* ── caches so the same price/trade list isn't fetched by every card ── */
const TTL = 20_000;
const priceCache = new Map(); // marketId -> { at, promise }
const tradeCache = new Map();

function cached(cache, key, loader, force) {
  const hit = cache.get(key);
  if (!force && hit && Date.now() - hit.at < TTL) return hit.promise;
  const promise = loader();
  cache.set(key, { at: Date.now(), promise });
  return promise;
}

/** { [outcomeId]: cents } for every outcome of a market. */
export function loadPrices(market, { force = false } = {}) {
  return cached(priceCache, market.id, async () => {
    const entries = await Promise.all(
      (market.outcomes || []).map(async (o) => {
        try {
          return [o.id, toCents(await getJSON(`/api/v1/markets/${market.id}/outcomes/${o.id}/price`))];
        } catch {
          return [o.id, null];
        }
      })
    );
    return Object.fromEntries(entries.filter(([, p]) => p !== null));
  }, force);
}

/** The latest trades for a market, newest first (requires auth). Resolves to null when unavailable.
 *  The list's `total` is how many trades the market has, which can be more than were loaded. */
export function loadTrades(marketId, { force = false } = {}) {
  return cached(tradeCache, marketId, async () => {
    try {
      const page = await getJSON(`/api/v1/trades/${marketId}?size=100`);
      const items = pageItems(page);
      return Object.assign(items, { total: page?.totalElements ?? items.length });
    } catch {
      return null;
    }
  }, force);
}

const MAX_TRADE_PAGES = 10;

/** Every trade of a market (up to 1,000), always fresh. Same shape as loadTrades. */
export async function loadAllTrades(marketId) {
  const first = await loadTrades(marketId, { force: true });
  if (!first) return null;
  const byId = new Map(first.map((t) => [t.id, t]));
  try {
    for (let page = 1; byId.size < first.total && page < MAX_TRADE_PAGES; page++) {
      const next = pageItems(await getJSON(`/api/v1/trades/${marketId}?size=100&page=${page}`));
      if (!next.length) break;
      next.forEach((t) => byId.set(t.id, t));
    }
  } catch { /* keep the newer trades that did load */ }
  return Object.assign([...byId.values()], { total: first.total });
}

/** Loads prices (and optionally trades, which need a signed-in user) for a list of markets. */
export function useMarketData(markets, { trades = false } = {}) {
  const [prices, setPrices] = useState({});
  const [tradeMap, setTradeMap] = useState({});
  const key = markets.map((m) => m.id).join(",");

  useEffect(() => {
    let alive = true;
    markets.forEach((m) => {
      loadPrices(m).then((p) => alive && setPrices((s) => ({ ...s, [m.id]: p })));
      if (trades) loadTrades(m.id).then((t) => alive && setTradeMap((s) => ({ ...s, [m.id]: t })));
    });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, trades]);

  return { prices, trades: tradeMap };
}

/* ── market shape helpers ── */
const label = (o) => o?.label || "";

export function isBinary(market) {
  const outs = market?.outcomes || [];
  if (outs.length !== 2) return false;
  const names = outs.map((o) => label(o).trim().toLowerCase()).sort();
  return names[0] === "no" && names[1] === "yes";
}

const outcomeNamed = (market, name) => (market?.outcomes || []).find((o) => label(o).trim().toLowerCase() === name);

export const outcomeLabel = label;

/** Total traded, or null when it isn't known: no access to the trades, or not all of them loaded. */
export function volumeOf(trades) {
  if (!Array.isArray(trades) || trades.total > trades.length) return null;
  return trades.reduce((s, t) => s + (Number(t.totalAmount) || 0), 0);
}

/** What selling `quantity` shares pays, in cents, or null when it can't be worked out.
 *  Same LMSR formula and rounding as PricingServiceImpl.quoteSellPayout; keep them in step. */
export function sellPayout(market, outcomeId, quantity) {
  const b = Number(market?.liquidityB);
  const shares = (market?.outcomes || []).map((o) => ({ id: o.id, q: Number(o.totalOutstanding) || 0 }));
  const held = shares.find((o) => o.id === outcomeId);
  if (!(b >= 1) || !held || !Number.isInteger(quantity) || quantity < 1 || quantity > held.q) return null;
  const cost = (sold) => {
    const xs = shares.map((o) => (o.q - (o.id === outcomeId ? sold : 0)) / b);
    const max = Math.max(...xs);
    return b * (Math.log(xs.reduce((sum, x) => sum + Math.exp(x - max), 0)) + max);
  };
  return Math.max(0, Math.round((cost(0) - cost(quantity)) * 100));
}

/** Card-ready summary for a market given its price map and trades. */
export function summarize(market, prices = {}, trades) {
  const binary = isBinary(market);
  const outs = (market.outcomes || []).map((o) => ({ id: o.id, label: label(o), pct: prices[o.id] ?? null }));
  const rows = [...outs].sort((a, b) => (b.pct ?? -1) - (a.pct ?? -1)).slice(0, 3);
  return {
    binary,
    yes: binary ? prices[outcomeNamed(market, "yes").id] ?? null : null,
    no: binary ? prices[outcomeNamed(market, "no").id] ?? null : null,
    rows,
    volume: volumeOf(trades),
  };
}
