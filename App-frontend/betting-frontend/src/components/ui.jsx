// Shared building blocks for the Pryzm redesign.
import { Link } from "react-router-dom";
import { catLabel, fmtShortDate, fmtVol } from "../lib/format.js";
import { CHART_W as W, toPath } from "../lib/history.js";
import { Children } from "react";
import { AnimatedNumber } from "./motionComponents/AnimatedNumber.jsx";
import { Pop } from "./motionComponents/Pop.jsx";
import { AnimatedBackground } from "./motionComponents/AnimatedBackground.jsx";
import { tabSpring } from "./motionComponents/transitions.js";

/* ── layout ─────────────────────────────────────────────────────────── */
export function Page({ children, className = "" }) {
  return (
    <>
      <main className={`max-w-page mx-auto px-6 pt-9 pb-[72px] ${className}`}>{children}</main>
      <SiteFooter />
    </>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t border-bd">
      <div className="max-w-page mx-auto px-6 py-[22px] flex flex-wrap justify-between gap-3.5 text-[12.5px] text-mu">
        <span>© 2026 Pryzm</span>
        <div className="flex gap-5">
          <a href="/terms" className="text-mu hover:text-tx">Terms</a>
          <a href="/privacy" className="text-mu hover:text-tx">Privacy</a>
          <a href="mailto:pryzmcompany@gmail.com" className="text-mu hover:text-tx">Support</a>
        </div>
      </div>
    </footer>
  );
}

// A frosted glass panel with square corners, as on the landing page (see .pz-panel in index.css).
export const card = "pz-panel";

export function PageHeader({ title, subtitle, children }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="m-0 text-[32px] font-[750] tracking-[-0.035em] leading-tight">{title}</h1>
        {subtitle && <p className="mt-1.5 text-[14.5px] text-mu">{subtitle}</p>}
      </div>
      {children}
    </div>
  );
}

/* ── small pieces ───────────────────────────────────────────────────── */
export function Coin({ size = 14, ring = 2 }) {
  return (
    <span
      className="inline-block rounded-full bg-am flex-none"
      style={{ width: size, height: size, boxShadow: `inset 0 0 0 ${ring}px rgba(0,0,0,.12)` }}
    />
  );
}

export function LiveDot({ size = 6, color = "var(--yes)", pulse = true }) {
  return (
    <span
      className={`inline-block rounded-full flex-none ${pulse ? "pz-live" : ""}`}
      style={{ width: size, height: size, background: color }}
    />
  );
}

export function Spinner() {
  return (
    <div className="flex justify-center py-20">
      <div className="w-8 h-8 rounded-full border-2 border-bd border-t-pr animate-spin" />
    </div>
  );
}

export function ErrorNote({ children }) {
  return <div className="rounded-xl px-4 py-3 text-sm bg-nos text-no">{children}</div>;
}

/** Pill chips; the active pill is inverted (tx on bg). */
export function Chips({ options, value, onChange, small = false, wrap = false }) {
  return (
    <div className={`flex gap-1.5 min-w-0 ${wrap ? "flex-wrap" : "pz-scroll-x"}`}>
      {options.map((o) => {
        const opt = typeof o === "string" ? { value: o, label: o } : o;
        const on = opt.value === value;
        return (
          <button
            key={opt.value}
            onClick={() => onChange(opt.value)}
            className={`flex-none border font-medium cursor-pointer transition-colors ${
              small ? "h-8 px-[13px] text-[13px]" : "h-[34px] px-3.5 text-[13.5px]"
            } ${on ? "bg-act text-onact border-act" : "bg-sf text-tx2 border-bd hover:border-bd2 hover:text-tx"}`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

/** Segmented control (range tabs, sort). */
export function Segmented({ options, value, onChange, mono = false }) {
  return (
    <div className="flex gap-0.5 p-[3px] rounded-none bg-sf2 flex-none">
      <AnimatedBackground defaultValue={value} className="rounded-none bg-sf shadow-seg" transition={tabSpring} enableHover>
        {options.map((o) => {
          const on = o === value;
          return (
            <button
              key={o}
              data-id={o}
              onClick={() => onChange(o)}
              className={`items-center h-7 border-0 rounded-none bg-transparent cursor-pointer transition-colors duration-300 ${
                mono ? "px-[11px] font-mono text-[12.5px] font-medium" : "px-3 text-[13px] font-medium"
              } ${on ? "text-tx" : "text-mu hover:text-tx"}`}
            >
              {o}
            </button>
          );
        })}
      </AnimatedBackground>
    </div>
  );
}

/** Underlined tabs used by Portfolio and Market detail. */
export function Tabs({ tabs, value, onChange, height = 48 }) {
  return (
    <div className="flex gap-1 px-3.5 border-b border-bd">
      <AnimatedBackground defaultValue={value} className="top-auto h-0.5 pz-hue" transition={tabSpring}>
        {tabs.map((t) => {
          const on = t.value === value;
          return (
            <button
              key={t.value}
              data-id={t.value}
              onClick={() => onChange(t.value)}
              style={{ height }}
              className={`items-center px-2.5 border-0 bg-transparent text-[14px] font-[550] cursor-pointer -mb-px transition-colors ${
                on ? "text-tx" : "text-mu hover:text-tx"
              }`}
            >
              {t.label}{" "}
              {t.count !== undefined && t.count !== "" && (
                <span className="font-mono text-xs font-normal text-mu"><AnimatedNumber>{t.count}</AnimatedNumber></span>
              )}
            </button>
          );
        })}
      </AnimatedBackground>
    </div>
  );
}

/** Yes = green, No = red, any named outcome = violet. */
export function OutcomePill({ label }) {
  const l = String(label || "").trim().toLowerCase();
  const cls = l === "yes" ? "bg-yess text-yes" : l === "no" ? "bg-nos text-no" : "bg-prs text-prt";
  return (
    <span className={`inline-block max-w-full truncate align-middle px-[9px] py-[3px] rounded-md text-[12.5px] font-semibold ${cls}`}>
      {label}
    </span>
  );
}

/* ── chart ──────────────────────────────────────────────────────────── */
/** Lines over a 0–100 scale. `area` fills under the first line. */
export function LineChart({ lines, height, area = false, gridLines = 3 }) {
  return (
    <div className="relative" style={{ height }}>
      {gridLines > 0 && (
        <div className="absolute inset-0 flex flex-col justify-between">
          {Array.from({ length: gridLines }, (_, i) => <div key={i} className="border-t border-dashed border-bd" />)}
        </div>
      )}
      <svg viewBox={`0 0 ${W} ${height}`} preserveAspectRatio="none" className="absolute inset-0 w-full h-full overflow-visible">
        {area && lines[0] && (
          <path d={`${toPath(lines[0].points, height)} L${W} ${height} L0 ${height} Z`} style={{ fill: "var(--prs)", opacity: 0.7 }} />
        )}
        {lines.map((ln, i) => (
          <path
            key={i}
            d={toPath(ln.points, height)}
            style={{ fill: "none", stroke: ln.color, strokeWidth: 2.25, vectorEffect: "non-scaling-stroke", strokeLinejoin: "round" }}
          />
        ))}
      </svg>
    </div>
  );
}

/* ── market card ────────────────────────────────────────────────────── */
/**
 * Market card. When `onTrade(market, outcome, "YES" | "NO")` is passed, the
 * Yes/No buttons call it instead of navigating (used to prompt sign-up).
 */
/**
 * A market as a card linking to its page. Pass `onOpen(market, element)` to open it
 * in place instead (a plain click or Enter); Cmd/Ctrl/Shift/middle-click still
 * follow the link. Without `onOpen` it's an ordinary link.
 */
export function MarketCard({ market, summary, onTrade, onOpen, variant = "default" }) {
  const upcoming = market.status === "UPCOMING";
  const s = summary || {};
  const pct = (v) => (v === null || v === undefined ? "—" : v);
  const byLabel = (l) => (market.outcomes || []).find((o) => (o.label || "").trim().toLowerCase() === l);

  // Buttons are spans inside the card link; intercept the click when gating.
  const trade = (outcome, side, price) => (e) => {
    if (!onTrade) return;
    e.preventDefault();
    e.stopPropagation();
    onTrade(market, { ...outcome, price }, side);
  };
  const tradeable = onTrade && !upcoming;
  const storm = variant === "storm";
  // No panel of its own: an AnimatedBackground supplies it on hover.
  const plain = variant === "plain";
  const open = (e) => {
    if (!onOpen || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    onOpen(market, e.currentTarget);
  };
  const big = "h-[38px] rounded-none font-semibold text-[14px] flex items-center justify-center gap-1.5 transition-[filter]";
  const small = "h-[26px] px-2.5 rounded-none text-xs font-semibold flex items-center transition-[filter]";
  const hover = tradeable ? "hover:brightness-95 cursor-pointer" : "";
  const cardCls = storm
    ? "relative flex flex-col gap-3.5 p-4 bg-[linear-gradient(180deg,rgba(8,10,20,.78),rgba(7,8,16,.92))] border border-white/15 rounded-none shadow-[inset_0_1px_0_rgba(255,255,255,.12),0_18px_36px_-18px_rgba(0,0,0,.7)] text-tx backdrop-blur-md transition-[transform,border-color,box-shadow] hover:border-white/30 hover:-translate-y-0.5"
    : `flex flex-col gap-3.5 p-4 text-tx ${plain ? "border border-transparent" : "pz-panel hover:border-pr transition-colors"}`;
  const yesBigCls = storm ? `${big} bg-[color-mix(in_oklab,var(--yes)_22%,transparent)] text-yes border border-[color-mix(in_oklab,var(--yes)_45%,transparent)] ${hover}` : `${big} bg-yess text-yes ${hover}`;
  const noBigCls = storm ? `${big} bg-[color-mix(in_oklab,var(--no)_20%,transparent)] text-no border border-[color-mix(in_oklab,var(--no)_40%,transparent)] ${hover}` : `${big} bg-nos text-no ${hover}`;
  const yesSmallCls = storm ? `${small} bg-[color-mix(in_oklab,var(--yes)_22%,transparent)] text-yes border border-[color-mix(in_oklab,var(--yes)_45%,transparent)] ${hover}` : `${small} bg-yess text-yes ${hover}`;
  const noSmallCls = storm ? `${small} bg-[color-mix(in_oklab,var(--no)_20%,transparent)] text-no border border-[color-mix(in_oklab,var(--no)_40%,transparent)] ${hover}` : `${small} bg-nos text-no ${hover}`;

  return (
    <Link
      to={`/markets/${market.id}`}
      onClick={onOpen ? open : undefined}
      className={cardCls}
    >
      {storm && <span aria-hidden="true" className="pointer-events-none absolute inset-x-4 top-0 h-px bg-[linear-gradient(90deg,transparent,rgba(255,255,255,.5),transparent)]" />}
      <div className="flex items-start gap-3">
        <div className="flex-1 min-w-0">
          <div className={`flex items-center gap-2 text-xs font-medium mb-[5px] ${storm ? "text-[#c7d3ff]" : "text-mu"}`}>
            <span>{catLabel(market.category)}</span>
            {upcoming && <span className="px-1.5 py-px rounded-none bg-ams text-amt font-semibold text-[11px]">UPCOMING</span>}
          </div>
          <div className="text-[15px] font-semibold leading-[1.35] tracking-[-0.01em]">{market.title}</div>
        </div>
        {s.binary && (
          <div className="text-right flex-none">
            <div className="font-mono text-[22px] font-semibold tracking-[-0.04em] leading-tight"><AnimatedNumber quick>{pct(s.yes)}%</AnimatedNumber></div>
            <div className="text-[11px] text-mu">chance</div>
          </div>
        )}
      </div>

      {s.binary ? (
        <div className="grid grid-cols-2 gap-2 mt-auto">
          <span role={tradeable ? "button" : undefined} onClick={tradeable ? trade(byLabel("yes"), "YES", s.yes) : undefined} className={yesBigCls}>
            Yes <span className="font-mono"><AnimatedNumber quick>{pct(s.yes)}</AnimatedNumber></span>
          </span>
          <span role={tradeable ? "button" : undefined} onClick={tradeable ? trade(byLabel("no"), "NO", s.no) : undefined} className={noBigCls}>
            No <span className="font-mono"><AnimatedNumber quick>{pct(s.no)}</AnimatedNumber></span>
          </span>
        </div>
      ) : (
        <div className="flex flex-col gap-[7px] mt-auto">
          {(s.rows || (market.outcomes || []).slice(0, 3).map((o) => ({ id: o.id, label: o.label, pct: null }))).map((o) => (
            <div key={o.id} className="flex items-center gap-2.5 text-[13.5px]">
              <span className="flex-1 min-w-0 truncate text-tx2">{o.label}</span>
              <span className="font-mono font-semibold w-[38px] text-right"><AnimatedNumber quick>{pct(o.pct)}%</AnimatedNumber></span>
              <span role={tradeable ? "button" : undefined} onClick={tradeable ? trade(o, "YES", o.pct) : undefined} className={yesSmallCls}>Yes</span>
              <span role={tradeable ? "button" : undefined} onClick={tradeable ? trade(o, "NO", o.pct == null ? null : 100 - o.pct) : undefined} className={noSmallCls}>No</span>
            </div>
          ))}
        </div>
      )}

      <div className={`flex items-center gap-2 pt-3 text-xs ${storm ? "border-t border-white/10 text-[#aeb6d5]" : "border-t border-bd text-mu"}`}>
        <LiveDot pulse={false} color={upcoming ? "var(--am)" : "var(--yes)"} />
        <span>
          <span className={`font-mono ${storm ? "text-[#d8e2ff]" : "text-tx2"}`}><AnimatedNumber>{s.volume === null || s.volume === undefined ? "—" : fmtVol(s.volume)}</AnimatedNumber></span> PZC vol
        </span>
        <span className="ml-auto">Closes {fmtShortDate(market.endDate)}</span>
      </div>
    </Link>
  );
}

/** Cards pop in one after another; the wait is capped so a long list doesn't trickle in. */
export function MarketGrid({ children, delay = 0 }) {
  return (
    <div className="grid gap-3.5 grid-cols-[repeat(auto-fill,minmax(min(100%,340px),1fr))]">
      {Children.map(children, (child, i) => (
        <Pop key={child.key} delay={delay + Math.min(i, 8) * 0.05} className="min-w-0 flex [&>*]:flex-1">{child}</Pop>
      ))}
    </div>
  );
}

/* ── forms, buttons, notices ────────────────────────────────────────── */
export const inputCls =
  "w-full h-[46px] px-3.5 rounded-none border border-bd2 bg-sf text-tx text-[14.5px] placeholder:text-mu outline-none focus:border-pr transition-colors disabled:opacity-60";
export const textareaCls =
  "w-full px-3.5 py-3 rounded-none border border-bd2 bg-sf text-tx text-[14.5px] leading-[1.55] placeholder:text-mu outline-none focus:border-pr transition-colors resize-y";

const btnBase = "inline-flex items-center justify-center gap-2 rounded-none text-[14px] cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed";
// Main action: ink (near-white in dark mode) with a teal hover, like the landing page's button.
export const btnPrimary = `${btnBase} h-10 px-4 border-0 bg-act enabled:hover:bg-acth text-onact font-[650]`;
export const btnSecondary = `${btnBase} h-10 px-4 border border-bd2 bg-sf enabled:hover:bg-sf2 text-tx font-[550]`;
// Kept for callers; money actions now use the same ink button as everything else.
export const btnAmber = `${btnBase} h-10 px-4 border-0 bg-act enabled:hover:bg-acth text-onact font-[650]`;
export const btnDanger = `${btnBase} h-10 px-4 border-0 bg-no enabled:hover:brightness-110 text-white font-semibold`;
export const btnSmall = "!h-8 !px-3 !text-[13px] !rounded-lg";

export function Field({ label, hint, htmlFor, children }) {
  return (
    <div>
      {label && <label htmlFor={htmlFor} className="block text-[13px] text-tx2 font-medium mb-[7px]">{label}</label>}
      {children}
      {hint && <p className="mt-1.5 text-[12.5px] text-mu">{hint}</p>}
    </div>
  );
}

/** Inline banner: kind = ok | err | warn. */
export function Notice({ kind = "ok", children, onDismiss }) {
  const cls = kind === "err" ? "bg-nos text-no" : kind === "warn" ? "bg-ams text-amt" : "bg-yess text-yes";
  return (
    <div className={`flex items-start gap-3 rounded-xl px-4 py-3 text-[14px] ${cls}`}>
      <div className="flex-1 min-w-0 break-words">{children}</div>
      {onDismiss && (
        <button onClick={onDismiss} className="border-0 bg-transparent text-mu text-[13px] cursor-pointer hover:text-tx flex-none">
          Dismiss
        </button>
      )}
    </div>
  );
}

/** Status pill shared by markets, fund requests and roles. */
const STATUS_CLS = {
  ACTIVE: "bg-yess text-yes",
  APPROVED: "bg-yess text-yes",
  BUY: "bg-yess text-yes",
  PENDING: "bg-ams text-amt",
  UPCOMING: "bg-ams text-amt",
  CLOSED: "bg-sf2 text-tx2",
  RESOLVED: "bg-prs text-prt",
  ADMIN: "bg-prs text-prt",
  REJECTED: "bg-nos text-no",
  SELL: "bg-nos text-no",
};
export function StatusPill({ status }) {
  return (
    <span className={`inline-block px-[9px] py-[3px] rounded-md text-xs font-semibold whitespace-nowrap ${STATUS_CLS[status] || "bg-sf2 text-mu"}`}>
      {status}
    </span>
  );
}

export function Modal({ onClose, children, maxWidth = 420 }) {
  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[60] flex items-center justify-center p-4"
      style={{ background: "color-mix(in oklab, var(--bg) 55%, transparent)", backdropFilter: "blur(6px)" }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        className="pz-panel w-full p-[22px] shadow-lift"
        style={{ maxWidth }}
      >
        {children}
      </div>
    </div>
  );
}

/** Table header row cell classes. */
export const thCls = "px-[22px] py-2.5 text-left text-xs text-mu font-medium bg-sf2 border-y border-bd whitespace-nowrap";
export const tdCls = "px-[22px] py-3.5 text-[14px] border-b border-bd";

/** Two-tone switch used on Settings. */
export function Toggle({ on, onChange, label }) {
  return (
    <button
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className={`relative inline-flex h-6 w-[42px] flex-none items-center rounded-full p-[3px] border-0 cursor-pointer transition-colors ${on ? "bg-pr" : "bg-bd2"}`}
    >
      <span className={`block h-[18px] w-[18px] rounded-full bg-white shadow-seg transition-transform ${on ? "translate-x-[18px]" : ""}`} />
    </button>
  );
}
