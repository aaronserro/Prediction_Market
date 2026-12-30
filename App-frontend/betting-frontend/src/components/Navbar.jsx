import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { ChartCandlestick, ChartPie, LayoutDashboard, Moon, Sun, Trophy, Wallet } from "lucide-react";
import { useAuth } from "../auth/AuthContext.jsx";
import { useWallet } from "../lib/wallet.jsx";
import { fmtPzc } from "../lib/format.js";
import { AUTH_PAGES, useSideNav } from "../lib/useSideNav.js";
import { Coin } from "./ui.jsx";
import { AnimatedNumber } from "./motionComponents/AnimatedNumber.jsx";
import ThemeToggle from "./ThemeToggle.jsx";
import Wordmark from "./Wordmark.jsx";
import { useTheme } from "../lib/theme.jsx";
import { Dock, DockIcon, DockItem, DockLabel } from "./motionComponents/Dock.jsx";
import { AnimatedBackground } from "./motionComponents/AnimatedBackground.jsx";
import { tabSpring } from "./motionComponents/transitions.js";

const LINKS = [
  { to: "/dashboard", label: "Dashboard" },
  { to: "/markets", label: "Markets" },
  { to: "/portfolio", label: "Portfolio" },
  { to: "/leaderboard", label: "Leaderboard" },
];

// What signed-out visitors can open without an account.
const GUEST_LINKS = [
  { to: "/markets", label: "Markets" },
];

const isActive = (pathname, to) => pathname === to || pathname.startsWith(to + "/");

function SearchBox() {
  const nav = useNavigate();
  const { pathname } = useLocation();
  const [params] = useSearchParams();
  const [q, setQ] = useState("");

  // Mirror the Markets page query so the box reflects the current search.
  useEffect(() => {
    setQ(pathname === "/markets" ? params.get("q") || "" : "");
  }, [pathname, params]);

  const submit = (e) => {
    e.preventDefault();
    const term = q.trim();
    nav(term ? `/markets?q=${encodeURIComponent(term)}` : "/markets");
  };

  return (
    <form
      onSubmit={submit}
      className="flex-[1_1_0] max-w-[420px] min-w-[38px] h-[38px] overflow-hidden flex flex-wrap content-start gap-x-2.5 px-3 rounded-none bg-sf2 border border-bd text-mu text-[14px]"
    >
      <button type="submit" aria-label="Search markets" className="h-9 flex items-center flex-none bg-transparent border-0 p-0 text-mu cursor-pointer">
        <span className="block w-[11px] h-[11px] rounded-full border-[1.6px] border-current" />
      </button>
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search markets"
        className="h-9 flex-[1_0_100px] min-w-0 bg-transparent border-0 outline-none text-tx placeholder:text-mu"
      />
    </form>
  );
}

/** Open state for a menu that closes on an outside click or Escape. `ref` goes around the button and the menu. */
function useMenu() {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return;
    const close = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return { open, setOpen, ref };
}

function AccountMenu({ user, isAdmin, onLogout, onClose, className }) {
  const item = "block w-full text-left px-3 py-2 text-[14px] text-tx2 hover:bg-sf2 hover:text-tx";
  return (
    <div className={`absolute w-48 py-1 bg-sf border border-bd rounded-xl shadow-lift z-50 ${className}`}>
      <div className="px-3 py-2 text-[13px] text-mu truncate">{user.username}</div>
      <div className="border-t border-bd my-1" />
      <Link to="/wallet" className={item} onClick={onClose}>Wallet</Link>
      <Link to="/settings" className={item} onClick={onClose}>Settings</Link>
      {isAdmin && <Link to="/admin" className={item} onClick={onClose}>Admin</Link>}
      <div className="border-t border-bd my-1" />
      <button onClick={() => { onClose(); onLogout(); }} className={`${item} bg-transparent border-0 cursor-pointer text-no hover:text-no`}>
        Sign out
      </button>
    </div>
  );
}

/** The top bar's account button and its menu. */
function UserMenu({ user, isAdmin, onLogout }) {
  const { open, setOpen, ref } = useMenu();
  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((v) => !v)}
        aria-label="Account menu"
        aria-expanded={open}
        className="flex items-center gap-1.5 pl-1.5 pr-1 h-9 bg-transparent border-0 cursor-pointer"
      >
        <span className="w-[30px] h-[30px] rounded-full bg-prs text-prt flex items-center justify-center text-[13px] font-[650]">
          {user.username.charAt(0).toUpperCase()}
        </span>
        <span className="hidden sm:block w-1.5 h-1.5 border-r-[1.5px] border-b-[1.5px] border-mu rotate-45 -translate-y-0.5" />
      </button>
      {open && <AccountMenu user={user} isAdmin={isAdmin} onLogout={onLogout} onClose={() => setOpen(false)} className="right-0 mt-1.5" />}
    </div>
  );
}

const dockIcon = { className: "w-full h-full", strokeWidth: 1.75 };
const DOCK_ICONS = {
  "/dashboard": <LayoutDashboard {...dockIcon} />,
  "/markets": <ChartCandlestick {...dockIcon} />,
  "/portfolio": <ChartPie {...dockIcon} />,
  "/leaderboard": <Trophy {...dockIcon} />,
};
// Fills its dock item, so the whole circle is clickable.
const dockTarget = "absolute inset-0 flex items-center justify-center rounded-full border-0 bg-transparent p-0 cursor-pointer text-inherit";
const dockItem = "bg-sf2 text-tx2 hover:text-tx";

function DockNavLink({ to, hint, icon, on }) {
  return (
    <DockItem className={on ? "bg-pr text-bg" : dockItem}>
      <Link to={to} aria-label={hint} aria-current={on ? "page" : undefined} className={dockTarget}>
        <DockIcon>{icon}</DockIcon>
      </Link>
      <DockLabel>{hint}</DockLabel>
    </DockItem>
  );
}

function DockAccount({ user, isAdmin, onLogout }) {
  const { open, setOpen, ref } = useMenu();
  return (
    <DockItem className="bg-prs text-prt">
      <div ref={ref}>
        <button onClick={() => setOpen((v) => !v)} aria-label="Account menu" aria-expanded={open} className={dockTarget}>
          <DockIcon className="[container-type:size]">
            <span className="text-[80cqh] leading-none font-[650]">{user.username.charAt(0).toUpperCase()}</span>
          </DockIcon>
        </button>
        {open && <AccountMenu user={user} isAdmin={isAdmin} onLogout={onLogout} onClose={() => setOpen(false)} className="left-full bottom-0 ml-3" />}
      </div>
      {!open && <DockLabel>{user.username}</DockLabel>}
    </DockItem>
  );
}

/** Signed-in navigation on wide screens: an Apple-style dock down the left side, whose icons grow under the pointer. */
function SideNav({ user, isAdmin, balance, onLogout }) {
  const { pathname } = useLocation();
  const { theme, toggle } = useTheme();
  const themeLabel = theme === "dark" ? "Light theme" : "Dark theme";
  const ThemeIcon = theme === "dark" ? Sun : Moon;
  return (
    <aside className="hidden lg:flex pointer-events-none fixed inset-y-0 left-3 z-40 flex-col justify-center">
      <Link to="/dashboard" aria-label="Pryzm home" className="pointer-events-auto absolute top-5 left-3 [@media(max-height:639px)]:hidden">
        <img src="/pryzm-logo-mark.png" alt="" className="w-11 h-11 block" />
      </Link>
      <Dock className="pointer-events-auto border border-bd bg-[color-mix(in_oklab,var(--sf)_80%,transparent)] backdrop-blur-md">
        <nav aria-label="Main" className="contents">
          {LINKS.map(({ to, label }) => (
            <DockNavLink key={to} to={to} hint={label} icon={DOCK_ICONS[to]} on={isActive(pathname, to)} />
          ))}
          <div className="w-11 border-t border-bd" />
          <DockNavLink
            to="/wallet"
            hint={balance === null ? "Wallet · Add funds" : `Wallet · ${fmtPzc(balance)} PZC · Add funds`}
            icon={<Wallet {...dockIcon} />}
            on={isActive(pathname, "/wallet")}
          />
        </nav>
        <DockItem className={dockItem}>
          <button onClick={toggle} aria-label={themeLabel} className={dockTarget}>
            <DockIcon><ThemeIcon {...dockIcon} /></DockIcon>
          </button>
          <DockLabel>{themeLabel}</DockLabel>
        </DockItem>
        <DockAccount user={user} isAdmin={isAdmin} onLogout={onLogout} />
      </Dock>
    </aside>
  );
}

export default function Navbar() {
  const { user, logout } = useAuth();
  const { balance } = useWallet();
  const nav = useNavigate();
  const { pathname } = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const sideNav = useSideNav();

  useEffect(() => { setMobileOpen(false); }, [pathname]);

  const roles = user?.roles ?? [];
  const isAdmin = roles.includes("ROLE_ADMIN") || roles.includes("ADMIN");

  if (AUTH_PAGES.includes(pathname)) return null;
  if (pathname.startsWith("/admin")) return null;

  // The landing page (signed out) draws its own "Log in" link over its scene.
  if (pathname === "/" && !user) return null;

  // /storm-test keeps the see-through bar over the storm.
  const storm = pathname === "/storm-test" || pathname.startsWith("/storm-test/");

  const onLogout = async () => {
    await logout();
    nav("/login");
  };

  return (
    <>
    {sideNav && <SideNav user={user} isAdmin={isAdmin} balance={balance} onLogout={onLogout} />}
    <header
      data-theme={storm ? "dark" : undefined}
      className={`sticky top-0 z-40 border-b ${sideNav ? "lg:hidden" : ""} ${storm ? "bg-black/25 border-white/10 backdrop-blur-md text-tx" : "bg-[color-mix(in_oklab,var(--sf)_80%,transparent)] backdrop-blur-md border-bd"}`}
    >
      {/* Three columns so the logo sits in the exact centre: search and links | logo | account. */}
      <div className="max-w-page mx-auto px-4 sm:px-6 h-[60px] grid grid-cols-[1fr_auto_1fr] items-center gap-3 sm:gap-4 min-w-0">
        <div className="flex items-center gap-4 min-w-0">
        <SearchBox />

        {(
          <nav className={`${user ? "hidden lg:flex" : "hidden sm:flex"} items-center flex-none`}>
            <AnimatedBackground
              defaultValue={(user ? LINKS : GUEST_LINKS).find(({ to }) => isActive(pathname, to))?.to}
              className="rounded-lg bg-prs"
              transition={tabSpring}
              enableHover
            >
              {(user ? LINKS : GUEST_LINKS).map(({ to, label }) => {
                const on = isActive(pathname, to);
                return (
                  <Link
                    key={to}
                    to={to}
                    data-id={to}
                    className={`flex-none items-center whitespace-nowrap px-2 py-[7px] rounded-lg text-[14px] transition-colors duration-300 ${
                      on ? "text-tx font-semibold" : "text-mu font-medium"
                    } data-[checked=true]:text-prt`}
                  >
                    {label}
                  </Link>
                );
              })}
            </AnimatedBackground>
          </nav>
        )}

        </div>

        <Link to={user ? "/dashboard" : "/"} aria-label="Pryzm home" className="flex items-center gap-2.5 flex-none text-tx justify-self-center">
          {/* The prism from storm/pryzm-logo.png (cut out on a transparent background as pryzm-logo-mark.png). */}
          <img src="/pryzm-logo-mark.png" alt="" className="w-9 h-9 block" />
          <Wordmark height={19} title="Pryzm" className="hidden sm:block" />
        </Link>

        <div className="flex items-center justify-end gap-2 min-w-0">
          <div className={user ? "contents" : "hidden sm:contents"}><ThemeToggle /></div>
          {user ? (
            <>
              <Link
                to="/wallet"
                className="hidden sm:flex items-center gap-2 h-9 px-3 rounded-none border border-bd text-tx hover:bg-sf2"
              >
                <Coin />
                <span className="font-mono text-[14px] font-semibold tracking-[-0.02em]"><AnimatedNumber>{balance === null ? "—" : fmtPzc(balance)}</AnimatedNumber></span>
              </Link>
              <Link
                to="/wallet"
                className="hidden md:flex h-9 px-3.5 rounded-none bg-act hover:bg-acth text-onact text-[14px] font-semibold items-center"
              >
                Add funds
              </Link>
              <UserMenu user={user} isAdmin={isAdmin} onLogout={onLogout} />
              <button
                onClick={() => setMobileOpen((v) => !v)}
                aria-label="Toggle menu"
                className="lg:hidden w-9 h-9 rounded-none border border-bd bg-sf text-tx2 flex items-center justify-center cursor-pointer p-0"
              >
                <svg className="w-[18px] h-[18px]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  {mobileOpen
                    ? <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    : <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />}
                </svg>
              </button>
            </>
          ) : (
            <>
              <Link to="/login" className="h-9 px-2.5 sm:px-3.5 rounded-none text-tx2 hover:text-tx text-[14px] font-medium flex items-center whitespace-nowrap">
                Log in
              </Link>
            </>
          )}
        </div>
      </div>

      {mobileOpen && user && (
        <div className="lg:hidden border-t border-bd bg-sf">
          <div className="max-w-page mx-auto px-6 py-3 flex flex-col gap-1">
            {LINKS.map(({ to, label }) => (
              <Link
                key={to}
                to={to}
                className={`px-3 py-2.5 rounded-lg text-[14px] ${
                  isActive(pathname, to) ? "bg-sf2 text-tx font-semibold" : "text-tx2 font-medium hover:bg-sf2"
                }`}
              >
                {label}
              </Link>
            ))}
            <Link to="/wallet" className="sm:hidden flex items-center justify-between px-3 py-2.5 rounded-lg text-[14px] text-tx2 hover:bg-sf2">
              <span>Wallet</span>
              <span className="flex items-center gap-2 font-mono text-tx"><Coin /><AnimatedNumber>{balance === null ? "—" : fmtPzc(balance)}</AnimatedNumber></span>
            </Link>
          </div>
        </div>
      )}
    </header>
    </>
  );
}
