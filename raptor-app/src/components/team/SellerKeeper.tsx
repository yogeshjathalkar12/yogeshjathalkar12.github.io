// Mounted once inside the signed-in app. Shows the recording notice when seller personas are on and this person has not seen it, and keeps
// the persona (and, for an owner or admin, everyone's and the company playbook) no older than a day.
import { useCallback, useEffect, useState } from 'react';
import { acknowledgeNotice, rebuild, sellerState } from '../../lib/personaData';
import { small, body, card } from '../calls/bits';

const REBUILD_EVERY = 24 * 3600 * 1000;
const CHECK_EVERY = 30 * 60 * 1000;
const stampKey = (me: string) => `raptor_persona_built::${me}`;

export default function SellerKeeper() {
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState('');

  const check = useCallback(async () => {
    try {
      const state = await sellerState();
      if (!state || !state.enabled) { setAsking(false); return; }
      if (!state.notice_at) { setAsking(true); return; }
      setAsking(false);
      const last = Number(window.localStorage.getItem(stampKey(state.me)) || 0);
      if (Date.now() - last < REBUILD_EVERY) return;
      window.localStorage.setItem(stampKey(state.me), String(Date.now()));
      await rebuild(state);
    } catch { /* personas never get in the way of the app: it is tried again later */ }
  }, []);

  useEffect(() => {
    const first = window.setTimeout(check, 5000);
    const timer = window.setInterval(check, CHECK_EVERY);
    return () => { window.clearTimeout(first); window.clearInterval(timer); };
  }, [check]);

  if (!asking) return null;
  return (
    <div role="dialog" aria-modal="true" aria-label="Your work in Raptor is recorded" style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.65)', zIndex: 4000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <div style={{ ...card, maxWidth: 460, marginBottom: 0 }}>
        <div style={{ ...body, fontSize: '0.9rem', marginBottom: 8 }}>Your work in Raptor is recorded</div>
        <p style={body}>Your company keeps how you sell through Raptor: the emails and messages you send from it and the replies to them, your calls, and your CRM activity. Raptor builds a profile of how you sell from these, and the company keeps it if you leave.</p>
        <p style={small}>Mail you send from your own mail app is included only if you switch that on yourself, and then only mail to CRM contacts. Nothing about your personal life is collected. You can see your own profile under Sales Personas.</p>
        {error && <div role="alert" style={{ color: 'var(--red)', fontSize: '0.66rem' }}>{error}</div>}
        <button type="button" className="btn-primary" onClick={() => acknowledgeNotice().then(() => { setAsking(false); check(); }).catch((e) => setError(e.message))}>I understand</button>
      </div>
    </div>
  );
}
