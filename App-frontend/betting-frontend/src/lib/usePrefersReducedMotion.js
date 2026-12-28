import { useSyncExternalStore } from "react";

/** True while the user has asked the OS for reduced motion; updates if they change it. */
const REDUCED = "(prefers-reduced-motion: reduce)";
export function usePrefersReducedMotion() {
  return useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia(REDUCED);
      mq.addEventListener("change", cb);
      return () => mq.removeEventListener("change", cb);
    },
    () => window.matchMedia(REDUCED).matches
  );
}
