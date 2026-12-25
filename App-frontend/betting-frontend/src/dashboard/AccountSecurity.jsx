import { useState } from "react";
import { useAuth } from "../auth/AuthContext.jsx";
import { Field, Notice, btnPrimary, btnSecondary, inputCls } from "../components/ui.jsx";
import { api } from "../lib/api.js";

const EMPTY = { current: "", next: "", confirm: "" };

export function EmailVerification() {
  const { user } = useAuth();
  const [state, setState] = useState({ busy: false, sent: false, error: "" });
  if (!user?.email) return null;

  const resend = async () => {
    setState({ busy: true, sent: false, error: "" });
    try {
      await api.resendVerification();
      setState({ busy: false, sent: true, error: "" });
    } catch (err) {
      setState({ busy: false, sent: false, error: err.message || "Could not send the email." });
    }
  };

  return (
    <div className="py-4 border-b border-bd flex flex-col gap-3">
      <div className="flex items-center justify-between gap-6">
        <div className="min-w-0">
          <div className="text-[14.5px] font-[550]">Email verification</div>
          <div className="text-[13px] text-mu mt-0.5">
            {user.emailVerified ? "Your email is confirmed" : "Confirm your email so you can always recover your account"}
          </div>
        </div>
        {user.emailVerified
          ? <span className="text-[13px] font-semibold text-yes">Verified</span>
          : <button onClick={resend} disabled={state.busy} className={`${btnSecondary} flex-none`}>{state.busy ? "Sending…" : "Send link"}</button>}
      </div>
      {state.sent && <Notice>Link sent to {user.email}. It expires in 24 hours.</Notice>}
      {state.error && <Notice kind="err">{state.error}</Notice>}
    </div>
  );
}

export function ChangePassword() {
  const { refresh } = useAuth();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  const toggle = () => {
    setOpen(!open);
    setForm(EMPTY);
    setError("");
    setDone(false);
  };

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    if (form.next !== form.confirm) {
      setError("New passwords don't match.");
      return;
    }
    setBusy(true);
    try {
      await api.changePassword(form.current, form.next);
      setForm(EMPTY);
      setOpen(false);
      setDone(true);
      await refresh();
    } catch (err) {
      setError(err.message || "Could not change your password.");
    } finally {
      setBusy(false);
    }
  };

  const input = (key, label, autoComplete, extra = {}) => (
    <Field label={label} htmlFor={`cp-${key}`}>
      <input id={`cp-${key}`} type="password" autoComplete={autoComplete} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} required className={inputCls} {...extra} />
    </Field>
  );

  return (
    <div className="py-4 flex flex-col gap-4">
      <div className="flex items-center justify-between gap-6">
        <div className="min-w-0">
          <div className="text-[14.5px] font-[550]">Password</div>
          <div className="text-[13px] text-mu mt-0.5">Changing it signs you out on your other devices</div>
        </div>
        <button onClick={toggle} className={`${btnSecondary} flex-none`}>{open ? "Cancel" : "Change password"}</button>
      </div>
      {done && <Notice>Your password has been changed.</Notice>}
      {open && (
        <form onSubmit={submit} className="flex flex-col gap-4 sm:max-w-sm">
          {input("current", "Current password", "current-password")}
          {input("next", "New password (at least 10 characters)", "new-password", { minLength: 10, maxLength: 72 })}
          {input("confirm", "Confirm new password", "new-password")}
          {error && <Notice kind="err">{error}</Notice>}
          <button type="submit" disabled={busy} className={btnPrimary}>{busy ? "Saving…" : "Save password"}</button>
        </form>
      )}
    </div>
  );
}
