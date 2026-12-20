// Reminders that are still open (older automation rules, and the PC app's own runner, leave these). Shown only when there are some.
import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../../lib/supabaseClient';
import { relativeTime } from '../../lib/crmHelpers';

export default function OpenReminders() {
  const [rows, setRows] = useState<any[]>([]);
  const [error, setError] = useState('');
  const [all, setAll] = useState(false);

  const load = useCallback(async () => {
    const { data, error: failed } = await supabase
      .from('reminders').select('id, message, created_at, contacts(name), deals(title)')
      .eq('is_done', false).order('created_at', { ascending: false }).limit(20);
    if (!failed) setRows(data || []);
  }, []);

  useEffect(() => { load(); }, [load]);

  async function done(id: string) {
    setError('');
    const { error: failed } = await supabase.from('reminders').update({ is_done: true }).eq('id', id);
    if (failed) setError(failed.message || 'Could not mark it done.');
    else load();
  }

  if (!rows.length) return null;
  const shown = all ? rows : rows.slice(0, 5);
  return (
    <section className="ui-panel tight">
      <div className="ui-ph"><h3>Open reminders ({rows.length})</h3></div>
      {error && <div role="alert" style={{ fontSize: '0.8rem', color: 'var(--red)' }}>{error}</div>}
      {shown.map((r) => (
        <div key={r.id} className="ui-row">
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="t">{r.message}</div>
            <div className="d">{r.contacts?.name || r.deals?.title || ''}{r.contacts?.name || r.deals?.title ? ' · ' : ''}{relativeTime(r.created_at)}</div>
          </div>
          <button type="button" onClick={() => done(r.id)} style={{ background: 'transparent', border: '1px solid var(--border)', color: 'var(--dim)', padding: '0.3rem 0.8rem', borderRadius: 6, cursor: 'pointer', fontSize: '0.8rem' }}>Done</button>
        </div>
      ))}
      {rows.length > 5 && <button type="button" className="ui-link" style={{ padding: '0.5rem 0 0.1rem' }} onClick={() => setAll((v) => !v)}>{all ? 'Show fewer' : `Show all ${rows.length}`}</button>}
    </section>
  );
}
