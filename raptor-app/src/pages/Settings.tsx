import PasswordInput from '../components/PasswordInput';
import type React from 'react';
import { useState } from 'react';
import { useCurrency } from '../hooks/CurrencyContext';
import { useOrg } from '../hooks/OrgContext';
import { useAuth } from '../hooks/AuthContext';
import { supabase } from '../lib/supabaseClient';
import { COUNTRIES } from '../lib/currency';
import TeamSection from '../components/team/TeamSection';
import MemberName from '../components/team/MemberName';
import SecurityCard from '../components/team/SecurityCard';
import PlanCard from '../components/PlanCard';

const cardStyle: React.CSSProperties = {
  background: 'var(--surface)',
  border: '1px solid var(--border)',
  borderRadius: '6px',
  padding: '1.6rem',
};

// Optional: lets someone who signed in with Google or an email link also use
// a password - needed for the Raptor desktop app, which signs in with email
// and password only.
function NameCard() {
  const { user } = useAuth();
  if (!user?.email) return null;
  return (
    <div style={cardStyle}>
      <div style={{ fontSize: '0.8rem', color: 'var(--white)', fontWeight: 'bold', marginBottom: '0.4rem' }}>Your name</div>
      <div style={{ fontSize: '0.76rem', color: 'var(--dim)', marginBottom: '0.9rem' }}>What your team sees next to your tasks, deals and calls, instead of your email.</div>
      <MemberName userId={user.id} email={user.email} canEdit />
    </div>
  );
}

function PasswordCard() {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    if (password.length < 8) { setMessage({ ok: false, text: 'Use at least 8 characters.' }); return; }
    if (password !== confirm) { setMessage({ ok: false, text: 'The two passwords don’t match.' }); return; }
    setSaving(true);
    const { error } = await supabase.auth.updateUser({ password });
    setSaving(false);
    if (error) { setMessage({ ok: false, text: error.message }); return; }
    setPassword('');
    setConfirm('');
    setMessage({ ok: true, text: 'Password saved. You can now sign in with your email and password, including on the desktop app.' });
  }

  const inputStyle: React.CSSProperties = {
    width: '100%', padding: '0.65rem 0.8rem', background: 'var(--surface2)', border: '1px solid var(--border)',
    color: 'var(--white)', fontFamily: 'inherit', fontSize: '0.84rem', borderRadius: '4px', marginBottom: '0.8rem',
  };

  return (
    <form style={cardStyle} onSubmit={handleSave}>
      <div style={{ fontSize: '0.8rem', color: 'var(--white)', fontWeight: 'bold', marginBottom: '0.4rem' }}>Sign-in password</div>
      <div style={{ fontSize: '0.76rem', color: 'var(--dim)', marginBottom: '1.2rem' }}>
        Optional. If you usually sign in with Google or an emailed link, set a password here to also sign in with your email and password, which the Raptor desktop app needs.
      </div>
      <PasswordInput style={inputStyle} type="password" placeholder="New password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
      <PasswordInput style={inputStyle} type="password" placeholder="Confirm new password" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" />
      {message && <div style={{ fontSize: '0.74rem', color: message.ok ? 'var(--green)' : 'var(--red)', marginBottom: '0.8rem' }}>{message.text}</div>}
      <button
        type="submit"
        disabled={saving || !password}
        style={{ padding: '0.65rem 1rem', background: 'var(--grad)', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer', fontFamily: 'inherit', fontSize: '0.76rem', letterSpacing: 0, textTransform: 'none' }}
      >
        {saving ? 'Saving…' : 'Save password'}
      </button>
    </form>
  );
}

export default function Settings() {
  const { countryCode, setCountryCode, saving } = useCurrency();
  const { isOwner, isAdmin } = useOrg();
  const [justSaved, setJustSaved] = useState(false);

  async function handleChange(e: React.ChangeEvent<HTMLSelectElement>) {
    await setCountryCode(e.target.value);
    setJustSaved(true);
    setTimeout(() => setJustSaved(false), 2000);
  }

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 440px), 1fr))', gap: '1.6rem', alignItems: 'start' }}>
      <div style={{ gridColumn: '1 / -1', fontWeight: 650, fontSize: '1.2rem', letterSpacing: 0 }}>
        Settings
      </div>

      <div style={{ gridColumn: '1 / -1' }}><PlanCard /></div>

      <div style={cardStyle}>
        <div style={{ fontSize: '0.8rem', color: 'var(--white)', fontWeight: 'bold', marginBottom: '0.4rem' }}>
          Region & Currency
        </div>
        <div style={{ fontSize: '0.76rem', color: 'var(--dim)', marginBottom: '1.2rem' }}>
          Every deal value, pipeline total, and report across Raptor is shown in this currency.
        </div>

        <label
          style={{
            display: 'block',
            fontSize: '0.76rem',
            letterSpacing: 0,
            textTransform: 'none',
            color: 'var(--dim)',
            marginBottom: '0.4rem',
          }}
        >
          Country
        </label>
        <select
          value={countryCode}
          onChange={handleChange}
          disabled={saving || !isOwner}
          style={{
            width: '100%',
            padding: '0.65rem 0.8rem',
            background: 'var(--surface2)',
            border: '1px solid var(--border)',
            color: 'var(--white)',
            fontFamily: 'inherit',
            fontSize: '0.84rem',
            borderRadius: '4px',
          }}
        >
          {COUNTRIES.map((c) => (
            <option key={c.code} value={c.code}>
              {c.name} ({c.currency})
            </option>
          ))}
        </select>

        {(saving || justSaved) && (
          <div style={{ fontSize: '0.72rem', color: saving ? 'var(--dim)' : 'var(--green)', marginTop: '0.8rem' }}>
            {saving ? 'Saving…' : '✓ Saved'}
          </div>
        )}
        {!isOwner && (
          <div style={{ fontSize: '0.72rem', color: 'var(--dim)', marginTop: '0.8rem' }}>
            Set by your organization&rsquo;s owner.
          </div>
        )}
      </div>

      <NameCard />
      <PasswordCard />

      <SecurityCard />

      {(isOwner || isAdmin) && <div style={{ gridColumn: '1 / -1' }}><TeamSection /></div>}
    </div>
  );
}
