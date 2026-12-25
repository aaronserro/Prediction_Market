import { useState } from 'react';
import { Link } from 'react-router-dom';
import AuthShell from '../components/AuthShell.jsx';
import { Field, Notice, btnPrimary, inputCls } from '../components/ui.jsx';
import { api } from '../lib/api.js';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await api.forgotPassword(email.trim());
      setSent(true);
    } catch (err) {
      setError(err.message || 'Could not request a reset link. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell title="Reset your password" subtitle="We'll email you a link and remind you of your username.">
      {sent ? (
        <Notice>
          If an account uses <strong>{email.trim()}</strong>, a reset link is on its way. It expires in 30 minutes. Check your spam folder too.
        </Notice>
      ) : (
        <form onSubmit={submit} className="flex flex-col gap-4">
          <Field label="Email" htmlFor="fp-email">
            <input id="fp-email" type="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} required className={inputCls} />
          </Field>
          {error && <Notice kind="err">{error}</Notice>}
          <button type="submit" disabled={loading} className={`${btnPrimary} !h-12 !rounded-[11px] !text-[15px] mt-1`}>
            {loading ? 'Sending…' : 'Email me a link'}
          </button>
        </form>
      )}
      <p className="mt-6 text-[14px] text-mu text-center">
        <Link to="/login" className="text-pr hover:text-prh font-medium">Back to sign in</Link>
      </p>
    </AuthShell>
  );
}
