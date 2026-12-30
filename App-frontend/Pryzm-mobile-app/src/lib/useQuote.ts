import { useCallback, useEffect, useState } from "react";
import { apiErrorMessage } from "../services/api/client";
import { useStore } from "../store/AppStore";

/** Debounced server quote, in cents, for buying `shares`. A new `version` forces a fresh quote. */
export function useQuote(marketId: string, outcomeId: string, shares: number, version: string | number, enabled = true) {
  const { loadQuote } = useStore();
  const [attempt, setAttempt] = useState(0);
  const [quote, setQuote] = useState<{ key: string; cents: number | null; error: string | null } | null>(null);
  const key = `${marketId}:${outcomeId}:${shares}:${version}:${attempt}`;

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    const timer = setTimeout(() => {
      loadQuote(marketId, outcomeId, shares)
        .then((cents) => { if (active) setQuote({ key, cents, error: null }); })
        .catch((error: unknown) => { if (active) setQuote({ key, cents: null, error: apiErrorMessage(error) }); });
    }, 350);
    return () => { active = false; clearTimeout(timer); };
  }, [enabled, key, loadQuote, marketId, outcomeId, shares]);

  const refresh = useCallback(() => setAttempt((n) => n + 1), []);
  const current = quote?.key === key ? quote : null;
  return { cents: current?.cents ?? null, error: current?.error ?? null, refresh };
}
