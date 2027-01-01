import { useState } from 'react';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from '../lib/config';
import { forgetAccount, forgetAllAccounts, savedAccounts, switchAccount } from '../lib/savedAccounts';
import { supabase } from '../lib/supabaseClient';
import Icon from './crm/Icon';

// The account menu's "Switch account", between Settings and Sign out. Used by the web app and the PC app (generated copy). Clicks stay inside, so the
// menu does not close while somebody chooses.
const deps = { client: supabase, base: SUPABASE_URL, anonKey: SUPABASE_ANON_KEY };

export default function SwitchAccount({ userId, onAdd, onSwitched, onSignOut, note }: { userId?: string | null; onAdd: () => void; onSwitched: () => void; onSignOut: () => void; note?: string }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState('');
  const [problem, setProblem] = useState('');
  const [list, setList] = useState(() => savedAccounts(userId));

  const go = async (id: string) => {
    if (busy) return;
    setBusy(id); setProblem('');
    const wrong = await switchAccount(id, deps);
    if (!wrong) { onSwitched(); return; }
    setBusy(''); setProblem(wrong); setList(savedAccounts(userId));
  };
  const remove = async (id: string, email: string) => {
    if (busy || !window.confirm(`Take ${email} off this computer? You need its password or Google to sign in to it here again.`)) return;
    setBusy(id); await forgetAccount(id, deps);
    setBusy(''); setList(savedAccounts(userId));
  };
  const signOutAll = async () => {
    if (busy || !window.confirm('Sign out of every account on this computer?')) return;
    setBusy('all'); await forgetAllAccounts(deps); onSignOut();
  };

  return (
    <div onClick={(e) => e.stopPropagation()}>
      <button type="button" className="item" aria-expanded={open} onClick={() => { setOpen(!open); setList(savedAccounts(userId)); }}><Icon name="users" /><span className="main">Switch account</span><Icon name={open ? 'up' : 'down'} size={13} /></button>
      {open && (
        <div role="group" aria-label="Your accounts">
          {list.map((a) => (
            <div key={a.id} style={{ display: 'flex', alignItems: 'center' }}>
              <button type="button" className="item" style={{ flex: 1, minWidth: 0 }} disabled={!!busy} onClick={() => go(a.id)}>
                <span className="main" style={{ paddingLeft: 26 }}>
                  <span className="t" style={{ display: 'block' }}>{busy === a.id ? 'Switching…' : a.name || a.email}</span>
                  {a.name ? <span className="d" style={{ display: 'block', overflowWrap: 'anywhere' }}>{a.email}</span> : null}
                </span>
              </button>
              <button type="button" className="cx-btn plain icon" disabled={!!busy} aria-label={`Take ${a.email} off this computer`} title="Take off this computer" onClick={() => remove(a.id, a.email)}><Icon name="close" size={14} /></button>
            </div>
          ))}
          <button type="button" className="item" disabled={!!busy} onClick={onAdd}><span className="main" style={{ paddingLeft: 26 }}>Add another account</span></button>
          {list.length > 0 && <button type="button" className="item" disabled={!!busy} onClick={signOutAll}><span className="main" style={{ paddingLeft: 26 }}>Sign out of all accounts</span></button>}
          {problem && <div role="alert" style={{ padding: '4px 10px 8px 36px', color: 'var(--red)', fontSize: '0.82rem' }}>{problem}</div>}
          {note && <div style={{ padding: '2px 10px 8px 36px', color: 'var(--dim)', fontSize: '0.79rem' }}>{note}</div>}
        </div>
      )}
    </div>
  );
}
