import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from './AuthContext.jsx';
import AuthShell from '../components/AuthShell.jsx';
import { Field, Notice, btnPrimary, inputCls } from '../components/ui.jsx';
import { api } from '../lib/api.js';
import { linkToken } from '../lib/linkToken.js';

export default function ResetPassword() {
  const token = linkToken(useLocation().hash);
  const { refresh } = useAuth();
  const [form, setForm] = useState({ password: '', confirm: '' });
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (form.password !== form.confirm) {
      setError("Passwords don't match.");
      return;
    }
    setLoading(true);
    try {
      await api.resetPassword(token, form.password);
      setDone(true);
      await refresh(); // Any session in this browser was just signed out.
    } catch (err) {
      setError(err.message || 'Could not reset your password. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  return (
    <AuthShell title="Choose a new password" subtitle="This signs you out on every device.">
      {done ? (
        <>
          <Notice>Your password has been changed.</Notice>
          <Link to="/login" className={`${btnPrimary} w-full !h-12 !rounded-[11px] !text-[15px] mt-5`}>Sign in</Link>
        </>
      ) : !token ? (
        <Notice kind="err">This link is incomplete. Open it again from your email or request a new one.</Notice>
      ) : (
        <form onSubmit={submit} className="flex flex-col gap-4">
          <Field label="New password" hint="At least 10 characters" htmlFor="rp-password">
            <input id="rp-password" type="password" autoComplete="new-password" minLength={10} maxLength={72} value={form.password} onChange={set('password')} required className={inputCls} />
          </Field>
          <Field label="Confirm new password" htmlFor="rp-confirm">
            <input id="rp-confirm" type="password" autoComplete="new-password" value={form.confirm} onChange={set('confirm')} required className={inputCls} />
          </Field>
          {error && <Notice kind="err">{error}</Notice>}
          <button type="submit" disabled={loading} className={`${btnPrimary} !h-12 !rounded-[11px] !text-[15px] mt-1`}>
            {loading ? 'Saving…' : 'Change password'}
          </button>
        </form>
      )}
      {!done && (
        <p className="mt-6 text-[14px] text-mu text-center">
          <Link to="/forgot-password" className="text-pr hover:text-prh font-medium">Request a new link</Link>
        </p>
      )}
    </AuthShell>
  );
}
