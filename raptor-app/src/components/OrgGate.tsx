import { useEffect, useState, type ReactNode } from 'react';
import { useAuth } from '../hooks/AuthContext';
import { useOrg } from '../hooks/OrgContext';
import AcceptInvite from './AcceptInvite';
import TeamInvitation from './TeamInvitation';
import { type MyInvite, myInvites } from '../lib/team';
import { primaryBtnStyle } from './crm/Modal';

// Sits between sign-in and the app. Active members pass straight through; an invited person is asked to accept or decline
// (never joined automatically); a removed member gets a dead-end screen with only "Sign out".
export default function OrgGate({ children }: { children: ReactNode }) {
  const { loading, status } = useOrg();
  const { signOut } = useAuth();
  const [invite, setInvite] = useState<MyInvite | null>(null);

  useEffect(() => {
    if (loading || status !== 'active') return;
    myInvites().then((list) => setInvite(list[0] || null)).catch(() => { /* an older server: nothing to show */ });
  }, [loading, status]);

  if (loading) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh' }}>
        <span className="arsenal-spinner" />
      </div>
    );
  }

  if (invite && status === 'active') return <TeamInvitation invite={invite} onDone={() => setInvite(null)} />;

  if (status === 'invited') return <AcceptInvite />;

  if (status === 'removed') {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', padding: '1.5rem' }}>
        <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 6, padding: '2rem', maxWidth: 400, width: '100%', textAlign: 'center' }}>
          <div style={{ fontWeight: 650, fontSize: '1.2rem', letterSpacing: '0.03em', marginBottom: '0.6rem' }}>Access removed</div>
          <div style={{ fontSize: '0.76rem', color: 'var(--dim)', marginBottom: '1.4rem' }}>
            Your access to this organization has been removed. If you think this is a mistake, contact the organization&rsquo;s owner.
          </div>
          <button type="button" style={{ ...primaryBtnStyle, width: '100%' }} onClick={signOut}>Sign out</button>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
