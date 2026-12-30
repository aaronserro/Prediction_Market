// Adapted from Trophy UI's leaderboard-card, leaderboard-podium and leaderboard-rankings
// (https://ui.trophy.so), converted to JSX and Pryzm's colours. Changes from upstream:
//  - people without a photo get their initial. Upstream loads a random face from pravatar.cc,
//    which would also send that site our user ids
//  - the podium goes by order in the list, so people tied on a rank aren't dropped
//  - `subtitle` replaces the from/to dates: the rankings are all-time
//  - pages load from the server as they're needed (`total`, `hasMore`, `onLoadMore`)
//  - if you aren't on the page being shown, your row is added above or below it, after a "…"
//  - values are shown in full and count up like every other number on the site
import { useState } from "react";
import { ChevronLeft, ChevronRight, Crown, Ellipsis } from "lucide-react";
import { cn } from "../lib/utils.js";
import { fmt } from "../lib/format.js";
import { AnimatedNumber } from "./motionComponents/AnimatedNumber.jsx";

const PAGE_SIZES = [10, 25, 50];
const RANK_TEXT = { 1: "text-rank1", 2: "text-rank2", 3: "text-rank3" };

// Where each of the three stands (2nd, 1st, 3rd), and how each rank looks: people tied on a rank match.
const ORDER = ["order-2", "order-1", "order-3"];
const PODIUM = [
  { color: "text-rank1", block: "bg-[color-mix(in_oklab,var(--rank-1)_60%,transparent)]", height: { default: "h-32", lg: "h-40" } },
  { color: "text-rank2", block: "bg-[color-mix(in_oklab,var(--rank-2)_30%,transparent)]", height: { default: "h-24", lg: "h-32" } },
  { color: "text-rank3", block: "bg-[color-mix(in_oklab,var(--rank-3)_50%,transparent)]", height: { default: "h-20", lg: "h-28" } },
];

function Avatar({ name, url, className }) {
  if (url) return <img src={url} alt="" className={cn("rounded-full object-cover flex-none", className)} />;
  return (
    <span aria-hidden="true" className={cn("flex flex-none items-center justify-center rounded-full bg-prs text-prt font-semibold", className)}>
      {name.charAt(0).toUpperCase()}
    </span>
  );
}

/** rankings: [{ userId, userName, rank, value, avatarUrl? }], best first. Shows the first three. */
export function LeaderboardPodium({ rankings, size = "default", className }) {
  const lg = size === "lg";
  return (
    <ol aria-label="Top 3" className={cn("m-0 p-0 list-none flex items-end justify-center", lg ? "gap-3 sm:gap-6" : "gap-4", className)}>
      {rankings.slice(0, 3).map((r, i) => {
        const { color, block, height } = PODIUM[Math.min(r.rank, 3) - 1];
        return (
          <li key={r.userId} className={cn("flex min-w-0 flex-1 flex-col items-center", lg ? "max-w-24" : "max-w-[88px]", ORDER[i])}>
            <div className="relative mb-2">
              <Avatar name={r.userName} url={r.avatarUrl} className={lg ? "h-20 w-20 text-2xl" : "h-14 w-14 text-lg"} />
              <span className={cn("absolute -bottom-1 -right-1 flex items-center justify-center rounded-full bg-bg", lg ? "h-8 w-8" : "h-6 w-6")}>
                <Crown aria-hidden="true" className={cn(color, lg ? "h-5 w-5" : "h-4 w-4")} />
              </span>
            </div>
            <span title={r.userName} className={cn("max-w-full truncate text-center font-medium", lg ? "text-base" : "text-sm")}>{r.userName}</span>
            <span className="font-mono text-sm text-mu"><AnimatedNumber>{fmt(r.value)}</AnimatedNumber></span>
            <div className={cn("mt-2 w-full pt-1.5 text-center font-mono font-bold text-tx", block, height[size])}>{r.rank}</div>
          </li>
        );
      })}
    </ol>
  );
}

function Row({ ranking: r, isYou }) {
  return (
    <li className={cn("flex items-center gap-2 px-2.5 py-2 sm:px-4", isYou && "bg-prs shadow-[inset_0_0_0_2px_var(--pr)]")}>
      <div className="flex min-w-12 flex-none items-center gap-1">
        <span className="min-w-4 font-mono text-sm font-semibold">{r.rank}</span>
        {r.rank <= 3 && <Crown aria-hidden="true" className={cn("h-5 w-5", RANK_TEXT[r.rank])} />}
      </div>
      <Avatar name={r.userName} url={r.avatarUrl} className={cn("h-10 w-10 text-sm", isYou && "bg-pr text-bg")} />
      <div className="min-w-0 flex-1 sm:pl-1">
        <div className="truncate text-[15px] font-medium">{r.userName}{isYou && " (you)"}</div>
        {r.byline && <div className="truncate text-[13px] text-mu sm:text-sm">{r.byline}</div>}
      </div>
      <div className="font-mono font-semibold leading-none"><AnimatedNumber>{fmt(r.value)}</AnimatedNumber></div>
    </li>
  );
}

function Gap() {
  return <li aria-hidden="true" className="flex justify-center px-4 py-2 text-mu"><Ellipsis className="h-5 w-5" /></li>;
}

const pagerBtn = "flex h-8 w-8 items-center justify-center border border-bd bg-transparent p-0 text-tx cursor-pointer transition-colors enabled:hover:bg-sf2 disabled:opacity-50 disabled:cursor-not-allowed";

/** rankings: as for the podium, plus `byline`. `total` counts everyone, loaded or not. */
export function LeaderboardRankings({ rankings, currentUserId, total = rankings.length, hasMore = false, onLoadMore, loading = false, className }) {
  const [pageSize, setPageSize] = useState(PAGE_SIZES[0]);
  const [wanted, setWanted] = useState(0);

  const totalPages = Math.max(1, Math.ceil(Math.max(total, rankings.length) / pageSize));
  // Never past what has loaded, so a failed load leaves the current page up.
  const page = Math.min(wanted, Math.max(0, Math.ceil(rankings.length / pageSize) - 1));
  const start = page * pageSize;
  const shown = rankings.slice(start, start + pageSize);

  const youAt = rankings.findIndex((r) => r.userId === currentUserId);
  const you = rankings[youAt];

  const next = async () => {
    if (hasMore && rankings.length < start + 2 * pageSize) await onLoadMore();
    setWanted(page + 1);
  };

  return (
    <div className={cn("w-full border border-bd", className)}>
      <ol aria-label="Rankings" className="m-0 list-none divide-y divide-bd p-0">
        {you && youAt < start && <><Row ranking={you} isYou /><Gap /></>}
        {shown.map((r) => <Row key={r.userId} ranking={r} isYou={r.userId === currentUserId} />)}
        {you && youAt >= start + pageSize && <><Gap /><Row ranking={you} isYou /></>}
      </ol>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-bd px-4 py-2 text-sm text-mu">
        <label className="flex items-center gap-2">
          Show
          <select
            value={pageSize}
            onChange={(e) => { setPageSize(Number(e.target.value)); setWanted(0); }}
            className="border border-bd bg-sf px-2 py-1 text-sm text-tx2"
          >
            {PAGE_SIZES.map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
        <div className="flex items-center gap-2">
          <button type="button" aria-label="Previous page" onClick={() => setWanted(page - 1)} disabled={page === 0 || loading} className={pagerBtn}><ChevronLeft className="h-4 w-4" /></button>
          <span aria-live="polite">Page {page + 1} of {totalPages}</span>
          <button type="button" aria-label="Next page" onClick={next} disabled={page + 1 >= totalPages || loading} className={pagerBtn}><ChevronRight className="h-4 w-4" /></button>
        </div>
      </div>
    </div>
  );
}

export function LeaderboardCard({ title, subtitle, rankings, className, ...rest }) {
  return (
    <div className={cn("pz-panel p-4 sm:p-6", className)}>
      <h2 className="m-0 text-xl font-semibold tracking-[-0.02em]">{title}</h2>
      {subtitle && <p className="m-0 mt-1 text-sm text-mu">{subtitle}</p>}
      <LeaderboardPodium rankings={rankings} className="my-6" />
      <LeaderboardRankings rankings={rankings} {...rest} />
    </div>
  );
}
