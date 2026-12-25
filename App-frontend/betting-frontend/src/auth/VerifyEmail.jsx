import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from './AuthContext.jsx';
import AuthShell from '../components/AuthShell.jsx';
import { Notice, btnPrimary } from '../components/ui.jsx';
import { api } from '../lib/api.js';
import { linkToken } from '../lib/linkToken.js';

/**
 * Needs a click on purpose: email security scanners open links automatically
 * and would otherwise use up the single-use token before the person does.
 */
export default function VerifyEmail() {
  const token = linkToken(useLocation().hash);
  const { user, refresh } = useAuth();
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const confirm = async () => {
    setError('');
    setLoading(true);
    try {
      await api.verifyEmail(token);
      setDone(true);
      await refresh();
    } catch (err) {
      setError(err.message || 'Could not confirm your email. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const big = `${btnPrimary} w-full !h-12 !rounded-[11px] !text-[15px]`;

  return (
    <AuthShell title="Confirm your email" subtitle="One click and you're done.">
      <div className="flex flex-col gap-5">
        {done ? (
          <>
            <Notice>Your email is confirmed.</Notice>
            <Link to={user ? '/dashboard' : '/login'} className={big}>{user ? 'Go to dashboard' : 'Sign in'}</Link>
          </>
        ) : !token ? (
          <Notice kind="err">This link is incomplete. Open it again from your email.</Notice>
        ) : (
          <>
            {error && <Notice kind="err">{error} You can send another from Settings.</Notice>}
            <button onClick={confirm} disabled={loading} className={big}>{loading ? 'Confirming…' : 'Confirm email'}</button>
          </>
        )}
      </div>
    </AuthShell>
  );
}
