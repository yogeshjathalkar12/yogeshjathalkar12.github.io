import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../hooks/AuthContext';
import { useOrg } from '../../hooks/OrgContext';
import { useDirectory, useMemberLabels } from '../../hooks/useDirectory';
import { shortName } from '../../lib/team';
import { relativeTime } from '../../lib/crmHelpers';
import { fieldInputStyle, toolBtnStyle } from '../../components/crm/Modal';
import {
  DEFAULT_QUERY, FLOW_NAMES, FOLDERS, MAIL_SQL, MAX_LABELS, PAGE, PERIODS, allLabels, cleanLabels, flowName, loadEvents, loadMail, loadSettings, loadStats, managersOf, opensText,
  saveLabels, saveSettings, saveStar, snippet, teamIds, timeline, type Folder, type MailEvent, type MailQuery, type MailRow, type MailSettings, type MailStats,
} from '../../lib/companyMail';

// CRM > Company mail: every email the company sends through Raptor, in one inbox. Who may see a mail is decided by the database (the sender, their managers, owners and
// admins, and anyone who may see the contact), so this screen simply shows what it is given.

const card: React.CSSProperties = { background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 6, padding: '0.7rem 0.9rem' };
const small: React.CSSProperties = { fontSize: '0.74rem', color: 'var(--dim)', lineHeight: 1.6 };
const text: React.CSSProperties = { fontSize: '0.82rem', color: 'var(--white)', lineHeight: 1.7, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' };
const TONE = { good: 'var(--green, #22c55e)', warn: 'var(--amber, #f59e0b)', dim: 'var(--dim)' };

function useNarrow(width = 900) {
  const [narrow, setNarrow] = useState(typeof window !== 'undefined' && window.innerWidth < width);
  useEffect(() => {
    const on = () => setNarrow(window.innerWidth < width);
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, [width]);
  return narrow;
}

function Switches({ settings, onSaved }: { settings: MailSettings; onSaved: (s: MailSettings) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const save = async (enabled: boolean, track: boolean) => {
    setBusy(true); setError('');
    try { onSaved(await saveSettings(enabled, track)); } catch (e: any) { setError(e.message || 'Could not save.'); }
    setBusy(false);
  };
  return (
    <div style={{ ...card, marginBottom: 10 }}>
      <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', ...text }}>
        <input type="checkbox" checked={settings.enabled} disabled={busy} onChange={(e) => save(e.target.checked, settings.track_opens)} />
        <span><strong>Share the mail we send in this company inbox.</strong> Each Raptor app (and the server) then copies what it sends from now on: who it went to, the subject, the words and the time.
          Nothing sent before you switch this on is copied. People who send mail see this setting.</span>
      </label>
      <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', ...text, marginTop: 6, opacity: settings.enabled ? 1 : 0.5 }}>
        <input type="checkbox" checked={settings.track_opens} disabled={busy || !settings.enabled} onChange={(e) => save(settings.enabled, e.target.checked)} />
        <span><strong>Count opens.</strong> Mail goes out with a tiny invisible picture; loading it counts as an opening. Mail the Raptor app writes as plain text then goes out as text plus an HTML copy
          of the same words. Counts are estimates: some mail apps load pictures ahead of time and some block them.</span>
      </label>
      {error && <div role="alert" style={{ ...small, color: 'var(--red)' }}>{error}</div>}
    </div>
  );
}

function StatCard({ label, value, hint, on, onClick }: { label: string; value: number | string; hint?: string; on?: boolean; onClick?: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={on} disabled={!onClick}
      style={{ textAlign: 'left', background: 'var(--surface)', border: `1px solid ${on ? 'var(--purple)' : 'var(--border)'}`, borderRadius: 6, padding: '0.5rem 0.7rem', cursor: onClick ? 'pointer' : 'default', minWidth: 110, flex: '1 1 110px' }}>
      <span style={{ ...small, display: 'block' }}>{label}</span>
      <strong style={{ fontSize: '1.15rem', color: 'var(--white)' }}>{value}</strong>
      {hint && <span style={{ ...small, display: 'block', fontSize: '0.64rem' }}>{hint}</span>}
    </button>
  );
}

function Reading({ mail, who, onBack, onChanged, labelChoices }: { mail: MailRow; who: (id: string | null) => string; onBack?: () => void; onChanged: (patch: Partial<MailRow>) => void; labelChoices: string[] }) {
  const [events, setEvents] = useState<MailEvent[]>([]);
  const [typed, setTyped] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    let current = true;
    setEvents([]);
    if (mail.opens + mail.early_opens > 0) loadEvents(mail.id).then((e) => { if (current) setEvents(e); }).catch(() => undefined);
    return () => { current = false; };
  }, [mail.id, mail.opens, mail.early_opens]);

  const labels = async (next: string[]) => {
    setError('');
    const clean = cleanLabels(next);
    try { await saveLabels(mail.id, clean); onChanged({ labels: clean }); } catch (e: any) { setError(e.message); }
  };
  const star = async () => {
    setError('');
    try { await saveStar(mail.id, !mail.starred); onChanged({ starred: !mail.starred }); } catch (e: any) { setError(e.message); }
  };
  const opens = opensText(mail);

  return (
    <div style={{ ...card, minHeight: 0, overflowY: 'auto' }}>
      {onBack && <button type="button" style={{ ...toolBtnStyle, marginBottom: 8 }} onClick={onBack}>&larr; Back to the list</button>}
      <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
        <h3 dir="auto" style={{ margin: 0, fontSize: '1rem', color: 'var(--white)', flex: 1, overflowWrap: 'anywhere' }}>{mail.subject || '(no subject)'}</h3>
        <button type="button" aria-label={mail.starred ? 'Remove the star' : 'Star this mail'} aria-pressed={mail.starred} onClick={star}
          style={{ ...toolBtnStyle, color: mail.starred ? 'var(--amber, #f59e0b)' : 'var(--dim)' }}>{mail.starred ? '★' : '☆'}</button>
      </div>
      <div style={small}>
        To <strong style={{ color: 'var(--white)' }}>{mail.to_email}</strong>{mail.company_name ? ` (${mail.company_name})` : ''} · from {mail.from_email || 'the mailbox'} · sent by {who(mail.created_by)}
        <br />{new Date(mail.sent_at).toLocaleString()} · {flowName(mail)} · {mail.source === 'server' ? 'sent from the server' : 'sent from a Raptor app'}
      </div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', margin: '8px 0' }}>
        <span style={{ ...small, color: TONE[opens.tone] }}>● {opens.text}</span>
        {mail.replied_at && <span style={{ ...small, color: TONE.good }}>● Replied</span>}
        {mail.bounced_at && <span style={{ ...small, color: 'var(--red)' }}>● Bounced</span>}
        {mail.contact_id && <Link to={`/crm/contacts?open=${mail.contact_id}`} style={{ ...small, color: 'var(--purple)' }}>Open the contact</Link>}
      </div>
      <div dir="auto" style={{ ...text, borderTop: '1px solid var(--border)', borderBottom: '1px solid var(--border)', padding: '10px 0', margin: '6px 0' }}>{mail.body || 'No text was kept for this mail.'}</div>

      <div style={{ ...small, marginTop: 8 }}><strong style={{ color: 'var(--white)' }}>What happened</strong></div>
      {timeline(mail, events).map((t, i) => (
        <div key={`${t.at}-${i}`} style={{ ...small, color: t.kind === 'auto' ? TONE.warn : t.kind === 'bounce' ? 'var(--red)' : 'var(--dim)' }}>{new Date(t.at).toLocaleString()}: {t.text}</div>
      ))}
      {mail.tracking && mail.opens === 0 && mail.early_opens === 0 && <div style={small}>No opening counted yet. (A mail app that blocks pictures never reports one.)</div>}
      {mail.tracking && <div style={{ ...small, fontSize: '0.66rem' }}>Opens are estimates: some mail apps load pictures ahead of time, and some block them.</div>}

      <div style={{ ...small, marginTop: 10 }}><strong style={{ color: 'var(--white)' }}>Labels</strong></div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
        {(mail.labels || []).map((l) => (
          <span key={l} style={{ border: '1px solid var(--border)', borderRadius: 12, padding: '0.1rem 0.5rem', fontSize: '0.72rem', color: 'var(--white)' }}>
            {l} <button type="button" aria-label={`Remove the label ${l}`} onClick={() => labels(mail.labels.filter((x) => x !== l))} style={{ background: 'none', border: 'none', color: 'var(--dim)', cursor: 'pointer' }}>×</button>
          </span>
        ))}
        {mail.labels.length < MAX_LABELS && (
          <form onSubmit={(e) => { e.preventDefault(); if (typed.trim()) { labels([...mail.labels, typed]); setTyped(''); } }} style={{ display: 'flex', gap: 4 }}>
            <input list="mail-label-choices" aria-label="Add a label" placeholder="Add a label" value={typed} onChange={(e) => setTyped(e.target.value)} maxLength={30} style={{ ...fieldInputStyle, width: 140, marginBottom: 0, padding: '0.25rem 0.5rem', fontSize: '0.74rem' }} />
            <datalist id="mail-label-choices">{labelChoices.filter((l) => !mail.labels.includes(l)).map((l) => <option key={l} value={l} />)}</datalist>
            <button type="submit" style={toolBtnStyle}>Add</button>
          </form>
        )}
      </div>
      {error && <div role="alert" style={{ ...small, color: 'var(--red)' }}>{error}</div>}
    </div>
  );
}

export default function CrmMail() {
  const { user } = useAuth();
  const { isOwner, isAdmin } = useOrg();
  const { entries } = useDirectory();
  const narrow = useNarrow();
  const [installed, setInstalled] = useState(true);
  const [settings, setSettings] = useState<MailSettings | null>(null);
  const [stats, setStats] = useState<MailStats | null>(null);
  const [query, setQuery] = useState<MailQuery>(DEFAULT_QUERY);
  const [typed, setTyped] = useState('');
  const [team, setTeam] = useState('');
  const [person, setPerson] = useState('');
  const [rows, setRows] = useState<MailRow[] | null>(null);
  const [more, setMore] = useState(false);
  const [openId, setOpenId] = useState('');
  const [error, setError] = useState('');
  const manage = isOwner || isAdmin;

  // the search waits until the person stops typing
  useEffect(() => { const t = setTimeout(() => setQuery((q) => (q.search === typed ? q : { ...q, search: typed, limit: PAGE })), 350); return () => clearTimeout(t); }, [typed]);

  // who is asked about: one person, or a manager's whole team
  const senders = useMemo(() => (person ? [person] : team ? teamIds(entries, team) : null), [person, team, entries]);
  const effective = useMemo(() => ({ ...query, senders }), [query, senders]);

  const refresh = useCallback(async (q: MailQuery) => {
    setError('');
    try {
      const { installed: ok, settings: s } = await loadSettings();
      setInstalled(ok); setSettings(s);
      if (!ok) { setRows([]); return; }
      const [list, numbers] = await Promise.all([loadMail(q), loadStats(q.days)]);
      setRows(list.rows); setMore(list.more); setStats(numbers);
    } catch (e: any) { setRows([]); setError(e.message || 'Could not load the mail.'); }
  }, []);
  useEffect(() => { refresh(effective); }, [refresh, effective]);

  const names = useMemberLabels([...(rows || []).map((r) => r.created_by), ...(stats?.by_sender || []).map((s) => s.user_id)]);
  const who = (id: string | null) => (!id ? 'a teammate' : id === user?.id ? 'me' : names[id] ? shortName(names[id]) : 'a teammate');
  const picked = (rows || []).find((r) => r.id === openId) || null;
  const patch = (id: string, p: Partial<MailRow>) => setRows((all) => (all || []).map((r) => (r.id === id ? { ...r, ...p } : r)));
  const set = (p: Partial<MailQuery>) => setQuery((q) => ({ ...q, ...p, limit: PAGE }));
  const folder = (f: Folder) => set({ folder: f });
  const managers = managersOf(entries);
  const flows = Object.keys(FLOW_NAMES);

  if (!installed) {
    return <div style={card}><div style={small}>The company mail inbox needs a database update first: run <b>{MAIL_SQL}</b> in Supabase.</div></div>;
  }
  const off = settings && !settings.enabled;

  return (
    <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', gap: 10, overflowY: 'auto' }}>
      {manage && settings && <Switches settings={settings} onSaved={(s) => { setSettings(s); refresh(effective); }} />}
      {off && (
        <div style={card}><div style={small}>
          {manage ? 'Sharing is off, so nothing is stored here yet. Switch it on above.' : 'The company inbox is switched off. An owner or admin can switch it on here.'}
        </div></div>
      )}

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <StatCard label="Sent" value={stats?.sent ?? '…'} on={query.folder === 'all'} onClick={() => folder('all')} />
        <StatCard label="Opened" value={stats?.opened ?? '…'} hint={stats && stats.tracked ? `of ${stats.tracked} tracked` : undefined} on={query.folder === 'opened'} onClick={() => folder('opened')} />
        <StatCard label="Not opened" value={stats?.not_opened ?? '…'} on={query.folder === 'not_opened'} onClick={() => folder('not_opened')} />
        <StatCard label="Replied" value={stats?.replied ?? '…'} on={query.folder === 'replied'} onClick={() => folder('replied')} />
        <StatCard label="Bounced" value={stats?.bounced ?? '…'} on={query.folder === 'bounced'} onClick={() => folder('bounced')} />
        <StatCard label="Not tracked" value={stats?.untracked ?? '…'} hint="no picture in them" on={query.folder === 'untracked'} onClick={() => folder('untracked')} />
      </div>

      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
        <input aria-label="Search the mail" placeholder="Search subject, person, company or words" value={typed} onChange={(e) => setTyped(e.target.value)} style={{ ...fieldInputStyle, width: 260, marginBottom: 0 }} />
        <select aria-label="Period" value={query.days} onChange={(e) => set({ days: Number(e.target.value) })} style={{ ...fieldInputStyle, width: 'auto', marginBottom: 0 }}>
          {PERIODS.map(([d, label]) => <option key={d} value={d}>{label}</option>)}
        </select>
        <select aria-label="Folder" value={query.folder} onChange={(e) => folder(e.target.value as Folder)} style={{ ...fieldInputStyle, width: 'auto', marginBottom: 0 }}>
          {FOLDERS.map(([f, label]) => <option key={f} value={f}>{label}</option>)}
        </select>
        {managers.length > 0 && (
          <select aria-label="Team" value={team} onChange={(e) => { setTeam(e.target.value); setPerson(''); }} style={{ ...fieldInputStyle, width: 'auto', marginBottom: 0 }}>
            <option value="">Every team</option>
            {managers.map((m) => <option key={m.user_id} value={m.user_id}>{m.is_me ? 'My team' : `${shortName(m.email)}’s team`}</option>)}
          </select>
        )}
        <select aria-label="Person" value={person} onChange={(e) => { setPerson(e.target.value); setTeam(''); }} style={{ ...fieldInputStyle, width: 'auto', marginBottom: 0 }}>
          <option value="">Everyone I can see</option>
          {entries.map((e) => <option key={e.user_id} value={e.user_id}>{e.is_me ? 'Me' : shortName(e.email)}</option>)}
        </select>
        <select aria-label="Sent by" value={query.flow} onChange={(e) => set({ flow: e.target.value })} style={{ ...fieldInputStyle, width: 'auto', marginBottom: 0 }}>
          <option value="">Every kind of mail</option>
          {flows.map((f) => <option key={f} value={f}>{FLOW_NAMES[f]}</option>)}
        </select>
        <select aria-label="Label" value={query.label} onChange={(e) => set({ label: e.target.value })} style={{ ...fieldInputStyle, width: 'auto', marginBottom: 0 }}>
          <option value="">Every label</option>
          {allLabels(rows || []).concat(query.label && !allLabels(rows || []).includes(query.label) ? [query.label] : []).map((l) => <option key={l} value={l}>{l}</option>)}
        </select>
        <button type="button" style={toolBtnStyle} onClick={() => refresh(effective)}>Refresh</button>
      </div>

      {stats && stats.by_sender.length > 1 && (
        <div style={{ ...small, display: 'flex', gap: 10, flexWrap: 'wrap' }} data-testid="by-sender">
          {stats.by_sender.slice(0, 12).map((s) => (
            <button key={s.user_id || 'x'} type="button" onClick={() => { if (s.user_id) { setPerson(s.user_id); setTeam(''); } }} style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', ...small }}>
              <strong style={{ color: 'var(--white)' }}>{who(s.user_id)}</strong>: {s.sent} sent, {s.opened} opened, {s.replied} replied
            </button>
          ))}
        </div>
      )}
      {error && <div role="alert" style={{ ...small, color: 'var(--red)' }}>{error}</div>}

      <div style={{ display: 'grid', gap: 10, gridTemplateColumns: narrow ? '1fr' : 'minmax(320px, 1fr) minmax(340px, 1.3fr)', alignItems: 'start' }}>
        {(!narrow || !picked) && (
          <div style={{ ...card, padding: 0, overflow: 'hidden' }}>
            {rows === null && <div style={{ ...small, padding: 12 }}>Loading…</div>}
            {rows !== null && rows.length === 0 && <div style={{ ...small, padding: 12 }}>{off ? 'Nothing is stored yet.' : 'No mail matches. Mail appears here as the company’s Raptor apps send it.'}</div>}
            {(rows || []).map((m) => {
              const o = opensText(m);
              const on = m.id === openId;
              return (
                <button key={m.id} type="button" onClick={() => setOpenId(m.id)} aria-current={on}
                  style={{ display: 'block', width: '100%', textAlign: 'left', cursor: 'pointer', background: on ? 'rgba(168,85,247,0.12)' : 'transparent', border: 'none', borderBottom: '1px solid var(--border)', padding: '0.55rem 0.8rem' }}>
                  <span style={{ display: 'flex', gap: 6, alignItems: 'baseline' }}>
                    <span style={{ ...text, fontWeight: 600, flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.starred ? '★ ' : ''}{m.company_name || m.to_email}</span>
                    <span style={{ ...small, whiteSpace: 'nowrap' }}>{relativeTime(m.sent_at)}</span>
                  </span>
                  <span dir="auto" style={{ ...text, display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{m.subject || '(no subject)'} <span style={{ color: 'var(--dim)' }}>— {snippet(m.body, 70)}</span></span>
                  <span style={{ ...small, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <span>{who(m.created_by)} → {m.to_email}</span>
                    <span style={{ color: TONE[o.tone] }}>{o.text}</span>
                    {m.replied_at && <span style={{ color: TONE.good }}>Replied</span>}
                    {m.bounced_at && <span style={{ color: 'var(--red)' }}>Bounced</span>}
                    {m.labels.map((l) => <span key={l} style={{ border: '1px solid var(--border)', borderRadius: 10, padding: '0 0.4rem' }}>{l}</span>)}
                  </span>
                </button>
              );
            })}
            {more && <button type="button" style={{ ...toolBtnStyle, margin: 8 }} onClick={() => setQuery((q) => ({ ...q, limit: q.limit + PAGE }))}>Show more</button>}
          </div>
        )}
        {picked ? (
          <Reading mail={picked} who={who} onBack={narrow ? () => setOpenId('') : undefined} onChanged={(p) => patch(picked.id, p)} labelChoices={allLabels(rows || [])} />
        ) : !narrow && <div style={card}><div style={small}>Choose a mail to read it, see who opened it and how many times, and label it.</div></div>}
      </div>
    </div>
  );
}
