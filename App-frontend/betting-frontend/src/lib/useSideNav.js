import { useSyncExternalStore } from "react";
import { useLocation } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.jsx";

// These render their own header through AuthShell.
export const AUTH_PAGES = ["/login", "/signup", "/forgot-password", "/reset-password", "/verify-email"];

/** True on pages with the side nav: signed in, outside the auth, admin and /storm-test pages.
    It shows from 1024px wide (Tailwind's lg); narrower screens keep the top bar and its menu. */
export function useSideNav() {
  const { user } = useAuth();
  const { pathname } = useLocation();
  return !!user && !AUTH_PAGES.includes(pathname) && !pathname.startsWith("/admin") && !pathname.startsWith("/storm-test");
}

/* The sidebar's open state is shared: the sidebar sets its width by it, the page its left margin. */
const KEY = "pryzm-sidebar";
const listeners = new Set();
let open = true;
try { open = localStorage.getItem(KEY) !== "collapsed"; } catch { /* storage unavailable */ }

const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
export const useSidebarOpen = () => useSyncExternalStore(subscribe, () => open);
export function setSidebarOpen(next) {
  open = next;
  try { localStorage.setItem(KEY, next ? "open" : "collapsed"); } catch { /* storage unavailable */ }
  listeners.forEach((fn) => fn());
}

/** True from 1280px (Tailwind's xl), where an open sidebar pushes the page over instead of covering it. */
const wideQuery = window.matchMedia("(min-width: 1280px)");
const subscribeWide = (fn) => { wideQuery.addEventListener("change", fn); return () => wideQuery.removeEventListener("change", fn); };
export const useIsWide = () => useSyncExternalStore(subscribeWide, () => wideQuery.matches);
