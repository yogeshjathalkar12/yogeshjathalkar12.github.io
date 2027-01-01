import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../../lib/supabaseClient';
import { toolApiBase } from '../../lib/config';
import { AWAY_LIMITS, AWAY_TERMS, awayBlocked, awayLine, type MailAway as State } from '../../lib/mailAway';

const AGAIN = 60 * 1000;

async function server(path: string, body?: object) {
  const { data: { session } } = await supabase.auth.getSession();
  const resp = await fetch(`${toolApiBase('email')}${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token || ''}` },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) throw new Error(typeof data.detail === 'string' ? data.detail : 'This did not work. Please try again.');
  return data;
}

// The switch "Keep my email going when my PC is off". Off for everybody until they switch it on here. Shows nothing until the database and the server have it.
export default function MailAway() {
  const [state, setState] = useState<State | null>(null);
  const [sends, setSends] = useState<boolean | null>(null);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');

  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('mail_away_status');
    setState(error ? null : (data as State));
  }, []);
  useEffect(() => {
    load();
    server('/away').then((d) => setSends(!!d.sends)).catch(() => setSends(null));
    const timer = setInterval(load, AGAIN);
    return () => clearInterval(timer);
  }, [load]);
  if (!state || sends === null) return null;

  async function change(work: () => Promise<unknown>) {
    setBusy(true);
    setNote('');
    try { await work(); setAsking(false); } catch (e) { setNote(e instanceof Error ? e.message : 'This did not work. Please try again.'); }
    await load();
    setBusy(false);
  }
  const on = () => change(() => server('/away/on', { address: state.address, agreed: true }));
  const off = () => change(async () => { const { error } = await supabase.rpc('mail_away_off'); if (error) throw new Error('Could not switch it off. Please try again.'); });
  const blocked = awayBlocked(state);
  const line = awayLine(state, sends);
  const dim = { color: 'var(--dim)', fontSize: '0.84rem', lineHeight: 1.6, marginTop: 6 } as const;

  return (
    <section data-testid="mail-away" style={{ border: '1px solid var(--border)', borderRadius: 12, padding: '0.9rem 1.1rem', margin: '0 0 1.2rem', background: 'var(--surface)' }}>
      <label style={{ display: 'flex', gap: 10, alignItems: 'center', cursor: blocked ? 'default' : 'pointer', color: 'var(--white)' }}>
        <input type="checkbox" checked={state.on} disabled={busy || !!blocked} onChange={() => (state.on ? off() : setAsking(!asking))} />
        <strong>Keep my email going when my PC is off</strong>
      </label>
      {!state.on && <div style={dim}>{blocked || 'Answers are noticed and waiting emails go out, also when your PC is switched off.'}</div>}
      {line && <div role="status" style={{ ...dim, color: state.problem ? 'var(--red)' : 'var(--dim)' }}>{line}</div>}
      {asking && !state.on && (
        <div style={dim}>
          <ul style={{ margin: '0 0 8px', paddingLeft: 18 }}>{AWAY_TERMS.map((t) => <li key={t}>{t}</li>)}</ul>
          <div>{AWAY_LIMITS}</div>
          {!sends && <div style={{ marginTop: 6 }}>For now our server can only read answers. Sending waits for your PC.</div>}
          <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
            <button type="button" className="btn-primary" disabled={busy} onClick={on}>{busy ? 'Signing in to your mailbox…' : `Agree and switch on for ${state.address}`}</button>
            <button type="button" disabled={busy} onClick={() => { setAsking(false); setNote(''); }}>Cancel</button>
          </div>
        </div>
      )}
      {note && <div role="alert" style={{ ...dim, color: 'var(--red)' }}>{note}</div>}
    </section>
  );
}
