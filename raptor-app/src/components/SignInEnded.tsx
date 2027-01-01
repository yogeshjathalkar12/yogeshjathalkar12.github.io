import { ENDED_TEXT, LOGIN_URL } from '../lib/session';
import { primaryBtnStyle } from './crm/Modal';

// Covers the page when the sign-in is over. The page stays underneath, so signing in in another tab brings it back as it was, typed text included.
export default function SignInEnded() {
  return (
    <div role="alertdialog" aria-modal="true" aria-labelledby="sign-in-ended"
      style={{ position: 'fixed', inset: 0, zIndex: 100000, background: 'var(--black)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1.5rem' }}>
      <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, padding: '2rem', maxWidth: 420, width: '100%', textAlign: 'center' }}>
        <div id="sign-in-ended" style={{ fontWeight: 650, fontSize: '1.2rem', marginBottom: '0.6rem', color: 'var(--white)' }}>You are signed out</div>
        <div style={{ fontSize: '0.86rem', color: 'var(--dim)', marginBottom: '1.4rem', lineHeight: 1.6 }}>
          {ENDED_TEXT} This also happens when you sign out of Raptor in another tab or on another device.
        </div>
        <button type="button" autoFocus style={{ ...primaryBtnStyle, width: '100%' }} onClick={() => { window.location.href = LOGIN_URL; }}>Sign in again</button>
      </div>
    </div>
  );
}
