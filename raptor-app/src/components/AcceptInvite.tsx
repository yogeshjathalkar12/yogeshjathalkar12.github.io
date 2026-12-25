import { useState } from 'react';
import { supabase } from '../lib/supabaseClient';
import { useOrg } from '../hooks/OrgContext';
import { declineMembership } from '../lib/team';
import { ghostBtnStyle, primaryBtnStyle } from './crm/Modal';

// Shown to somebody who has been invited and has not answered. Joining is always their own choice: nothing about an
// account changes because another person typed its email address.
export default function AcceptInvite() {
  const { refresh } = useOrg();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleJoin() {
    setSaving(true);
    setError(null);
    try {
      const { error: acceptErr } = await supabase.rpc('accept_invite');
      if (acceptErr) throw acceptErr;
      await refresh();
    } catch (err: any) {
      setError(err.message || 'Could not join the team.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDecline() {
    setSaving(true);
    setError(null);
    try {
      await declineMembership();
      window.location.reload();
    } catch (err: any) {
      setError(err.message || 'Could not decline.');
      setSaving(false);
    }
  }

  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', padding: '1.5rem' }}>
      <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 6, padding: '2rem', maxWidth: 400, width: '100%' }}>
        <div style={{ fontWeight: 650, fontSize: '1.2rem', letterSpacing: '0.03em', marginBottom: '0.4rem' }}>Join the team</div>
        <div style={{ fontSize: '0.76rem', color: 'var(--dim)', marginBottom: '1.4rem', lineHeight: 1.6 }}>
          You&rsquo;ve been invited to join a team on Raptor. Joining gives you access to the records and tools your team owner has chosen for you.
        </div>
        {error && <div style={{ color: 'var(--red)', fontSize: '0.76rem', marginBottom: '1rem' }}>{error}</div>}
        <button type="button" style={{ ...primaryBtnStyle, width: '100%' }} onClick={handleJoin} disabled={saving}>
          {saving ? 'Please wait…' : 'Join the team'}
        </button>
        <button type="button" style={{ ...ghostBtnStyle, width: '100%', marginTop: '0.6rem' }} onClick={handleDecline} disabled={saving}>
          No, don&rsquo;t join
        </button>
      </div>
    </div>
  );
}
