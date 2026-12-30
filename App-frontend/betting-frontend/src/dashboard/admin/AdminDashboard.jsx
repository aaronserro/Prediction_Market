// src/dashboard/admin/AdminDashboard.jsx

import { AnimatedNumber } from "../../components/motionComponents/AnimatedNumber.jsx";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import AdminNavbar from "./AdminNavbar";
import { ErrorNote, Page, PageHeader, Spinner, StatusPill, btnSecondary, card, tdCls, thCls } from "../../components/ui.jsx";
import { request } from "../../lib/api.js";
import { catLabel, fmtDateTime, fmtPzc, fmtShortDate } from "../../lib/format.js";

function pageData(value) {
  return {
    items: Array.isArray(value?.items) ? value.items : [],
    totalElements: Number(value?.totalElements) || 0,
  };
}

function StatCard({ label, value, hint }) {
  return (
    <div className={`${card} px-[22px] py-5`}>
      <div className="text-[13px] text-mu mb-1.5">{label}</div>
      <div className="font-mono text-[26px] font-semibold tracking-[-0.04em] leading-tight"><AnimatedNumber>{value}</AnimatedNumber></div>
      {hint && <div className="mt-1 text-[12.5px] text-mu">{hint}</div>}
    </div>
  );
}

function SectionTitle({ title, href, linkLabel }) {
  return (
    <div className="flex items-center justify-between gap-3 px-[22px] py-[18px] border-b border-bd">
      <h2 className="m-0 text-[17px] font-[750] tracking-[-0.02em]">{title}</h2>
      <Link to={href} className="text-[13px] font-semibold text-pr hover:underline">{linkLabel}</Link>
    </div>
  );
}

function UsersTable({ users }) {
  return (
    <section className={`${card} overflow-hidden min-w-0`}>
      <SectionTitle title="User accounts" href="/admin/create-user" linkLabel="Manage users" />
      {users.length === 0 ? (
        <p className="px-[22px] py-8 m-0 text-center text-[13.5px] text-mu">No user accounts found.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[620px] border-collapse">
            <thead>
              <tr>
                <th className={thCls}>ID</th>
                <th className={thCls}>Username</th>
                <th className={thCls}>Email</th>
                <th className={thCls}>Role</th>
                <th className={thCls}>Status</th>
              </tr>
            </thead>
            <tbody>
              {users.map((user) => {
                const administrator = user.roles?.includes("ROLE_ADMIN") || user.roles?.includes("ADMIN");
                return (
                  <tr key={user.id} className="hover:bg-sf2 transition-colors">
                    <td className={`${tdCls} font-mono text-mu`}>{user.id}</td>
                    <td className={`${tdCls} font-[550]`}>{user.username}</td>
                    <td className={`${tdCls} text-tx2 truncate max-w-[220px]`}>{user.email}</td>
                    <td className={tdCls}><StatusPill status={administrator ? "ADMIN" : "USER"} /></td>
                    <td className={tdCls}><StatusPill status={user.accountEnabled === false ? "DEACTIVATED" : "ACTIVE"} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function PendingRequests({ requests }) {
  return (
    <section className={`${card} overflow-hidden`}>
      <SectionTitle title="Pending fund requests" href="/admin/fund-requests" linkLabel="Review all" />
      {requests.length === 0 ? (
        <p className="px-[22px] py-7 m-0 text-[13.5px] text-mu">No fund requests are awaiting review.</p>
      ) : requests.map((fundRequest) => (
        <div key={fundRequest.id} className="flex items-center gap-3 px-[22px] py-3 border-b border-bd last:border-b-0 text-[13.5px]">
          <div className="flex-1 min-w-0">
            <div className="font-[550] truncate">{fundRequest.username || `User ${fundRequest.userId}`}</div>
            <div className="mt-0.5 text-[12px] text-mu truncate">{[fundRequest.reason, fmtDateTime(fundRequest.createdAt)].filter(Boolean).join(" · ")}</div>
          </div>
          <span className="font-mono font-semibold whitespace-nowrap"><AnimatedNumber>{fmtPzc(fundRequest.amountCents)}</AnimatedNumber> PZC</span>
        </div>
      ))}
    </section>
  );
}

function ActiveMarkets({ markets }) {
  return (
    <section className={`${card} overflow-hidden`}>
      <SectionTitle title="Active markets" href="/admin/markets-events" linkLabel="Manage markets" />
      {markets.length === 0 ? (
        <p className="px-[22px] py-7 m-0 text-[13.5px] text-mu">No markets are currently active.</p>
      ) : markets.map((market) => (
        <Link key={market.id} to={`/admin/markets/${market.id}`} className="flex items-center gap-3 px-[22px] py-3 border-b border-bd last:border-b-0 text-[13.5px] hover:bg-sf2 transition-colors">
          <div className="flex-1 min-w-0">
            <div className="font-[550] truncate">{market.title}</div>
            <div className="mt-0.5 text-[12px] text-mu">{catLabel(market.category)}{market.endDate && ` · closes ${fmtShortDate(market.endDate)}`}</div>
          </div>
          <StatusPill status={market.status} />
        </Link>
      ))}
    </section>
  );
}

export default function AdminDashboard() {
  const [usersPage, setUsersPage] = useState(null);
  const [pendingPage, setPendingPage] = useState(null);
  const [activeMarketsPage, setActiveMarketsPage] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;

    async function loadDashboard() {
      setLoading(true);
      setError("");
      try {
        const [users, requests, markets] = await Promise.all([
          request("/api/v1/users?page=0&size=5"),
          request("/api/v1/admin/fund-requests?status=PENDING&page=0&size=5"),
          request("/api/v1/markets?status=ACTIVE&page=0&size=5"),
        ]);
        if (cancelled) return;
        setUsersPage(pageData(users));
        setPendingPage(pageData(requests));
        setActiveMarketsPage(pageData(markets));
      } catch (loadError) {
        if (!cancelled) setError(loadError.message || "Failed to load the administrator overview.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadDashboard();
    return () => { cancelled = true; };
  }, [reloadKey]);

  return (
    <div className="min-h-screen">
      <AdminNavbar />
      <Page className="flex flex-col gap-5">
        <PageHeader title="Admin overview" subtitle="Monitor user accounts, pending fund requests, and active markets." />

        {error && (
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex-1 min-w-[260px]"><ErrorNote>{error}</ErrorNote></div>
            <button type="button" onClick={() => setReloadKey((key) => key + 1)} className={btnSecondary}>Retry</button>
          </div>
        )}

        {/* All three load together. */}
        {usersPage && (
          <div className="grid gap-4 grid-cols-[repeat(auto-fit,minmax(220px,1fr))]">
            <StatCard label="User accounts" value={usersPage.totalElements} hint="All provisioned accounts" />
            <StatCard label="Pending fund requests" value={pendingPage.totalElements} hint="Awaiting an administrator decision" />
            <StatCard label="Active markets" value={activeMarketsPage.totalElements} hint="Currently open for trading" />
          </div>
        )}

        {loading ? (
          <div className={card}><Spinner /></div>
        ) : usersPage && (
          <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(300px,1fr)] items-start">
            <UsersTable users={usersPage.items} />
            <div className="flex flex-col gap-4">
              <PendingRequests requests={pendingPage.items} />
              <ActiveMarkets markets={activeMarketsPage.items} />
            </div>
          </div>
        )}
      </Page>
    </div>
  );
}
