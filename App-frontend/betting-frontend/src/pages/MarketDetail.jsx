import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ErrorNote, LiveDot, Page as SitePage, Segmented, Spinner, Tabs, card } from "../components/ui.jsx";
import { newIdempotencyKey, request } from "../lib/api.js";
import { fetchMarkets, getJSON, isBinary, loadPrices, loadTrades, outcomeLabel, pageItems, summarize, useMarketData, volumeOf } from "../lib/markets.js";
import SignupGate from "../components/SignupGate.jsx";
import { AnimatedNumber } from "../components/motionComponents/AnimatedNumber.jsx";
import { Pop } from "../components/motionComponents/Pop.jsx";
import MarketChart from "../components/MarketChart.jsx";
import { RANGES as SPANS, buildHistory, changeSince, toPath, xTicks } from "../lib/history.js";
import { catLabel, fmt, fmtDate, fmtDateTime, fmtPzc, fmtShortDate, signedPzc, timeAgo } from "../lib/format.js";
import { useWallet } from "../lib/wallet.jsx";
import { useAuth } from "../auth/AuthContext.jsx";

const COLORS = ["var(--pr)", "var(--am)", "oklch(0.62 0.12 195)", "var(--mu)", "oklch(0.6 0.14 15)", "var(--bd2)"];
const RANGES = ["1D", "1W", "1M", "ALL"];
const QTYS = [10, 50, 100];
const MAX_TRADE_QUANTITY = 10_000;
const CHART_H = 260;
const NONE = [];

/* Upgraded buttons for the embedded view. */
const tint = (c, pct) => `color-mix(in oklab, ${c} ${pct}%, transparent)`;
const pressable = "transition-[transform,background-color,color,border-color,box-shadow,filter] duration-150 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-sf disabled:opacity-40 disabled:cursor-not-allowed disabled:active:scale-100";

/** Maps backend trade errors to user-facing text. */
function tradeErrorMessage(err) {
  const msg = err.message || "";
  if (err.code === "INSUFFICIENT_FUNDS" || /insufficient (balance|funds)/i.test(msg)) {
    return "Insufficient balance. Please add funds to your wallet.";
  }
  if (/no open position|already closed|outstanding=0/i.test(msg)) {
    return "You don't own any shares of this outcome to sell.";
  }
  if (/cannot sell more than (held|outstanding)/i.test(msg)) {
    return "You don't have enough shares to sell. Please check your portfolio.";
  }
  if (/not active for trading/i.test(msg)) {
    return "This market is no longer open for trading.";
  }
  return msg || `Trade failed (${err.status ?? "network error"})`;
}

async function postTrade(side, body, idempotencyKey) {
  try {
    return await request(`/api/v1/trades/${side}`, {
      method: "POST",
      headers: { "Idempotency-Key": idempotencyKey },
      body,
    });
  } catch (err) {
    err.message = tradeErrorMessage(err);
    throw err;
  }
}

/** The price now, and a chart of past trades once there are some. */
function PriceChart({ outcomes, history, range, setRange, binary, weekChange }) {
  const lead = outcomes.find((o) => o.isYes) || outcomes[0];
  const lines = binary
    ? [{ id: lead?.id, color: "var(--pr)" }]
    : [...outcomes].sort((a, b) => (b.p ?? 0) - (a.p ?? 0)).slice(0, 4).map((o) => ({ id: o.id, color: o.color }));
  const legend = [...outcomes].filter((o) => o.p !== null).sort((a, b) => b.p - a.p).slice(0, 4);
  const traded = lines.some((ln) => history.series[ln.id]?.some((v) => v !== null));
  if (!traded && (binary ? lead.p === null : !legend.length)) return null;

  return (
    <div className={`${card} px-[22px] py-5`}>
      <div className="flex flex-wrap items-start justify-between gap-3.5">
        {binary ? (
          <div className="flex items-baseline gap-2.5">
            {lead.p !== null && <><span className="font-mono text-4xl font-semibold tracking-[-0.05em] text-pr leading-none"><AnimatedNumber quick>{lead.p}%</AnimatedNumber></span>
            <span className="text-[14px] text-mu">chance</span></>}
            {!!weekChange && (
              <span className={`font-mono text-[13px] font-medium ${weekChange > 0 ? "text-yes" : "text-no"}`}>
                {weekChange > 0 ? "▲" : "▼"} <AnimatedNumber>{Math.abs(weekChange)}</AnimatedNumber> past week
              </span>
            )}
          </div>
        ) : (
          <div className="flex flex-wrap gap-x-[18px] gap-y-2">
            {legend.map((o) => (
              <span key={o.id} className="flex items-center gap-[7px] text-[13.5px] text-tx2">
                <span className="w-[9px] h-[9px] rounded-none" style={{ background: o.color }} />
                {o.label} <span className="font-mono font-semibold text-tx"><AnimatedNumber quick>{o.p}%</AnimatedNumber></span>
              </span>
            ))}
          </div>
        )}
        {traded && <Segmented options={RANGES} value={range} onChange={setRange} mono />}
      </div>

      {traded && <>
      <div className="relative mt-[18px] pr-10" style={{ height: CHART_H }}>
        <div className="absolute inset-0 flex flex-col justify-between font-mono text-[11px] text-mu">
          {["100%", "75%", "50%", "25%", "0%"].map((l) => (
            <div key={l} className="flex items-center gap-2">
              <div className="flex-1 border-t border-dashed border-bd" />
              <span className="w-8">{l}</span>
            </div>
          ))}
        </div>
        <svg viewBox={`0 0 600 ${CHART_H}`} preserveAspectRatio="none" className="absolute top-0 left-0 h-full overflow-visible" style={{ width: "calc(100% - 40px)" }}>
          {lines.map((ln) => (
            <path
              key={ln.id}
              d={toPath(history.series[ln.id] || [], CHART_H)}
              style={{ fill: "none", stroke: ln.color, strokeWidth: 2.25, vectorEffect: "non-scaling-stroke", strokeLinejoin: "round" }}
            />
          ))}
        </svg>
      </div>
      <div className="flex justify-between mt-2 pr-10 font-mono text-[11px] text-mu">
        {xTicks(history.start, history.end, range).map((t, i) => <span key={i}>{t}</span>)}
      </div>
      </>}
    </div>
  );
}

function ConfirmModal({ market, outcome, action, qty, setQty, held, error, onCancel, onConfirm, busy }) {
  const isBuy = action === "BUY";
  const [quote, setQuote] = useState(null);
  const maxSellQuantity = Math.min(Math.floor(held), MAX_TRADE_QUANTITY);
  // Sells are limited by both shares held and the backend's per-trade maximum.
  const qtys = isBuy ? QTYS : [...new Set([...QTYS.filter((n) => n < maxSellQuantity), maxSellQuantity])];
  const invalidQuantity = !Number.isInteger(qty) || qty < 1 || qty > MAX_TRADE_QUANTITY;
  const overHeld = !isBuy && qty > held;

  useEffect(() => {
    if (!isBuy) { setQuote(null); return; }
    if (!Number.isInteger(qty) || qty < 1 || qty > MAX_TRADE_QUANTITY) {
      setQuote(null);
      return;
    }
    let alive = true;
    setQuote(null);
    getJSON(`/api/v1/markets/${market.id}/outcomes/${outcome.id}/quote?quantity=${qty}`)
      .then((q) => alive && setQuote(q == null ? null : Number(q)))
      .catch(() => {});
    return () => { alive = false; };
  }, [isBuy, market.id, outcome.id, qty]);

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onCancel();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel]);

  const liquidityB = Number(market.liquidityB) || 0;
  const lmsrOutcomes = (market.outcomes || []).map((o) => {
    const current = Number(o.totalOutstanding) || 0;
    const projected = o.id === outcome.id
      ? current + (isBuy ? qty : -qty)
      : current;
    return {
      id: o.id,
      label: outcomeLabel(o),
      current,
      projected: Math.max(0, projected),
    };
  });
  const averageLmsrPrice = isBuy && Number.isFinite(quote) && qty > 0
    ? quote / qty
    : null;

  return (
    <div
      onClick={onCancel}
      className="fixed inset-0 z-[60] flex items-center justify-center p-4"
      style={{ background: "rgba(10,8,20,.55)", backdropFilter: "blur(4px)" }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        className="w-full max-w-[420px] bg-sf border border-bd rounded-none overflow-hidden"
        style={{ boxShadow: "0 24px 64px rgba(0,0,0,.3)" }}
      >
        <div className="px-[22px] pt-[22px]">
          <div className="text-[13px] text-mu mb-1 truncate">{market.title}</div>
          <h3 className="m-0 mb-[18px] text-[21px] font-[750] tracking-[-0.025em]">
            Confirm {isBuy ? "Buy" : "Sell"} · <span style={{ color: outcome.color }}>{outcome.label}</span>
          </h3>
          <div className="text-[12.5px] text-mu font-medium mb-2">Shares to {isBuy ? "buy" : "sell"}</div>
          <div className="grid gap-2 mb-[18px]" style={{ gridTemplateColumns: `repeat(${qtys.length}, minmax(0, 1fr))` }}>
            {qtys.map((n) => {
              const on = n === qty;
              const all = !isBuy && n === held;
              return (
                <button
                  key={n}
                  onClick={() => setQty(n)}
                  className={`h-16 rounded-xl border-[1.5px] cursor-pointer flex flex-col items-center justify-center gap-0.5 transition-colors ${
                    on ? "bg-prs border-pr text-prt" : "bg-sf border-bd text-tx2 hover:border-bd2"
                  }`}
                >
                  <span className="font-mono text-xl font-semibold tracking-[-0.03em]">{n}</span>
                  <span className="text-[11px]">{all && held <= MAX_TRADE_QUANTITY ? "all shares" : "shares"}</span>
                </button>
              );
            })}
          </div>
          <div className="mb-[18px]">
            <label htmlFor="trade-quantity" className="block text-[12.5px] text-mu font-medium mb-2">Custom quantity</label>
            <input
              id="trade-quantity"
              type="number"
              min="1"
              max={isBuy ? MAX_TRADE_QUANTITY : Math.min(held, MAX_TRADE_QUANTITY)}
              step="1"
              value={qty}
              onChange={(e) => setQty(e.target.value === "" ? 0 : Number(e.target.value))}
              className="h-[46px] w-full rounded-xl border border-bd2 bg-sf px-3.5 font-mono text-[16px] text-tx outline-none focus:border-pr"
            />
            {invalidQuantity ? (
              <div className="mt-1.5 text-[12px] text-no">Enter a whole number from 1 to {MAX_TRADE_QUANTITY.toLocaleString()}.</div>
            ) : overHeld ? (
              <div className="mt-1.5 text-[12px] text-no">You can sell at most {fmt(held)} shares.</div>
            ) : null}
          </div>
          <div className="flex flex-col gap-2.5 px-4 py-3.5 rounded-xl bg-sf2 text-[14px]">
            <div className="flex justify-between"><span className="text-mu">Action</span><span className={`font-semibold ${isBuy ? "text-yes" : "text-amt"}`}>{action}</span></div>
            <div className="flex justify-between gap-4"><span className="text-mu">Outcome</span><span className="font-semibold truncate">{outcome.label}</span></div>
            <div className="flex justify-between"><span className="text-mu">Current price</span><span className="font-mono">{fmtPzc(outcome.p)} PZC / share</span></div>
            <div className="pt-2.5 mt-0.5 border-t border-bd">
              {liquidityB > 0 && <div className="flex justify-between mb-2">
                <span className="text-mu">Liquidity (b)</span>
                <span className="font-mono font-semibold">{liquidityB}</span>
              </div>}
              <div className="text-[12px] text-mu mb-1">Outstanding shares</div>
              <div className="flex flex-col gap-1.5">
                {lmsrOutcomes.map((o) => (
                  <div key={o.id} className="flex justify-between gap-3">
                    <span className="text-mu truncate">{o.label}</span>
                    <span className="font-mono">{fmt(o.current)} → {fmt(o.projected)}</span>
                  </div>
                ))}
              </div>
            </div>
            {quote !== null && (
              <>
                <div className="flex justify-between gap-4">
                  <span className="text-mu">Average price</span>
                  <span className="font-mono">{fmtPzc(averageLmsrPrice)} PZC / share</span>
                </div>
                <div className="flex justify-between pt-2.5 border-t border-bd">
                  <span className="font-semibold">Total cost</span>
                  <span className="font-mono text-[17px] font-semibold text-amt">{fmtPzc(quote)} PZC</span>
                </div>
              </>
            )}
            {!isBuy && (
              <div className="flex justify-between gap-4">
                <span className="text-mu">You hold</span>
                <span className={`font-mono ${overHeld ? "text-no font-semibold" : ""}`}>{fmt(held)} shares</span>
              </div>
            )}
          </div>
          {error && <div className="mt-3 rounded-xl px-4 py-3 text-[13.5px] bg-nos text-no">{error}</div>}
        </div>
        <div className="grid grid-cols-[1fr_1.4fr] gap-2 px-[22px] pt-[18px] pb-[22px]">
          <button onClick={onCancel} className="h-[46px] rounded-none border border-bd2 bg-sf text-tx2 text-[14.5px] font-[550] cursor-pointer hover:bg-sf2">
            Cancel
          </button>
          <button
            onClick={onConfirm}
            disabled={busy || overHeld || invalidQuantity}
            className="h-[46px] border-0 rounded-none bg-act enabled:hover:bg-acth text-onact text-[14.5px] font-semibold cursor-pointer disabled:opacity-60"
          >
            {busy ? "Placing…" : `Confirm ${isBuy ? "Buy" : "Sell"}`}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Same layout as Page, without the site footer: for showing this page inside another page. */
function EmbeddedShell({ children, className = "" }) {
  return <div className={`max-w-page mx-auto px-6 pt-9 pb-10 ${className}`}>{children}</div>;
}

/**
 * @param embedded  render inside another page (/storm-test/:marketId). Off by default.
 *                  When on: no site footer, no Share or related markets, rules
 *                  and activity sit in the side column, and the chart and
 *                  trade buttons use the upgraded MarketChart and button styles.
 *                  Switching markets keeps the current one on screen until the next loads.
 * @param reduced   with embedded: skip the chart's draw-in animation.
 */
export default function MarketDetail({ embedded = false, basePath = "/markets", reduced = false }) {
  const Page = embedded ? EmbeddedShell : SitePage;
  const { marketId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { balance, refresh: refreshWallet } = useWallet();

  const [market, setMarket] = useState(null);
  const [prices, setPrices] = useState({});
  const [trades, setTrades] = useState(null);
  const [positions, setPositions] = useState([]);
  const [allMarkets, setAllMarkets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [range, setRange] = useState("1M");
  const [sel, setSel] = useState(0);
  const [tab, setTab] = useState("rules");
  const [modal, setModal] = useState(null); // { outcomeIndex, action }
  const [qty, setQty] = useState(10);
  const [busy, setBusy] = useState(false);
  const [tradeError, setTradeError] = useState("");
  const tradeIntentRef = useRef(null);
  const [toast, setToast] = useState(null); // { kind, text }
  const [shared, setShared] = useState(false);
  const [gate, setGate] = useState(null);

  const canTrade = Boolean(user);

  const loadPositions = useCallback(
    () => getJSON("/api/v1/positions/me?size=100").then((d) => setPositions(pageItems(d))).catch(() => {}),
    []
  );

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError("");
    if (!embedded) setSel(0);
    getJSON(`/api/v1/markets/${marketId}`)
      .then(async (m) => {
        // Trades and positions are only available when signed in.
        const [p, t] = await Promise.all([loadPrices(m, { force: true }), user ? loadTrades(m.id, { force: true }) : null]);
        if (!alive) return;
        setMarket(m);
        setPrices(p);
        setTrades(t);
        fetchMarkets().then((d) => alive && setAllMarkets(d)).catch(() => {});
        if (user) loadPositions();
      })
      .catch((e) => alive && setError(e.message || "Failed to load market"))
      .finally(() => {
        if (!alive) return;
        setLoading(false);
        if (embedded) setSel(0);
      });
    return () => { alive = false; };
  }, [marketId, loadPositions, user, embedded]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  const binary = market ? isBinary(market) : false;

  const outcomes = useMemo(() => {
    if (!market) return [];
    return (market.outcomes || []).map((o, i) => {
      const lbl = outcomeLabel(o);
      const isYes = lbl.trim().toLowerCase() === "yes";
      const p = prices[o.id] ?? null;
      const own = (trades || []).filter((t) => t.outcomeId === o.id);
      return {
        id: o.id,
        label: lbl,
        isYes,
        p,
        totalOutstanding: Number(o.totalOutstanding) || 0,
        vol: volumeOf(trades) === null ? null : volumeOf(own),
        color: binary ? (isYes ? "var(--yes)" : "var(--no)") : COLORS[i % COLORS.length],
      };
    });
  }, [market, prices, trades, binary]);

  const history = useMemo(() => (market ? buildHistory(market, trades, prices, range) : null), [market, trades, prices, range]);
  const weekChange = useMemo(() => {
    const yes = binary ? outcomes.find((o) => o.isYes) : null;
    return yes ? changeSince(trades, yes.id, yes.p, SPANS["1W"]) : null;
  }, [binary, outcomes, trades]);

  const related = useMemo(
    () =>
      allMarkets
        .filter((m) => m.id !== market?.id && m.category === market?.category && m.status === "ACTIVE")
        .slice(0, 3),
    [allMarkets, market]
  );
  const { prices: relatedPrices } = useMarketData(embedded ? NONE : related);

  // Embedded: keep showing the previous market while the next one loads.
  if (loading && !(embedded && market)) return <Page><Spinner /></Page>;

  if (error || !market) {
    return (
      <Page>
        <button onClick={() => navigate("/markets")} className="text-[13px] text-mu hover:text-tx bg-transparent border-0 cursor-pointer p-0 mb-5">
          ← Back to markets
        </button>
        <ErrorNote>{error || "Market not found"}</ErrorNote>
      </Page>
    );
  }

  const isActive = market.status === "ACTIVE";
  const isResolved = market.status === "RESOLVED";
  const winner = isResolved ? outcomes.find((o) => o.id === market.winningOutcomeId) : null;
  const selected = outcomes[Math.min(sel, outcomes.length - 1)];
  const positionFor = (outcomeId) => positions.find((p) => p.marketId === market.id && p.outcomeId === outcomeId);
  const heldOf = (outcomeId) => Number(positionFor(outcomeId)?.quantity) || 0;
  const holding = selected ? positionFor(selected.id) : undefined;
  const heldSelected = selected ? heldOf(selected.id) : 0;
  const volume = volumeOf(trades);
  const activity = [...(trades || [])].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, 20);

  const open = (outcomeIndex, action) => {
    const o = outcomes[outcomeIndex];
    if (!isActive || prices[o?.id] === undefined) return;
    if (!user) {
      setSel(outcomeIndex);
      setGate({ market, outcome: { label: o.label, price: action === "BUY" ? o.p : null }, side: action });
      return;
    }
    const held = heldOf(o.id);
    if (action === "SELL" && held <= 0) return;
    tradeIntentRef.current = null;
    setTradeError("");
    setSel(outcomeIndex);
    setQty(action === "SELL" ? Math.min(QTYS[0], held, MAX_TRADE_QUANTITY) : QTYS[0]);
    setModal({ outcomeIndex, action });
  };

  const changeTradeQuantity = (nextQuantity) => {
    tradeIntentRef.current = null;
    setTradeError("");
    setQty(nextQuantity);
  };

  const closeTradeModal = () => {
    tradeIntentRef.current = null;
    setTradeError("");
    setModal(null);
  };

  const confirm = async () => {
    const o = outcomes[modal.outcomeIndex];
    const isBuy = modal.action === "BUY";
    const held = heldOf(o.id);
    if (!Number.isInteger(qty) || qty < 1 || qty > MAX_TRADE_QUANTITY || (!isBuy && qty > held)) {
      setTradeError(`Quantity must be between 1 and ${MAX_TRADE_QUANTITY.toLocaleString()} and cannot exceed your holdings.`);
      return;
    }
    const side = isBuy ? "buy" : "sell";
    const signature = `${side}:${market.id}:${o.id}:${qty}`;
    if (tradeIntentRef.current?.signature !== signature) {
      tradeIntentRef.current = { signature, key: newIdempotencyKey() };
    }
    setBusy(true);
    setTradeError("");
    try {
      const res = await postTrade(
        side,
        { marketId: market.id, outcomeId: o.id, quantity: qty },
        tradeIntentRef.current.key
      );
      setToast({ kind: "ok", text: `${isBuy ? "Bought" : "Sold"} ${res.quantity} shares of ${o.label} at ${fmtPzc(res.pricePerShare)} PZC` });
      tradeIntentRef.current = null;
      setModal(null);
      const [p, t] = await Promise.all([loadPrices(market, { force: true }), loadTrades(market.id, { force: true })]);
      setPrices(p);
      setTrades(t);
      loadPositions();
      refreshWallet();
    } catch (e) {
      // Keep the modal and idempotency key so an exact retry cannot duplicate the trade.
      setTradeError(e.message || "Trade failed");
    } finally {
      setBusy(false);
    }
  };

  const share = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) await navigator.share({ title: market.title, url });
      else {
        await navigator.clipboard.writeText(url);
        setShared(true);
        setTimeout(() => setShared(false), 2000);
      }
    } catch { /* dismissed */ }
  };

  // Rules and activity: under the outcomes normally, in the side column when embedded.
  const infoTabs = (
          <Pop delay={0.4} className={`${card} overflow-hidden`}>
            <Tabs
              value={tab}
              onChange={setTab}
              tabs={[
                { value: "rules", label: "Rules" },
                { value: "activity", label: "Activity", count: trades ? trades.total : "" },
              ]}
            />
            {tab === "rules" && (
              <div className="px-[22px] py-5 flex flex-col gap-[18px]">
                {market.description && <p className="m-0 text-[14.5px] leading-[1.65] text-tx2">{market.description}</p>}
                <div className="grid gap-3.5 p-4 rounded-xl bg-sf2 grid-cols-[repeat(auto-fit,minmax(160px,1fr))]">
                  {market.endDate && <div><div className="text-xs text-mu mb-[3px]">Closes</div><div className="text-[14px] font-[550]">{fmtDateTime(market.endDate)}</div></div>}
                  {market.createdAt && <div><div className="text-xs text-mu mb-[3px]">Created</div><div className="text-[14px] font-[550]">{fmtDate(market.createdAt)}</div></div>}
                  <div><div className="text-xs text-mu mb-[3px]">Outcomes</div><div className="text-[14px] font-[550]"><AnimatedNumber>{outcomes.length}</AnimatedNumber></div></div>
                  {market.resolutionSource && <div><div className="text-xs text-mu mb-[3px]">Resolution source</div><div className="text-[14px] font-[550]">{market.resolutionSource}</div></div>}
                </div>
              </div>
            )}
            {tab === "activity" && (
              <div className="px-[22px] pt-1.5 pb-2.5">
                {trades === null ? (
                  <div className="py-8 text-center text-[14px] text-mu">{user ? "Trades couldn’t be loaded." : "Sign in to see recent trades."}</div>
                ) : activity.length === 0 ? (
                  <div className="py-8 text-center text-[14px] text-mu">No trades yet. Be the first.</div>
                ) : (
                  activity.map((a) => {
                    const buy = a.side === "BUY";
                    return (
                      <div key={a.id} className="flex items-center gap-3 py-[11px] border-b border-bd last:border-b-0 text-[14px]">
                        <div className="w-7 h-7 rounded-full bg-sf2 text-tx2 flex items-center justify-center text-xs font-semibold flex-none">
                          {(a.user || "").charAt(0).toUpperCase()}
                        </div>
                        <span className="flex-1 min-w-0">
                          <span className="font-semibold">{a.user === user?.username ? "You" : a.user}</span>{" "}
                          <span className={`font-[550] ${buy ? "text-yes" : "text-no"}`}>{buy ? "bought" : "sold"}</span>{" "}
                          <span className="font-mono"><AnimatedNumber>{a.quantity}</AnimatedNumber></span> {a.outcomeName} at <span className="font-mono"><AnimatedNumber>{fmtPzc(a.pricePerShare)}</AnimatedNumber> PZC</span>
                        </span>
                        <span className="text-[12.5px] text-mu flex-none">{timeAgo(a.createdAt)}</span>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </Pop>
  );

  const ghostBtn = "h-9 px-3.5 rounded-none border border-bd bg-sf text-tx2 text-[13.5px] font-medium cursor-pointer hover:bg-sf2";
  const rowCols = "grid-cols-[minmax(0,1fr)_64px] sm:grid-cols-[minmax(0,1fr)_80px_230px]";

  return (
    <Page className="!pt-6">
      <Pop className="flex items-center gap-2 text-[13px] text-mu mb-[18px]">
        <Link to="/markets" className="text-mu hover:text-tx">Markets</Link>
        <span>/</span>
        <span className="text-tx2">{catLabel(market.category)}</span>
      </Pop>

      <Pop className="flex flex-wrap items-start justify-between gap-4 mb-6">
        <div className="flex-[1_1_520px] min-w-0">
          <h1 className="m-0 mb-3 text-[clamp(24px,3vw,30px)] font-[750] tracking-[-0.035em] leading-[1.2]">{market.title}</h1>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px] text-mu">
            <span className="px-[9px] py-[3px] rounded-md bg-prs text-prt font-semibold">{catLabel(market.category)}</span>
            {isActive ? (
              <span className="flex items-center gap-1.5 text-yes font-semibold"><LiveDot />LIVE</span>
            ) : (
              <span className={`px-[9px] py-[3px] rounded-md font-semibold ${isResolved ? "bg-prs text-prt" : "bg-ams text-amt"}`}>
                {isResolved ? "RESOLVED" : market.status === "UPCOMING" ? "UPCOMING" : "CLOSED"}
              </span>
            )}
            {volume !== null && <span><span className="font-mono text-tx2"><AnimatedNumber>{fmtPzc(volume)}</AnimatedNumber></span> PZC vol</span>}
            {market.endDate && <span>Closes {fmtDate(market.endDate)}</span>}
          </div>
        </div>
        {!embedded && <div className="flex gap-2">
          <button onClick={share} className={ghostBtn}>{shared ? "Link copied" : "Share"}</button>
        </div>}
      </Pop>

      <div className="flex flex-wrap gap-5 items-start">
        {/* ── left column ── */}
        <div className="flex-[2_1_620px] min-w-0 flex flex-col gap-4">
          <Pop delay={0.1}>
          {embedded ? (
            <MarketChart outcomes={outcomes} history={history} range={range} setRange={setRange} binary={binary} weekChange={weekChange}
              drawKey={market.id} reduced={reduced} />
          ) : (
            <PriceChart outcomes={outcomes} history={history} range={range} setRange={setRange} binary={binary} weekChange={weekChange} />
          )}
          </Pop>

          {outcomes.length > 0 ? (
            <Pop delay={0.3} className={`${card} overflow-hidden`}>
              <div className={`grid ${rowCols} gap-3.5 px-[22px] py-3 border-b border-bd bg-sf2 text-xs text-mu font-medium`}>
                <span>Outcome</span><span className="text-right">{outcomes.some((o) => o.p !== null) && "Chance"}</span><span className="hidden sm:block" />
              </div>
              {outcomes.map((o, i) => {
                const on = i === sel;
                const disabled = !isActive || o.p === null;
                const noShares = canTrade && heldOf(o.id) <= 0;
                return (
                  <div
                    key={o.id}
                    onClick={() => setSel(i)}
                    className={`grid ${rowCols} gap-3.5 items-center px-[22px] py-3.5 border-b border-bd last:border-b-0 cursor-pointer transition-colors ${on ? "bg-sf2" : "hover:bg-sf2"}`}
                    style={{ boxShadow: on ? "inset 3px 0 0 var(--pr)" : "none" }}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-2.5 h-2.5 rounded-none flex-none" style={{ background: o.color }} />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-[15px] font-semibold truncate">{o.label}</span>
                          {winner?.id === o.id && (
                            <span className="px-[7px] py-px rounded-none bg-yess text-yes text-[11.5px] font-semibold flex-none">Winner</span>
                          )}
                        </div>
                        {o.vol !== null && <div className="text-xs text-mu mt-0.5"><span className="font-mono"><AnimatedNumber>{fmtPzc(o.vol)}</AnimatedNumber></span> PZC vol</div>}
                      </div>
                    </div>
                    <div className="text-right font-mono text-[18px] font-semibold tracking-[-0.03em]">{o.p !== null && <AnimatedNumber quick>{o.p}%</AnimatedNumber>}</div>
                    <div className="col-span-2 sm:col-span-1 grid grid-cols-2 gap-2">
                      {embedded ? (
                        <button
                          disabled={disabled}
                          onClick={(e) => { e.stopPropagation(); open(i, "BUY"); }}
                          className={`group h-11 flex items-center justify-between px-3.5 rounded-xl border text-[14px] font-semibold cursor-pointer text-yes bg-yess enabled:hover:bg-yes enabled:hover:text-white focus-visible:ring-yes ${pressable}`}
                          style={{ borderColor: tint("var(--yes)", 30) }}
                        >
                          <span>Buy {binary ? o.label : ""}</span>
                          {o.p !== null && <span className="font-mono px-1.5 py-px rounded-md text-[13px]" style={{ background: tint("var(--yes)", 16) }}><AnimatedNumber quick>{o.p}</AnimatedNumber></span>}
                        </button>
                      ) : (
                      <button
                        disabled={disabled}
                        onClick={(e) => { e.stopPropagation(); open(i, "BUY"); }}
                        className="h-10 border-0 rounded-none bg-yess text-yes text-[14px] font-semibold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        Buy {o.p !== null && <span className="font-mono"><AnimatedNumber quick>{o.p}</AnimatedNumber></span>}
                      </button>
                      )}
                      {embedded ? (
                        <button
                          disabled={disabled || noShares}
                          title={noShares && !disabled ? "You don't hold shares of this outcome" : undefined}
                          onClick={(e) => { e.stopPropagation(); open(i, "SELL"); }}
                          className={`h-11 flex items-center justify-between px-3.5 rounded-xl border text-[14px] font-semibold cursor-pointer text-no bg-nos enabled:hover:bg-no enabled:hover:text-white focus-visible:ring-no ${pressable}`}
                          style={{ borderColor: tint("var(--no)", 30) }}
                        >
                          <span>Sell</span>
                        </button>
                      ) : (
                      <button
                        disabled={disabled || noShares}
                        title={noShares && !disabled ? "You don't hold shares of this outcome" : undefined}
                        onClick={(e) => { e.stopPropagation(); open(i, "SELL"); }}
                        className="h-10 border-0 rounded-none bg-nos text-no text-[14px] font-semibold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        Sell
                      </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </Pop>
          ) : (
            <Pop delay={0.3} className={`${card} p-10 text-center text-[14px] text-mu`}>This market has no outcomes configured yet.</Pop>
          )}

          {!embedded && infoTabs}
        </div>

        {/* ── right column ── */}
        <aside className={`flex-[1_1_300px] min-w-0 flex flex-col gap-4 ${embedded ? "" : "sticky top-20"}`}>
          {selected && (
            <Pop delay={0.2} className="bg-sf border border-bd rounded-2xl shadow-trade p-5">
              <div className="text-[13px] text-mu mb-1">Trade</div>
              <div className="flex items-center gap-[9px] text-[18px] font-[620] tracking-[-0.02em] mb-4 min-w-0">
                <span className="w-2.5 h-2.5 rounded-none flex-none" style={{ background: selected.color }} />
                <span className="truncate">{selected.label}</span>
              </div>
              {selected.p !== null && <div className="p-3 mb-4 rounded-none bg-sf2">
                <div className="text-xs text-mu">Current price</div>
                <div className="font-mono text-[22px] font-semibold tracking-[-0.04em] mt-0.5"><AnimatedNumber quick>{selected.p}</AnimatedNumber></div>
              </div>}
              {isActive ? (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => open(sel, "BUY")}
                    disabled={selected.p === null}
                    className={embedded
                      ? `h-12 border-0 bg-act text-onact text-[15px] font-[650] cursor-pointer enabled:hover:bg-acth disabled:opacity-40 ${pressable}`
                      : "h-[46px] border-0 rounded-none bg-act enabled:hover:bg-acth text-onact text-[15px] font-semibold cursor-pointer disabled:opacity-40"}
                  >
                    Buy
                  </button>
                  <button
                    onClick={() => open(sel, "SELL")}
                    disabled={selected.p === null || (canTrade && heldSelected <= 0)}
                    title={canTrade && heldSelected <= 0 ? "You don't hold shares of this outcome" : undefined}
                    className={embedded
                      ? `h-12 rounded-xl border border-bd2 bg-sf2 enabled:hover:bg-sf enabled:hover:border-tx2 text-tx text-[15px] font-semibold cursor-pointer focus-visible:ring-bd2 ${pressable}`
                      : "h-[46px] rounded-none border border-bd2 bg-sf enabled:hover:bg-sf2 text-tx text-[15px] font-semibold cursor-pointer disabled:opacity-40"}
                  >
                    Sell
                  </button>
                </div>
              ) : isResolved ? (
                <div className="px-3.5 py-3 rounded-none bg-yess text-yes text-[13.5px] font-[550]">
                  Market resolved{winner ? ` · Winner: ${winner.label}` : ""}.
                </div>
              ) : (
                <div className="px-3.5 py-3 rounded-none bg-ams text-amt text-[13.5px] font-[550]">
                  {market.status === "UPCOMING"
                    ? market.startDate ? `Trading opens ${fmtShortDate(market.startDate)}.` : "Trading hasn’t opened yet."
                    : "Trading is closed. This market is awaiting resolution."}
                </div>
              )}
              {(!canTrade || holding || balance !== null) && <div className="flex flex-col gap-[9px] mt-4 pt-4 border-t border-bd text-[13.5px]">
                {holding && <div className="flex justify-between gap-3">
                  <span className="text-mu">Your position</span>
                  <span className="font-mono text-right">
                    <AnimatedNumber>{heldSelected > 0
                      ? `${fmt(heldSelected)} shares · avg ${fmtPzc(holding.avgBuyPriceCents)} PZC`
                      : `Closed · realized ${signedPzc(holding.realizedPnlCents)} PZC`}</AnimatedNumber>
                  </span>
                </div>}
                {canTrade ? balance !== null && (
                  <div className="flex justify-between gap-3"><span className="text-mu">Available</span><span className="font-mono"><AnimatedNumber>{`${fmtPzc(balance)} PZC`}</AnimatedNumber></span></div>
                ) : (
                  <div className="text-mu">
                    New account registration is paused. <Link to="/login" className="text-pr hover:text-prh font-medium">Log in</Link> to trade with free PZC.
                  </div>
                )}
              </div>}
            </Pop>
          )}

          {toast && (
            <div className={`px-4 py-[13px] rounded-xl text-[13.5px] font-[550] ${toast.kind === "ok" ? "bg-yess text-yes" : "bg-nos text-no"}`}>
              {toast.text}
              {toast.kind === "err" && /add funds/i.test(toast.text) && (
                <Link to="/wallet" className="ml-1.5 underline text-no">Go to wallet</Link>
              )}
            </div>
          )}

          {embedded && infoTabs}

          {!embedded && related.length > 0 && (
            <Pop delay={0.4} className={`${card} overflow-hidden`}>
              <div className="px-[18px] py-3.5 text-[14px] font-semibold border-b border-bd">Related markets</div>
              {related.map((r) => {
                const s = summarize(r, relatedPrices[r.id]);
                const p = s.binary ? s.yes : s.rows[0]?.pct;
                return (
                  <Link
                    key={r.id}
                    to={`${basePath}/${r.id}`}
                    className="flex items-center gap-3 px-[18px] py-3 border-b border-bd last:border-b-0 text-tx text-[13.5px] hover:bg-sf2"
                  >
                    <span className="flex-1 min-w-0 leading-[1.35]">{r.title}</span>
                    {p != null && <span className="font-mono text-[14px] font-semibold"><AnimatedNumber quick>{p}%</AnimatedNumber></span>}
                  </Link>
                );
              })}
            </Pop>
          )}
        </aside>
      </div>

      {modal && outcomes[modal.outcomeIndex] && (
        <ConfirmModal
          market={market}
          outcome={outcomes[modal.outcomeIndex]}
          action={modal.action}
          qty={qty}
          setQty={changeTradeQuantity}
          held={heldOf(outcomes[modal.outcomeIndex].id)}
          error={tradeError}
          busy={busy}
          onCancel={() => !busy && closeTradeModal()}
          onConfirm={confirm}
        />
      )}
      <SignupGate intent={gate} onClose={() => setGate(null)} />
    </Page>
  );
}
