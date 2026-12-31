import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabaseClient';
import { useDirectory } from '../../hooks/useDirectory';
import { shortName } from '../../lib/team';
import Modal, { fieldInputStyle, fieldLabelStyle } from '../crm/Modal';

const TIMES: [number, string][] = [[15, '15 minutes'], [30, '30 minutes'], [60, '1 hour'], [120, '2 hours'], [240, '4 hours'], [480, '8 hours'], [1440, '1 day']];

/** Who gets the messages of new people, and how fast somebody should answer. Owner and admins only. */
export default function InboxSettings({ onClose }: { onClose: () => void }) {
  const { entries } = useDirectory();
  const [form, setForm] = useState<{ person: string; minutes: number; task: boolean } | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    Promise.resolve(supabase.from('whatsapp_inbox_settings').select('default_person, reply_within, make_task').maybeSingle()).then(({ data, error: failed }) => {
      if (failed) setError(failed.message);
      setForm({ person: data?.default_person || '', minutes: data?.reply_within ?? 60, task: data?.make_task ?? true });
    });
  }, []);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!form) return;
    setBusy(true); setError('');
    const { error: failed } = await supabase.rpc('wa_inbox_save', { p_person: form.person || null, p_minutes: form.minutes, p_task: form.task });
    setBusy(false);
    if (failed) setError(failed.message); else onClose();
  }
  return (
    <Modal open onClose={onClose} title="WhatsApp inbox settings" width={480}>
      {form && (
        <form onSubmit={save}>
          <label style={fieldLabelStyle} htmlFor="wa-person">Messages from new people go to</label>
          <select id="wa-person" style={fieldInputStyle} value={form.person} onChange={(e) => setForm({ ...form, person: e.target.value })}>
            <option value="">Whoever connected the number</option>
            {entries.map((x) => <option key={x.user_id} value={x.user_id}>{shortName(x.email)}</option>)}
          </select>
          <p style={{ margin: '-6px 0 14px', color: 'var(--dim)', fontSize: '0.84rem' }}>A contact's own messages always go to the person the contact is assigned to.</p>
          <label style={fieldLabelStyle} htmlFor="wa-minutes">Answer within</label>
          <select id="wa-minutes" style={fieldInputStyle} value={form.minutes} onChange={(e) => setForm({ ...form, minutes: Number(e.target.value) })}>
            {(TIMES.some(([n]) => n === form.minutes) ? TIMES : [...TIMES, [form.minutes, `${form.minutes} minutes`] as [number, string]]).map(([n, l]) => <option key={n} value={n}>{l}</option>)}
          </select>
          <label style={{ display: 'flex', gap: 9, alignItems: 'center', margin: '4px 0 18px', color: 'var(--white)', fontSize: '0.9rem' }}>
            <input type="checkbox" checked={form.task} onChange={(e) => setForm({ ...form, task: e.target.checked })} />Add a task "Reply to…" for every message that waits
          </label>
          <button type="submit" className="cx-btn primary" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
        </form>
      )}
      {error && <div role="alert" className="cx-error" style={{ marginTop: 10 }}>{error}</div>}
    </Modal>
  );
}
