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
