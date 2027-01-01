import { type FormEvent, useState } from 'react';
import { aboutToAdd, settleAccounts } from '../lib/savedAccounts';
import { supabase } from '../lib/supabaseClient';
import Modal, { fieldInputStyle, fieldLabelStyle } from './crm/Modal';
import PasswordInput from './PasswordInput';

// Signs in to another account without signing out of this one (lib/savedAccounts.ts keeps it). AuthContext reloads the page for the new account.
export default function AddAccount({ userId, onClose }: { userId?: string | null; onClose: () => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

  const signIn = async (e: FormEvent) => {
    e.preventDefault();
    if (busy || !email.trim() || !password) return;
    setBusy(true); setProblem('');
    await aboutToAdd({ client: supabase });
    const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    settleAccounts(error ? userId : data.user?.id);
    if (!error && data.user?.id !== userId) { window.location.reload(); return; }
    setBusy(false);
    setProblem(error ? (/invalid/i.test(error.message) ? 'That email and password don’t match an account.' : error.message) : 'That is the account you are using now.');
  };
  const google = async () => {
    setBusy(true); setProblem('');
    await aboutToAdd({ client: supabase });
    const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: `${window.location.origin}/ventures/raptor/app/`, queryParams: { prompt: 'select_account' } } });
    if (error) { settleAccounts(userId); setBusy(false); setProblem(error.message); }
  };

  return (
    <Modal open onClose={onClose} title="Add another account" width={400}>
      <p style={{ margin: '0 0 14px', color: 'var(--dim)', fontSize: '0.86rem' }}>You stay signed in to this one and can switch back from the same menu.</p>
      <button type="button" className="cx-btn" style={{ width: '100%', justifyContent: 'center', marginBottom: 14 }} disabled={busy} onClick={google}>Continue with Google</button>
      <form onSubmit={signIn}>
        <label style={fieldLabelStyle} htmlFor="add-email">Email</label>
        <input id="add-email" type="email" autoComplete="username" style={fieldInputStyle} value={email} onChange={(e) => setEmail(e.target.value)} />
        <label style={fieldLabelStyle} htmlFor="add-password">Password</label>
        <PasswordInput id="add-password" autoComplete="current-password" style={fieldInputStyle} value={password} onChange={(e) => setPassword(e.target.value)} />
        {problem && <p role="alert" style={{ color: 'var(--red)', fontSize: '0.86rem', margin: '0 0 12px' }}>{problem}</p>}
        <button type="submit" className="cx-btn primary" style={{ width: '100%', justifyContent: 'center' }} disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </Modal>
  );
}
