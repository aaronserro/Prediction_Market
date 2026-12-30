import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useAuth } from "../auth/AuthContext.jsx";
import { getJSON } from "./markets.js";

const WalletCtx = createContext(null);

export const userIdOf = (user) => user?.userId ?? user?.id ?? null;

/** Shares the signed-in user's wallet balance in backend cents across the app. */
export function WalletProvider({ children }) {
  const { user } = useAuth();
  const userId = userIdOf(user);
  const [wallet, setWallet] = useState(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false); // the last load failed

  const refresh = useCallback(async () => {
    if (!userId) { setWallet(null); setFailed(false); return null; }
    setLoading(true);
    try {
      const w = await getJSON(`/api/v1/users/${userId}/wallet`);
      setWallet(w);
      setFailed(false);
      return w;
    } catch {
      setFailed(true);
      return null;
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => { refresh(); }, [refresh]);

  const balance = wallet ? Number(wallet.balanceCents) || 0 : null;

  return (
    <WalletCtx.Provider value={{ wallet, balance, loading, failed, refresh }}>
      {children}
    </WalletCtx.Provider>
  );
}

export function useWallet() {
  const ctx = useContext(WalletCtx);
  if (!ctx) throw new Error("useWallet must be used within WalletProvider");
  return ctx;
}
