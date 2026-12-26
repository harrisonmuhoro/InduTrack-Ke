import { useState } from 'react';
import { AlertTriangle, CheckCircle2, KeyRound } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import api, { apiOrigin } from '../axios';

export default function SupervisorInvitationAcceptance() {
  const location = useLocation();
  const navigate = useNavigate();
  const token = new URLSearchParams(location.search).get('token') || '';
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [accepted, setAccepted] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    if (saving) return;
    setError('');
    setFieldErrors({});

    if (!token) {
      setError('This invitation link is missing its token. Request a new invitation from the company.');
      return;
    }
    if (password !== confirmation) {
      setFieldErrors({ password_confirmation: ['Passwords do not match.'] });
      return;
    }

    setSaving(true);
    try {
      await api.get('/sanctum/csrf-cookie', { baseURL: apiOrigin });
      await api.post('/auth/supervisor-invitations/accept', {
        token,
        name: name.trim() || null,
        password,
        password_confirmation: confirmation,
      });
      setAccepted(true);
    } catch (err) {
      setFieldErrors(err.response?.data?.errors || {});
      setError(err.response?.data?.message || 'Unable to accept this invitation.');
    } finally {
      setSaving(false);
    }
  };

  if (accepted) {
    return (
      <main className="min-h-screen bg-[#064D37] flex items-center justify-center p-4">
        <section className="bg-white rounded-xl shadow-xl max-w-md w-full p-8 text-center space-y-4">
          <CheckCircle2 className="w-12 h-12 mx-auto text-emerald-600" />
          <h1 className="text-xl font-bold text-on-surface">Invitation accepted</h1>
          <p className="text-sm text-on-surface-variant">Your supervisor account is ready. Sign in to continue.</p>
          <button type="button" onClick={() => navigate('/login')} className="w-full rounded-lg bg-[#064D37] px-4 py-2.5 text-sm font-semibold text-white">
            Go to sign in
          </button>
        </section>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#064D37] flex items-center justify-center p-4">
      <section className="bg-white rounded-xl shadow-xl max-w-md w-full p-6 sm:p-8">
        <div className="text-center mb-6">
          <KeyRound className="w-10 h-10 mx-auto text-[#064D37] mb-3" />
          <h1 className="text-xl font-bold text-on-surface">Accept supervisor invitation</h1>
          <p className="text-sm text-on-surface-variant mt-1">Set your password to activate your Industry Supervisor account.</p>
        </div>
        {error && <div role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-900 flex gap-2"><AlertTriangle className="w-4 h-4 shrink-0" /><span>{error}</span></div>}
        <form onSubmit={submit} className="space-y-4" noValidate>
          <div>
            <label htmlFor="invitation-name" className="block text-sm font-medium mb-1">Name (optional)</label>
            <input id="invitation-name" value={name} onChange={(e) => setName(e.target.value)} className="w-full rounded-lg border border-border px-3 py-2 text-sm" />
          </div>
          <div>
            <label htmlFor="invitation-password" className="block text-sm font-medium mb-1">Password</label>
            <input id="invitation-password" type="password" minLength={8} required value={password} onChange={(e) => setPassword(e.target.value)} className="w-full rounded-lg border border-border px-3 py-2 text-sm" />
            {fieldErrors.password?.[0] && <p className="text-xs text-red-600 mt-1">{fieldErrors.password[0]}</p>}
          </div>
          <div>
            <label htmlFor="invitation-password-confirmation" className="block text-sm font-medium mb-1">Confirm password</label>
            <input id="invitation-password-confirmation" type="password" required value={confirmation} onChange={(e) => setConfirmation(e.target.value)} className="w-full rounded-lg border border-border px-3 py-2 text-sm" />
            {fieldErrors.password_confirmation?.[0] && <p className="text-xs text-red-600 mt-1">{fieldErrors.password_confirmation[0]}</p>}
          </div>
          <button type="submit" disabled={saving} className="w-full rounded-lg bg-[#064D37] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60">{saving ? 'Activating...' : 'Accept invitation'}</button>
        </form>
      </section>
    </main>
  );
}
