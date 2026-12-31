import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.jsx";
import { useWallet, userIdOf } from "../lib/wallet.jsx";
import { request } from "../lib/api.js";
import { getJSON, pageItems } from "../lib/markets.js";
import { fmtPzc, fmtShares, fmtDate, fmtDateTime, toDate } from "../lib/format.js";
import { Coin, ErrorNote, Page, PageHeader, card } from "../components/ui.jsx";
import { Pop } from "../components/motionComponents/Pop.jsx";

// Users enter PZC major units; the API stores integer cents.
const PRESETS = [10, 50, 100, 500];
const REASONS = ["Account top-up", "Tournament entry", "Promotional credit", "Referral reward", "Other"];
const TX_TYPES = ["Trades", "Payouts", "Funding"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const RECENT = [{ days: 30, label: "30 days" }, { days: 14, label: "2 weeks" }];
const NO_FILTERS = { type: "", month: "", year: "", days: 0, q: "" };
const TX_ROWS = 25; // rows shown before "Show more"

/** One CSV cell. Text a spreadsheet could run as a formula is kept as text. */
const csvCell = (v) => {
  const text = typeof v === "string" && /^[=+\-@\t\r]/.test(v) ? `'${v}` : String(v);
  return `"${text.replace(/"/g, '""')}"`;
};

function downloadCsv(rows) {
  const pzc = (cents) => (cents / 100).toFixed(2);
  const lines = [
    ["Date", "Description", "Type", "Withdrawals (PZC)", "Deposits (PZC)", "Balance (PZC)"],
    ...rows.map((x) => [
      toDate(x.date).toISOString(), x.desc, x.type,
      x.amt < 0 ? pzc(-x.amt) : "", x.amt > 0 ? pzc(x.amt) : "", pzc(Number(x.balance) || 0),
    ]),
  ];
  const url = URL.createObjectURL(new Blob([lines.map((l) => l.map(csvCell).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "pryzm-transactions.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const marketIdOf = (refId) => /market=([0-9a-f-]{36})/i.exec(refId)?.[1] ?? /^MARKET_SETTLEMENT:([0-9a-f-]{36})/i.exec(refId)?.[1];

/** Turns a ledger entry into a display row, using its refId to tell trades, payouts and funding apart. */
function describeTx(tx, titles) {
  const ref = tx.refId || "";
  const amt = (tx.type === "DEBIT" ? -1 : 1) * (Number(tx.amountCents) || 0);
  const title = titles[marketIdOf(ref)];
  const on = (what) => (title ? `${what} · ${title}` : what);
  const qty = /qty=(\d+)/.exec(ref)?.[1];
  const base = { id: tx.transactionId, date: tx.createdAt, amt, balance: tx.balanceAfterCents };

  if (ref.startsWith("BUY:")) return { ...base, type: "Trades", desc: on(`Bought ${qty ? fmtShares(qty) : "shares"}`) };
  if (ref.startsWith("SELL:")) return { ...base, type: "Trades", desc: on(`Sold ${qty ? fmtShares(qty) : "shares"}`) };
  if (ref.startsWith("MARKET_SETTLEMENT:")) return { ...base, type: "Payouts", desc: on("Payout") };
  if (ref.startsWith("FUND_REQUEST:")) return { ...base, type: "Funding", desc: `Fund request #${ref.slice("FUND_REQUEST:".length)}` };
  if (ref === "SIGNUP_BONUS") return { ...base, type: "Funding", desc: "Signup bonus" };
  return { ...base, type: "Funding", desc: ref || (amt >= 0 ? "Deposit" : "Withdrawal") };
}

const PILL = {
  PENDING: "bg-ams text-amt",
  APPROVED: "bg-yess text-yes",
  REJECTED: "bg-nos text-no",
};
const Pill = ({ status }) => (
  <span className={`px-[9px] py-[3px] rounded-md text-xs font-semibold flex-none ${PILL[status] || "bg-sf2 text-mu"}`}>{status}</span>
);

function Stepper({ request }) {
  const st = request.status;
  const done = { dot: "bg-pr border-pr", inner: "bg-white", title: "text-tx" };
  const cur = { dot: "bg-sf border-am", inner: "bg-am", title: "text-tx" };
  const todo = { dot: "bg-sf border-bd2", inner: "bg-transparent", title: "text-mu" };
  const bad = { dot: "bg-no border-no", inner: "bg-white", title: "text-no" };
  const pending = st === "PENDING";
  const rejected = st === "REJECTED";

  const steps = [
    { ...done, label: "Submitted", sub: fmtDateTime(request.createdAt), line: pending ? "var(--bd)" : "var(--pr)" },
    {
      ...(pending ? cur : done),
      label: "Under review",
      sub: pending ? "" : fmtDateTime(request.processedAt),
      line: pending ? "var(--bd)" : rejected ? "var(--no)" : "var(--pr)",
    },
    {
      ...(pending ? todo : rejected ? bad : done),
      label: rejected ? "Rejected" : "Credited to wallet",
      sub: pending || rejected ? "" : `${fmtPzc(request.amountCents)} PZC added`,
      line: "transparent",
    },
  ];

  return (
    <ol className="m-0 p-0 list-none">
      {steps.map((s, i) => (
        <li key={s.label} className="flex gap-3">
          <div className="flex flex-col items-center">
            <div className={`w-[18px] h-[18px] rounded-full flex-none border-2 flex items-center justify-center ${s.dot}`}>
              <div className={`w-1.5 h-1.5 rounded-full ${s.inner}`} />
            </div>
            {i < steps.length - 1 && <div className="flex-1 w-0.5 my-1" style={{ background: s.line }} />}
          </div>
          <div className={i < steps.length - 1 ? "pb-4" : ""}>
            <div className={`text-[13.5px] font-semibold leading-[18px] ${s.title}`}>{s.label}</div>
            {s.sub && <div className="text-[12.5px] text-mu mt-0.5">{s.sub}</div>}
          </div>
        </li>
      ))}
    </ol>
  );
}

/** A labelled figure in the account summary strip. */
function Figure({ label, cents, strong = false }) {
  return (
    <div className="px-5 py-4 lg:border-l border-bd">
      <div className="text-[13px] text-mu">{label}</div>
      <div className={`mt-1.5 font-mono tracking-[-0.03em] whitespace-nowrap ${strong ? "text-[22px] font-semibold" : "text-[17px] font-medium"}`}>
        {fmtPzc(cents)} <span className="font-sans text-[12px] font-normal tracking-normal text-mu">PZC</span>
      </div>
    </div>
  );
}

const selectCls = "h-10 border border-bd2 bg-sf text-tx px-3 text-[14px] cursor-pointer outline-none focus:border-pr";
const linkCls = "text-prt underline underline-offset-[3px] hover:text-tx";
const linkBtn = `border-0 bg-transparent p-0 cursor-pointer text-[13.5px] ${linkCls}`;
const barLabel = "h-full flex items-center px-3 border-r border-bd2 bg-sf2 text-[13.5px] text-tx2";
const sideHead = "m-0 px-5 py-3.5 bg-sf2 border-b border-bd text-[16px] font-[650] tracking-[-0.01em]";

export default function Wallet() {
  const { user } = useAuth();
  const userId = userIdOf(user);
  const { wallet, balance, refresh: refreshWallet } = useWallet();

  const [requests, setRequests] = useState(null); // null until loaded
  const [summary, setSummary] = useState(null);
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState(REASONS[0]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(false);
  const [filters, setFilters] = useState(NO_FILTERS);
  const [rowsShown, setRowsShown] = useState(TX_ROWS);
  const [ledger, setLedger] = useState(null); // null until loaded
  const [ledgerLoading, setLedgerLoading] = useState(false);
  const [marketTitles, setMarketTitles] = useState({});
  // One key per request intent, reused if the same submission is retried.
  const intentRef = useRef(null);
  const ledgerRun = useRef(0); // only the newest ledger load may write

  // Every page is loaded, because the filters and the download work on the whole history.
  const loadLedger = useCallback(async () => {
    if (!userId) return;
    const run = ++ledgerRun.current;
    const byId = new Map();
    setLedgerLoading(true);
    try {
      for (let page = 0, more = true; more; page++) {
        const res = await getJSON(`/api/v1/users/${userId}/wallet/transactions?page=${page}&size=100`);
        if (run !== ledgerRun.current) return;
        pageItems(res).forEach((tx) => byId.set(tx.transactionId, tx));
        more = Boolean(res?.hasNext);
        setLedger([...byId.values()]);
      }
    } catch (e) {
      if (run === ledgerRun.current) setError(e.message || String(e));
    } finally {
      if (run === ledgerRun.current) setLedgerLoading(false);
    }
  }, [userId]);

  const refreshRequests = useCallback(async () => {
    if (!userId) return;
    try {
      const list = await getJSON(`/api/v1/users/${userId}/wallet/fund-requests?size=100`);
      setRequests(
        pageItems(list).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      );
    } catch (e) {
      setError(e.message || String(e));
    }
  }, [userId]);

  useEffect(() => { refreshRequests(); }, [refreshRequests]);
  // Loaded together, so the balance is as recent as the last transaction shown under it.
  useEffect(() => { loadLedger(); refreshWallet(); }, [loadLedger, refreshWallet]);
  useEffect(() => {
    // Every market the user has traded has a position, which carries its title.
    getJSON("/api/v1/positions/me?size=100").then((d) => {
      setSummary(d.summary);
      setMarketTitles(Object.fromEntries(pageItems(d).map((p) => [p.marketId, p.marketTitle])));
    }).catch(() => {});
  }, []);

  const amt = parseFloat(amount);
  const canSubmit = amt > 0 && !submitting;

  async function submit(e) {
    e.preventDefault();
    if (!canSubmit) return;
    const amountCents = Math.round(amt * 100);
    setSubmitting(true);
    setError(null);
    const intent = `${amountCents}|${reason}`;
    if (intentRef.current?.intent !== intent) {
      intentRef.current = { intent, key: crypto.randomUUID() };
    }
    // Optimistically show the new request at the top of the list.
    const optimistic = { id: `tmp-${Date.now()}`, amountCents, reason, status: "PENDING", createdAt: new Date().toISOString() };
    setRequests((r) => [optimistic, ...(r || [])]);
    try {
      await request(`/api/v1/users/${userId}/wallet/fund-requests`, {
        method: "POST",
        headers: { "Idempotency-Key": intentRef.current.key },
        body: { amountCents, reason },
      });
      intentRef.current = null;
      setAmount("");
      setReason(REASONS[0]);
      setSuccess(true);
      await Promise.all([refreshWallet(), refreshRequests(), loadLedger()]);
    } catch (e) {
      setRequests((r) => r.filter((x) => x.id !== optimistic.id));
      setError(e.message || String(e));
    } finally {
      setSubmitting(false);
    }
  }

  const pending = requests?.filter((r) => r.status === "PENDING").reduce((s, r) => s + (Number(r.amountCents) || 0), 0);
  const latest = requests?.[0];
  // The ledger is newest first. A wallet's own updatedAt is never moved after it is
  // created, so it only stands in when there have been no transactions.
  const lastUpdated = ledger && (ledger[0]?.createdAt ?? wallet?.updatedAt);

  const txs = useMemo(() => (ledger || []).map((tx) => describeTx(tx, marketTitles)), [ledger, marketTitles]);
  const years = useMemo(() => [...new Set(txs.map((x) => toDate(x.date).getFullYear()))], [txs]);
  const filteredTxs = useMemo(() => {
    const { type, month, year, days, q } = filters;
    const since = new Date();
    since.setDate(since.getDate() - days);
    const needle = q.trim().toLowerCase();
    return txs.filter((x) => {
      const d = toDate(x.date);
      return (!type || x.type === type)
        && (month === "" || d.getMonth() === Number(month))
        && (!year || d.getFullYear() === Number(year))
        && (!days || d >= since)
        && (!needle || x.desc.toLowerCase().includes(needle) || fmtPzc(Math.abs(x.amt)).includes(needle));
    });
  }, [txs, filters]);
  const filtering = Object.keys(NO_FILTERS).some((k) => filters[k] !== NO_FILTERS[k]);
  const filterBy = (change) => { setFilters((f) => ({ ...f, ...change })); setRowsShown(TX_ROWS); };

  return (
    <Page className="flex flex-col gap-5">
      <Pop><PageHeader title="Wallet" /></Pop>

      {success && (
        <Pop className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3.5 bg-yess text-yes text-[14px]">
          <span className="font-semibold">Request submitted.</span>
          <span className="text-tx2">An admin will review it.</span>
          <button onClick={() => setSuccess(false)} className="ml-auto border-0 bg-transparent text-mu text-[13px] cursor-pointer hover:text-tx">
            Dismiss
          </button>
        </Pop>
      )}
      {error && <ErrorNote>{error}</ErrorNote>}

      <div className="grid gap-5 items-start xl:grid-cols-[minmax(0,1fr)_290px]">
        <div className="min-w-0 flex flex-col gap-5">
          {/* Account summary, with the request form attached under it */}
          <Pop as="section" delay={0.1} className={card}>
            <div className="border-l-[3px] border-l-pr grid grid-cols-2 lg:flex lg:flex-wrap lg:items-stretch lg:justify-between">
              <div className="col-span-2 flex items-center gap-3 px-5 py-4">
                <Coin size={34} ring={5} />
                <div className="min-w-0">
                  <div className="text-[15px] font-[650]">Pryzm Wallet</div>
                  <div className="text-[13px] text-mu truncate">{user?.username}</div>
                </div>
              </div>
              {balance !== null && <Figure label="Available balance" cents={balance} strong />}
              {summary && <Figure label="In open positions" cents={summary.openPositionValueCents} />}
              {summary && <Figure label="Total account value" cents={summary.netWorthCents} />}
              <nav aria-label="Wallet links" className="flex flex-col justify-center gap-1.5 px-5 py-4 text-[13.5px] whitespace-nowrap lg:border-l border-bd">
                <Link to="/markets" className={linkCls}>Browse markets</Link>
                <Link to="/portfolio" className={linkCls}>View positions</Link>
              </nav>
            </div>

            <form onSubmit={submit} className="bg-[#4a3ae0] px-5 pt-3.5 pb-4 text-white">
              <h2 className="m-0 mb-2.5 text-[15px] font-[650]">Request funds</h2>
              <div className="flex flex-wrap gap-2.5">
                <div className="flex items-center flex-[1_1_170px] h-11 bg-sf border border-bd2 text-tx focus-within:outline focus-within:outline-2 focus-within:outline-white">
                  <label htmlFor="pz-amount" className={barLabel}>PZC</label>
                  <input
                    id="pz-amount"
                    aria-label="Amount in PZC"
                    type="number"
                    min="0.01"
                    step="0.01"
                    placeholder="0.00"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="flex-1 min-w-0 h-full px-3 border-0 outline-none bg-transparent text-tx font-mono text-[15px] placeholder:text-mu"
                  />
                </div>
                <div className="flex items-center flex-[2_1_250px] h-11 bg-sf border border-bd2 text-tx focus-within:outline focus-within:outline-2 focus-within:outline-white">
                  <label htmlFor="pz-reason" className={barLabel}>Reason</label>
                  <select
                    id="pz-reason"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    className="flex-1 min-w-0 h-full px-2.5 border-0 outline-none bg-sf text-tx text-[14px] cursor-pointer"
                  >
                    {REASONS.map((r) => <option key={r} value={r}>{r}</option>)}
                  </select>
                </div>
                <button
                  type="submit"
                  disabled={!canSubmit}
                  className="h-11 px-6 border-0 bg-[#f5b84a] text-[#1d1300] text-[15px] font-[650] cursor-pointer enabled:hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {submitting ? "Submitting…" : "Submit"}
                </button>
              </div>
              <div className="mt-2.5 flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[13px]">
                {PRESETS.map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setAmount(String(v))}
                    className={`border-0 bg-transparent p-0 py-1 text-white font-mono cursor-pointer underline-offset-[3px] hover:underline ${amt === v ? "font-bold underline" : ""}`}
                  >
                    {fmtPzc(v * 100)}
                  </button>
                ))}
                <span className="sm:ml-auto">An admin will review your request.</span>
              </div>
            </form>
          </Pop>

          <Pop as="section" delay={0.2} className={`${card} min-w-0`}>
            <div className="flex flex-wrap items-center gap-2 px-5 py-3.5 bg-sf2 border-b border-bd">
              <select aria-label="Transaction type" value={filters.type} onChange={(e) => filterBy({ type: e.target.value })} className={selectCls}>
                <option value="">All transactions</option>
                {TX_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
              <select aria-label="Month" value={filters.month} onChange={(e) => filterBy({ month: e.target.value, days: 0 })} className={selectCls}>
                <option value="">All months</option>
                {MONTHS.map((m, i) => <option key={m} value={i}>{m}</option>)}
              </select>
              <select aria-label="Year" value={filters.year} onChange={(e) => filterBy({ year: e.target.value, days: 0 })} className={selectCls}>
                <option value="">All years</option>
                {years.map((y) => <option key={y} value={y}>{y}</option>)}
              </select>
              <input
                type="search"
                aria-label="Search transactions"
                placeholder="Search"
                value={filters.q}
                onChange={(e) => filterBy({ q: e.target.value })}
                className="h-10 flex-[1_1_120px] min-w-0 border border-bd2 bg-sf text-tx px-3 text-[14px] outline-none focus:border-pr placeholder:text-mu"
              />
              <div className="flex items-center gap-3.5 text-[13.5px]">
                <span className="font-semibold">Display:</span>
                {RECENT.map(({ days, label }) => (
                  <button
                    key={days}
                    aria-pressed={filters.days === days}
                    onClick={() => filterBy({ days: filters.days === days ? 0 : days, month: "", year: "" })}
                    className={`${linkBtn} ${filters.days === days ? "font-bold" : ""}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-baseline gap-x-5 gap-y-1 px-5 py-3.5">
              <h2 className="m-0 text-[17px] font-[700] tracking-[-0.02em]">Transactions</h2>
              {balance !== null && lastUpdated && <span className="text-[13px] text-mu">Last updated {fmtDateTime(lastUpdated)}</span>}
              <span className="ml-auto flex gap-4">
                {filtering && <button onClick={() => filterBy(NO_FILTERS)} className={linkBtn}>Clear filters</button>}
                {filteredTxs.length > 0 && !ledgerLoading && <button onClick={() => downloadCsv(filteredTxs)} className={linkBtn}>Download transactions</button>}
              </span>
            </div>

            {filteredTxs.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[620px] border-collapse text-[14px]">
                  <thead>
                    <tr className="border-t-2 border-t-tx border-b border-b-bd text-[12px] uppercase text-tx2">
                      <th scope="col" className="px-5 py-2.5 text-left font-semibold">Date</th>
                      <th scope="col" className="px-3 py-2.5 text-left font-medium">Description</th>
                      <th scope="col" className="px-3 py-2.5 text-right font-medium">Withdrawals</th>
                      <th scope="col" className="px-3 py-2.5 text-right font-medium">Deposits</th>
                      <th scope="col" className="px-5 py-2.5 text-right font-medium">Balance</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredTxs.slice(0, rowsShown).map((x) => (
                      <tr key={x.id} className="border-b border-bd last:border-b-0 odd:bg-sf2">
                        <td className="px-5 py-3 text-tx2 whitespace-nowrap">{fmtDate(x.date)}</td>
                        <td className="px-3 py-3">{x.desc}</td>
                        <td className="px-3 py-3 text-right font-mono whitespace-nowrap">{x.amt < 0 && `−${fmtPzc(-x.amt)}`}</td>
                        <td className="px-3 py-3 text-right font-mono whitespace-nowrap text-yes">{x.amt > 0 && fmtPzc(x.amt)}</td>
                        <td className="px-5 py-3 text-right font-mono whitespace-nowrap">{fmtPzc(x.balance)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {(ledgerLoading || !filteredTxs.length) && (
              <div className="px-5 py-8 border-t border-bd text-center text-[14px] text-mu">
                {ledgerLoading ? "Loading transactions…"
                  : !ledger ? "Transactions couldn’t be loaded."
                  : filtering ? "No transactions match your filters." : "No transactions yet."}
              </div>
            )}
            {filteredTxs.length > rowsShown && (
              <div className="px-5 py-3 border-t border-bd text-center">
                <button onClick={() => setRowsShown((n) => n + TX_ROWS)} className={linkBtn}>Show more</button>
              </div>
            )}
          </Pop>
        </div>

        {requests && (
          <aside className="min-w-0 flex flex-col gap-5">
            {latest && (
              <Pop as="section" delay={0.25} className={card}>
                <h2 className={sideHead}>Latest request</h2>
                <div className="px-5 py-4">
                  <div className="font-mono text-[16px] font-semibold">{fmtPzc(latest.amountCents)} PZC</div>
                  <div className="mt-0.5 mb-4 text-[13px] text-mu">{latest.reason}</div>
                  <Stepper request={latest} />
                </div>
              </Pop>
            )}
            <Pop as="section" delay={0.3} className={card}>
              <h2 className={sideHead}>Request history</h2>
              {pending > 0 && (
                <div className="flex justify-between px-5 py-3 border-b border-bd text-[13.5px]">
                  <span className="text-tx2">Pending requests</span><span className="font-mono text-amt">{fmtPzc(pending)} PZC</span>
                </div>
              )}
              {requests.length ? (
                <div className="max-h-[420px] overflow-y-auto">
                  {requests.map((r) => (
                    <div key={r.id} className="flex items-start gap-3 px-5 py-3 border-b border-bd last:border-b-0">
                      <div className="flex-1 min-w-0">
                        <div className="font-mono text-[14px] font-semibold">{fmtPzc(r.amountCents)} PZC</div>
                        {r.reason && <div className="text-[13px] text-tx2 mt-0.5">{r.reason}</div>}
                        <div className="text-xs text-mu mt-0.5">{fmtDate(r.createdAt)}</div>
                      </div>
                      <Pill status={r.status} />
                    </div>
                  ))}
                </div>
              ) : (
                <div className="px-5 py-8 text-center text-[14px] text-mu">No fund requests yet</div>
              )}
            </Pop>
          </aside>
        )}
      </div>
    </Page>
  );
}
