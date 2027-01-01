import { useState } from 'react';
import { supabase } from '../../lib/supabaseClient';
import { fieldInputStyle } from '../crm/Modal';
import { cleanDays, daysReady, explainDays, MAX_DAYS, QUICK_DAYS, usualDays, type FlowKind } from '../../lib/daysBetween';

const chip = (on: boolean): React.CSSProperties => ({
  background: on ? 'var(--accent-soft, transparent)' : 'transparent', border: `1px solid ${on ? 'var(--purple)' : 'var(--border)'}`, color: on ? 'var(--white)' : 'var(--dim)',
  padding: '0.35rem 0.75rem', borderRadius: '999px', cursor: 'pointer', fontSize: '0.74rem',
});
const note: React.CSSProperties = { fontSize: '0.74rem', color: 'var(--dim)', lineHeight: 1.6, margin: 0 };

/** The choice itself. value null = nobody chose: the usual number is shown and used. */
export function DaysChoice({ value, onChange, usual, kind, from }: { value: string | null; onChange: (v: string | null) => void; usual: number; kind: FlowKind; from: string }) {
  const shown = value === null ? String(usual) : value;
  const days = cleanDays(shown);
  return (
    <div data-testid="days-between" style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
      <strong style={{ fontSize: '0.78rem' }}>How many days before the same person may be emailed again?</strong>
      <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap', alignItems: 'center' }}>
        <input type="number" min={0} max={MAX_DAYS} value={shown} onChange={(e) => onChange(e.target.value)} aria-label="Days before the same person may be emailed again"
          style={{ ...fieldInputStyle, marginBottom: 0, width: 90 }} />
        {QUICK_DAYS.map((d) => <button key={d} type="button" aria-pressed={days === d} style={chip(days === d)} onClick={() => onChange(String(d))}>{d} days</button>)}
        <button type="button" aria-pressed={days === 0} style={chip(days === 0)} onClick={() => onChange('0')}>No wait</button>
      </div>
      <p style={note}>
        {explainDays(kind, days)}{' '}
        {value === null ? from : <button type="button" onClick={() => onChange(null)} style={{ background: 'none', border: 'none', padding: 0, color: 'var(--dim)', textDecoration: 'underline', cursor: 'pointer', font: 'inherit' }}>Use the usual {usual === 0 ? '(no wait)' : `${usual}`}</button>}
      </p>
    </div>
  );
}

/** For a new campaign, sequence or trigger. Shows nothing until the database knows about it. */
export function NewDays({ account, kind, eventKey, value, onChange }: { account: any; kind: FlowKind; eventKey?: string; value: string | null; onChange: (v: string | null) => void }) {
  if (!daysReady(account)) return null;
  const usual = usualDays(account, kind, eventKey);
  return <DaysChoice value={value} onChange={onChange} usual={usual} kind={kind}
    from={kind === 'trigger' && usual === 0 && account.days_between > 0 ? 'This event is something the person just did, so it does not wait unless you choose days.' : 'This is your mailbox’s usual number.'} />;
}

/** The same choice for one that exists already: a line that opens. */
export function DaysSetting({ account, kind, row, onSaved }: { account: any; kind: FlowKind; row: any; onSaved: () => void }) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState<string | null>(null);
  const [state, setState] = useState('');
  if (!daysReady(account) || !('days_between' in row)) return null;
  const usual = usualDays(account, kind, row.event_key);
  const now = row.days_between ?? usual;
  const start = () => { setValue(row.days_between === null ? null : String(row.days_between)); setState(''); setOpen(true); };
  const save = async () => {
    setState('Saving…');
    const { error } = await supabase.from(kind === 'campaign' ? 'email_campaigns' : kind === 'sequence' ? 'email_sequences' : 'email_triggers')
      .update({ days_between: value === null ? null : cleanDays(value) }).eq('id', row.id);
    if (error) { setState('Could not save. Try again.'); return; }
    setOpen(false);
    onSaved();
  };
  if (!open) {
    return (
      <div style={{ ...note, marginTop: '0.4rem' }}>
        {now === 0 ? 'Does not wait after other emails' : `Waits ${now} ${now === 1 ? 'day' : 'days'} after other emails to the same person`}{' '}
        <button type="button" onClick={start} style={{ background: 'none', border: 'none', padding: 0, color: 'var(--purple)', cursor: 'pointer', font: 'inherit' }}>Change</button>
      </div>
    );
  }
  return (
    <div style={{ marginTop: '0.7rem', paddingTop: '0.7rem', borderTop: '1px solid var(--border)' }}>
      <DaysChoice value={value} onChange={(v) => { setValue(v); setState(''); }} usual={usual} kind={kind} from="This is the usual number." />
      <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.6rem', alignItems: 'center' }}>
        <button type="button" style={{ ...chip(true), borderRadius: '6px' }} disabled={state === 'Saving…' || (value !== null && cleanDays(value) === null)} onClick={save}>Save days</button>
        <button type="button" style={{ ...chip(false), borderRadius: '6px' }} onClick={() => setOpen(false)}>Cancel</button>
        {state && <span role="status" style={note}>{state}</span>}
      </div>
    </div>
  );
}

/** The mailbox's usual number: what every campaign, sequence and trigger starts from. */
export function MailboxDays({ account, onSaved }: { account: any; onSaved: (days: number) => void }) {
  const [value, setValue] = useState<string | null>(null);
  const [state, setState] = useState('');
  if (!daysReady(account)) return null;
  const days = cleanDays(value === null ? account.days_between : value);
  const save = async () => {
    setState('Saving…');
    const { error } = await supabase.rpc('email_set_days_between', { p_account: account.id, p_days: days });
    if (error) { setState('Could not save. Try again.'); return; }
    onSaved(days as number);
    setValue(null);
    setState('Saved.');
  };
  return (
    <div style={{ ...note, fontSize: '0.72rem', marginTop: '0.5rem', display: 'flex', gap: '0.4rem', alignItems: 'center', flexWrap: 'wrap' }}>
      <span>Usual wait before the same person is emailed again</span>
      <input type="number" min={0} max={MAX_DAYS} value={value === null ? account.days_between : value} onChange={(e) => { setValue(e.target.value); setState(''); }}
        aria-label={`Usual days to wait for ${account.from_email}`} style={{ ...fieldInputStyle, marginBottom: 0, width: 74, padding: '0.3rem 0.5rem' }} />
      <span>{days === 0 ? 'days (no wait)' : 'days'}</span>
      {value !== null && days !== account.days_between && <button type="button" style={chip(true)} disabled={days === null || state === 'Saving…'} onClick={save}>Save</button>}
      {state && <span role="status">{state}</span>}
    </div>
  );
}
