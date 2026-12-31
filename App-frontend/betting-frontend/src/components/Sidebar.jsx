import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { ChartCandlestick, ChartPie, LayoutDashboard, LogOut, Moon, PanelLeft, Settings, ShieldCheck, Sun, Trophy, Wallet } from "lucide-react";
import { fmtPzc } from "../lib/format.js";
import { useTheme } from "../lib/theme.jsx";
import { setSidebarOpen, useIsWide, useSidebarOpen } from "../lib/useSideNav.js";
import Wordmark from "./Wordmark.jsx";

const MAIN = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/markets", label: "Markets", icon: ChartCandlestick },
  { to: "/portfolio", label: "Portfolio", icon: ChartPie },
  { to: "/leaderboard", label: "Leaderboard", icon: Trophy },
];

const rowCls = "group relative flex items-center gap-3 w-full h-10 px-3 border-0 text-[14px] text-left cursor-pointer transition-colors";
const idleCls = "bg-transparent text-tx2 font-medium hover:bg-sf2 hover:text-tx";
const iconProps = { size: 18, strokeWidth: 1.75, className: "flex-none", "aria-hidden": true };

/** A row's text: beside the icon when open, a tooltip on hover or focus when collapsed. */
function RowLabel({ open, children }) {
  return (
    <span
      className={open
        ? "flex-1 min-w-0 truncate"
        : "pointer-events-none absolute left-full ml-3 px-2.5 py-1.5 whitespace-nowrap border border-bd bg-sf text-tx text-[13px] font-medium shadow-lift opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"}
    >
      {children}
    </span>
  );
}

function NavRow({ to, label, icon, open, detail }) {
  const Icon = icon;
  const { pathname } = useLocation();
  const on = pathname === to || pathname.startsWith(to + "/");
  return (
    <li>
      <Link to={to} aria-current={on ? "page" : undefined} className={`${rowCls} ${on ? "bg-prs text-prt font-semibold" : idleCls}`}>
        <Icon {...iconProps} />
        <RowLabel open={open}>{label}{!open && detail ? ` · ${detail}` : ""}</RowLabel>
        {open && detail && <span className="font-mono text-[12.5px] font-medium text-mu">{detail}</span>}
      </Link>
    </li>
  );
}

function Group({ title, open, children }) {
  return (
    <div>
      {open
        ? <div className="px-3 pb-1.5 text-[12px] font-medium text-mu">{title}</div>
        : <div className="mx-2 mb-2 border-t border-bd first:border-t-0" />}
      <ul aria-label={title} className="m-0 p-0 list-none flex flex-col gap-1">{children}</ul>
    </div>
  );
}

/** Signed-in navigation from 1024px wide. It collapses to a strip of icons; below 1280px it
    starts collapsed and opens over the page, so the page keeps its width. */
export default function Sidebar({ user, isAdmin, balance, onLogout }) {
  const { pathname } = useLocation();
  const { theme, toggle: toggleTheme } = useTheme();
  const wide = useIsWide();
  const savedOpen = useSidebarOpen();
  const [overlayOpen, setOverlayOpen] = useState(false);
  const open = wide ? savedOpen : overlayOpen;
  const ThemeIcon = theme === "dark" ? Sun : Moon;

  useEffect(() => { setOverlayOpen(false); }, [pathname, wide]);
  useEffect(() => {
    if (!overlayOpen) return;
    const onKey = (e) => { if (e.key === "Escape") setOverlayOpen(false); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [overlayOpen]);

  const toggle = () => (wide ? setSidebarOpen(!savedOpen) : setOverlayOpen((v) => !v));

  return (
    <>
      {!wide && overlayOpen && <div aria-hidden onClick={() => setOverlayOpen(false)} className="hidden lg:block fixed inset-0 z-40 bg-black/40" />}
      <aside
        className={`hidden lg:flex fixed inset-y-0 left-0 z-50 flex-col border-r border-bd bg-[color-mix(in_oklab,var(--sf)_88%,transparent)] backdrop-blur-md transition-[width] duration-200 motion-reduce:transition-none [@media(max-height:560px)]:overflow-y-auto ${open ? "w-60" : "w-16"}`}
      >
        <div className={`flex items-center border-b border-bd flex-none ${open ? "h-16 px-3 justify-between" : "flex-col gap-2 py-3"}`}>
          <Link to="/dashboard" aria-label="Pryzm home" className="flex items-center gap-2.5 text-tx">
            <img src="/pryzm-logo-mark.png" alt="" className="w-9 h-9 block" />
            {open && <Wordmark height={18} title="Pryzm" />}
          </Link>
          <button
            onClick={toggle}
            aria-label={open ? "Collapse sidebar" : "Expand sidebar"}
            aria-expanded={open}
            className="w-9 h-9 flex items-center justify-center border-0 bg-transparent text-mu cursor-pointer hover:bg-sf2 hover:text-tx"
          >
            <PanelLeft {...iconProps} />
          </button>
        </div>

        <nav aria-label="Main" className={`flex-1 flex flex-col gap-5 py-4 ${open ? "px-3" : "px-[11px]"}`}>
          <Group title="Platform" open={open}>
            {MAIN.map((item) => <NavRow key={item.to} {...item} open={open} />)}
          </Group>
          <Group title="Account" open={open}>
            <NavRow to="/wallet" label="Wallet" icon={Wallet} open={open} detail={balance === null ? "" : `${fmtPzc(balance)} PZC`} />
            <NavRow to="/settings" label="Settings" icon={Settings} open={open} />
            {isAdmin && <NavRow to="/admin" label="Admin" icon={ShieldCheck} open={open} />}
          </Group>
        </nav>

        <div className={`flex-none border-t border-bd py-3 flex flex-col gap-1 ${open ? "px-3" : "px-[11px]"}`}>
          <button onClick={toggleTheme} className={`${rowCls} ${idleCls}`}>
            <ThemeIcon {...iconProps} />
            <RowLabel open={open}>{theme === "dark" ? "Light theme" : "Dark theme"}</RowLabel>
          </button>
          <button onClick={onLogout} className={`${rowCls} ${idleCls}`}>
            <LogOut {...iconProps} />
            <RowLabel open={open}>Sign out</RowLabel>
          </button>
          <div className={`mt-1 flex items-center gap-2.5 min-w-0 ${open ? "px-2" : "justify-center"}`} title={user.username}>
            <span className="w-8 h-8 flex-none rounded-full bg-prs text-prt flex items-center justify-center text-[13px] font-[650]">
              {user.username.charAt(0).toUpperCase()}
            </span>
            {open && <span className="truncate text-[14px] font-semibold">{user.username}</span>}
          </div>
        </div>
      </aside>
    </>
  );
}
