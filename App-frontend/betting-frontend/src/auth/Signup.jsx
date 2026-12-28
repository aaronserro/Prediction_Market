import { Link } from 'react-router-dom';
import AuthShell from '../components/AuthShell.jsx';
import { btnPrimary } from '../components/ui.jsx';

export default function Signup() {
  return (
    <AuthShell title="Sign-ups are temporarily paused" subtitle="Existing users can still sign in.">
      <p className="text-[14px] leading-[1.6] text-mu text-center">
        New account registration is currently unavailable. Please try again later.
      </p>
      <Link to="/login" className={`${btnPrimary} mt-6 w-full !h-12 !rounded-[11px] !text-[15px]`}>
        Back to sign in
      </Link>
    </AuthShell>
  );
}
