import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabaseClient';
import { isNotInstalled } from '../lib/dbMissing';
import { actionText, personState } from '../lib/mixedSequences';

const SHOWN = 50;
const QUERY = {
  email: ['email_sequence_enrollments', 'id, status, current_step, next_send_at, stop_reason, wait_task_id, created_at, email_contacts(email, first_name), email_sequence_actions(status, note, created_at)'],
  whatsapp: ['whatsapp_sequence_enrollments', 'id, status, current_step, next_send_at, created_at, whatsapp_contacts(phone, first_name)'],
} as const;

// The people in one sequence, where each of them is, what happened, and a way to take one out. Opened by hand.
export default function SequencePeople({ channel, sequenceId, steps, onChanged }: { channel: 'email' | 'whatsapp'; sequenceId: string; steps: number; onChanged: () => void }) {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<any[] | null>(null);
  const [total, setTotal] = useState(0);
  const [shown, setShown] = useState(SHOWN);
  const [problem, setProblem] = useState('');

  async function load() {
    const [table, columns] = QUERY[channel];
    const { data, error, count } = await supabase.from(table).select(columns, { count: 'exact' }).eq('sequence_id', sequenceId).order('created_at', { ascending: false }).order('id').range(0, shown - 1);
    setRows(data || []);
    setTotal(count || 0);
    setProblem(error ? 'The people could not be loaded. Try again.' : '');
  }
  useEffect(() => { if (open) load(); }, [open, sequenceId, shown]);   // eslint-disable-line react-hooks/exhaustive-deps

  async function takeOut(id: string) {
    const { error } = await supabase.rpc('sequence_stop_person', { p_channel: channel, p_enrollment: id });
    if (error) { setProblem(isNotInstalled(error) ? 'This needs a database update first.' : 'Could not take them out. Try again.'); return; }
    await load();
    onChanged();
  }

  return (
    <div data-testid="sequence-people">
      <button type="button" className="ui-link" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Hide the people in it' : 'See who is in it'}</button>
      {open && (
        <div style={{ marginTop: '0.6rem' }}>
          {problem && <div role="alert" style={{ color: 'var(--red)', fontSize: '0.84rem' }}>{problem}</div>}
          {rows === null ? <div className="ui-empty" role="status">Loading…</div> : !rows.length && !problem ? <div className="ui-empty">Nobody yet.</div> : rows.map((e) => {
            const who = e.email_contacts || e.whatsapp_contacts || {};
            const did = [...(e.email_sequence_actions || [])].sort((a: any, b: any) => (a.created_at < b.created_at ? 1 : -1))[0];
            return (
              <div className="ui-row" key={e.id}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="t" style={{ overflowWrap: 'anywhere' }}>{who.email || who.phone || 'Somebody'}{who.first_name ? ` (${who.first_name})` : ''}</div>
                  <div className="d">{personState(e, steps)}{did ? ` · ${actionText(did)}` : ''}</div>
                </div>
                {e.status === 'active' && <button type="button" className="cx-btn small" onClick={() => takeOut(e.id)}>Take out</button>}
              </div>
            );
          })}
          {total > shown && <button type="button" className="ui-link" onClick={() => setShown(shown + 200)}>Show more ({total - (rows?.length || 0)} left)</button>}
        </div>
      )}
    </div>
  );
}
