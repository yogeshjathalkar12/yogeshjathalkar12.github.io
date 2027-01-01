// The mailbox and domain health of every company, worst first, with a notice that can be sent to their owner and admins. Part of Shoonya's private page.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '../../lib/supabaseClient';
import { draftWarning, levelOf, MAIL_HEALTH_SQL, worstFirst, type Check, type Level, type MailHealth, type Row } from '../../lib/mailHealth';
import { agoText } from '../../lib/usage';
import { Problem, small, table, td, th } from '../../components/calls/bits';
import { Loading, Pill } from '../../components/crm/ui';
import Icon from '../../components/crm/Icon';
import Modal, { fieldInputStyle, fieldLabelStyle } from '../../components/crm/Modal';

const num = { textAlign: 'right' as const, fontVariantNumeric: 'tabular-nums' as const };
const LEVEL: Record<Level, { label: string; tone: 'bad' | 'warn' | 'good' | '' }> = { act: { label: 'Act now', tone: 'bad' }, watch: { label: 'Watch', tone: 'warn' }, fine: { label: 'Fine', tone: 'good' }, unknown: { label: 'Not known', tone: '' } };
const MARK: Record<'pass' | 'warn' | 'fail' | 'none', { sign: string; color: string; say: string }> = {
  pass: { sign: '✓', color: 'var(--green)', say: 'in order' }, warn: { sign: '!', color: 'var(--amber, #b7791f)', say: 'missing or not complete' },
  fail: { sign: '✕', color: 'var(--red)', say: 'wrong' }, none: { sign: '?', color: 'var(--dim)', say: 'not checked yet' },
};

function Records({ h }: { h: MailHealth }) {
  const all: [string, Check][] = [['SPF', h.spf], ['DKIM', h.dkim], ['DMARC', h.dmarc]];
  return <span style={{ display: 'inline-flex', gap: 10, whiteSpace: 'nowrap' }}>{all.map(([name, c]) => { const m = MARK[c || 'none']; return <span key={name} role="img" aria-label={`${name}: ${m.say}`} title={`${name}: ${m.say}`}><span aria-hidden="true" style={{ color: m.color, fontWeight: 600 }}>{m.sign}</span> {name}</span>; })}</span>;
}

function One({ row, onClose, onSent }: { row: Row; onClose: () => void; onSent: () => void }) {
  const { h, why } = row;
  const [text, setText] = useState(() => draftWarning(why));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(0);
  const send = async () => {
    setBusy(true); setError('');
    const { data, error: e } = await supabase.rpc('mail_health_warn', { p_org: h.id, p_title: text.title, p_body: text.body });
    setBusy(false);
    if (e) setError(/already warned/.test(e.message) ? 'They were warned less than an hour ago.' : /nobody to tell/.test(e.message) ? 'This company has no active owner or admin.' : 'The warning could not be sent. Try again.');
    else { setSent(Number(data) || 1); onSent(); }
  };
  const facts: [string, string][] = [
    ['Emails, 7 days', `${h.sent_7}, at most ${h.most_in_a_day} in one day`], ['Emails, 30 days', `${h.sent_30}, ${h.bounced_30} bounced`], ['Marked as spam, 30 days', String(h.complaints_30)],
    ['Asked not to be emailed, 30 days', String(h.opted_out_30)], ['Mailboxes', `${h.mailboxes}${h.daily_limit ? `, up to ${h.daily_limit} a day` : ''}${h.free_mail ? ', a free address' : ''}`],
    ['Blocklist', h.listed === null ? 'Not checked' : h.listed ? 'Listed' : 'Not listed'], ['Last checked', h.checked_at ? agoText(h.checked_at) : 'never'],
  ];
  return (
    <Modal open width={620} title={h.name} onClose={onClose}>
      {why.length ? why.map((r) => <div key={r.why} className="cx-row" style={{ alignItems: 'baseline', gap: 10 }}><Pill tone={LEVEL[r.level].tone}>{LEVEL[r.level].label}</Pill><span>{r.why}</span></div>)
        : <div style={small}>{levelOf(h, why) === 'fine' ? 'Nothing to worry about.' : 'Nothing is known yet: no emails were counted and the domain was not checked.'}</div>}
      <table style={{ ...table, margin: '14px 0 18px' }}><tbody>
        {facts.map(([l, v]) => <tr key={l}><td style={{ ...td, color: 'var(--dim)' }}>{l}</td><td style={td}>{v}</td></tr>)}
        <tr><td style={{ ...td, color: 'var(--dim)' }}>Domain set-up</td><td style={td}><Records h={h} /></td></tr>
      </tbody></table>
      {sent ? <div role="status" style={{ color: 'var(--green)' }}>Sent to {sent} {sent === 1 ? 'person' : 'people'}. They see it under the bell in Raptor.</div> : why.length > 0 && (
        <div>
          <h3 className="cx-h3">Warn them</h3>
          <div style={{ ...small, marginBottom: 10 }}>Goes to their owner and admins as a notice in Raptor. Read it first and change what you like.{h.warned_at ? ` Last warned ${agoText(h.warned_at)}.` : ''}</div>
          <label style={fieldLabelStyle} htmlFor="warn-title">Title</label>
          <input id="warn-title" style={fieldInputStyle} maxLength={120} value={text.title} onChange={(e) => setText({ ...text, title: e.target.value })} />
          <label style={fieldLabelStyle} htmlFor="warn-body">Message</label>
          <textarea id="warn-body" style={{ ...fieldInputStyle, minHeight: 170, resize: 'vertical' }} maxLength={1500} value={text.body} onChange={(e) => setText({ ...text, body: e.target.value })} />
          <Problem text={error} />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}><button type="button" className="cx-btn primary" disabled={busy || !text.title.trim() || !text.body.trim()} onClick={send}>{busy ? 'Sending...' : 'Send warning'}</button></div>
        </div>
      )}
    </Modal>
  );
}

/** The panel itself, from rows that are already here (so it can be looked at without a database). */
export function HealthPanel({ list, onSent }: { list: MailHealth[]; onSent: () => void }) {
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const rows = useMemo(() => worstFirst(list), [list]);
  const count = (l: Level) => rows.filter((r) => r.level === l).length;
  const trouble = rows.filter((r) => r.why.length);
  const shown = all ? rows : trouble.slice(0, 10);
  const current = rows.find((r) => r.h.id === open);
  return (
    <div className="cx-panel" data-testid="mail-health">
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', marginBottom: 4 }}>
        <h3 className="cx-h3" style={{ margin: 0 }}>Mailbox and domain health</h3>
        <span style={{ marginLeft: 'auto', display: 'inline-flex', gap: 6 }}>{count('act') > 0 && <Pill tone="bad">{count('act')} act now</Pill>}{count('watch') > 0 && <Pill tone="warn">{count('watch')} watch</Pill>}<Pill tone="good">{count('fine')} fine</Pill></span>
      </div>
      <div style={{ ...small, marginBottom: 8 }}>Who may be blocked or marked as spam soon, worst first. Open a company to see why and to warn them.</div>
      {!trouble.length && <div style={small}>{rows.length ? 'Nobody needs a warning.' : 'No company has sent email or connected a mailbox yet.'}</div>}
      {shown.length > 0 && (
        <div style={{ overflowX: 'auto' }}>
          <table style={table}>
            <thead><tr><th style={th}>Company</th><th style={th}>State</th><th style={th}>Why</th><th style={{ ...th, ...num }}>Emails, 7 days</th><th style={{ ...th, paddingLeft: 14 }}>Domain set-up</th><th style={th}>Warned</th></tr></thead>
            <tbody>{shown.map(({ h, why, level }) => (
              <tr key={h.id}>
                <td style={td}><button type="button" className="cx-link" onClick={() => setOpen(h.id)}>{h.name}</button></td>
                <td style={{ ...td, whiteSpace: 'nowrap' }}><Pill tone={LEVEL[level].tone}>{LEVEL[level].label}</Pill></td>
                <td style={{ ...td, minWidth: 220 }}>{why.length ? <>{why[0].why}{why.length > 1 && <span style={{ color: 'var(--dim)' }}> and {why.length - 1} more</span>}</> : <span style={{ color: 'var(--dim)' }}>{level === 'fine' ? 'Nothing found' : 'Nothing known yet'}</span>}</td>
                <td style={{ ...td, ...num }}>{h.sent_7.toLocaleString()}</td>
                <td style={{ ...td, paddingLeft: 14, fontSize: '0.82rem' }}><Records h={h} /></td>
                <td style={{ ...td, whiteSpace: 'nowrap', color: 'var(--dim)' }}>{h.warned_at ? agoText(h.warned_at) : 'no'}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
      {rows.length > (all ? 0 : shown.length) && <button type="button" className="cx-link" style={{ marginTop: 8 }} onClick={() => setAll(!all)}><Icon name={all ? 'up' : 'down'} /> {all ? 'Show only those with a warning' : `Show all ${rows.length}`}</button>}
      {current && <One key={current.h.id} row={current} onClose={() => setOpen(null)} onSent={onSent} />}
    </div>
  );
}

export default function MailHealthSection() {
  const [list, setList] = useState<MailHealth[] | null>(null);
  const [state, setState] = useState<'ok' | 'missing' | 'error'>('ok');
  const load = useCallback(() => {
    supabase.rpc('mail_health_dashboard').then(({ data, error }) => {
      if (!error) { setList((data?.companies || []) as MailHealth[]); setState('ok'); } else setState(error.code === 'PGRST202' || error.code === '42883' ? 'missing' : 'error');
    });
  }, []);
  useEffect(load, [load]);
  if (state === 'missing') return <div className="cx-panel"><h3>Mailbox and domain health</h3><div style={small}>This part needs the database update {MAIL_HEALTH_SQL}.</div></div>;
  if (state === 'error' && !list) return <div className="cx-panel"><h3>Mailbox and domain health</h3><div style={small}>Could not be loaded. <button type="button" className="cx-link" onClick={load}>Try again</button></div></div>;
  if (!list) return <div className="cx-panel"><h3>Mailbox and domain health</h3><Loading what="the mailboxes" rows={3} /></div>;
  return <HealthPanel list={list} onSent={load} />;
}
