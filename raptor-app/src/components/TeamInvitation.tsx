import { useState } from 'react';
import { type MyInvite, acceptTeamInvite, declineTeamInvite } from '../lib/team';
import { ghostBtnStyle, primaryBtnStyle } from './crm/Modal';

// Another team has invited this (existing) account. Accepting replaces the person's own empty workspace with the team.
export default function TeamInvitation({ invite, onDone }: { invite: MyInvite; onDone: () => void }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function answer(yes: boolean) {
    setSaving(true);
    setError(null);
    try {
      if (yes) {
        await acceptTeamInvite(invite.id);
        window.location.reload();
        return;
      }
      await declineTeamInvite(invite.id);
      onDone();
    } catch (err: any) {
      setError(err.message || 'That did not work. Please try again.');
      setSaving(false);
    }
  }

  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', padding: '1.5rem' }}>
      <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 6, padding: '2rem', maxWidth: 420, width: '100%' }}>
        <div style={{ fontWeight: 650, fontSize: '1.2rem', marginBottom: '0.4rem' }}>Join {invite.from ? `${invite.from}\u2019s team` : 'a team'}?</div>
        <div style={{ fontSize: '0.8rem', color: 'var(--dim)', marginBottom: '1.4rem', lineHeight: 1.6 }}>
          Accept only if you know who sent this. Your own empty workspace is replaced by the team&rsquo;s, and its owner decides what you can see and do.
        </div>
        {error && <div style={{ color: 'var(--red)', fontSize: '0.76rem', marginBottom: '1rem' }}>{error}</div>}
        <button type="button" style={{ ...primaryBtnStyle, width: '100%' }} onClick={() => answer(true)} disabled={saving}>Accept</button>
        <button type="button" style={{ ...ghostBtnStyle, width: '100%', marginTop: '0.6rem' }} onClick={() => answer(false)} disabled={saving}>Decline</button>
        <button type="button" style={{ ...ghostBtnStyle, width: '100%', marginTop: '0.6rem', border: 'none' }} onClick={onDone} disabled={saving}>Decide later</button>
      </div>
    </div>
  );
}
