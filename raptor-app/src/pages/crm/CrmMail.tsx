import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../hooks/AuthContext';
import { useOrg } from '../../hooks/OrgContext';
import { useDirectory, useMemberLabels } from '../../hooks/useDirectory';
import { shortName } from '../../lib/team';
import { relativeTime } from '../../lib/crmHelpers';
import { useNarrow } from '../../hooks/useNarrow';
import Icon from '../../components/crm/Icon';
import { Avatar, Empty, Loading, Pill, SearchBox, type Tone } from '../../components/crm/ui';
import {
  DEFAULT_QUERY, FLOW_NAMES, FOLDERS, MAIL_SQL, MAX_LABELS, PAGE, PERIODS, allLabels, cleanLabels, flowName, loadEvents, loadMail, loadSettings, loadStats, managersOf, opensText,
  saveLabels, saveSettings, saveStar, snippet, teamIds, timeline, type Folder, type MailEvent, type MailQuery, type MailRow, type MailSettings, type MailStats,
} from '../../lib/companyMail';

// CRM > Company mail: every email the company sends through Raptor, in one inbox. Who may see a mail is decided by the database (the sender, their managers, owners and
// admins, and anyone who may see the contact), so this screen simply shows what it is given.

const TONE: Record<string, Tone> = { good: 'good', warn: 'warn', dim: '' };

function Switches({ settings, onSaved }: { settings: MailSettings; onSaved: (s: MailSettings) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const save = async (enabled: boolean, track: boolean) => {
    setBusy(true); setError('');
    try { onSaved(await saveSettings(enabled, track)); } catch (e: any) { setError(e.message || 'Could not save.'); }
    setBusy(false);
  };
  const line = (title: string, on: boolean, disabled: boolean, flip: (v: boolean) => void, words: string) => (
    <label className="cx-row" style={{ alignItems: 'flex-start', cursor: disabled ? 'default' : 'pointer', opacity: disabled && !busy ? 0.55 : 1 }}>
      <span className="cx-switch"><input type="checkbox" role="switch" checked={on} disabled={disabled} onChange={(e) => flip(e.target.checked)} /></span>
      <span className="main"><span className="t" style={{ display: 'block' }}>{title}</span><span className="d" style={{ display: 'block', maxWidth: 760 }}>{words}</span></span>
    </label>
  );
  return (
    <div className="cx-panel" style={{ paddingTop: 6, paddingBottom: 6 }}>
      {line('Share the mail we send in this company inbox', settings.enabled, busy, (v) => save(v, settings.track_opens),
        'Each Raptor app (and the server) then copies what it sends from now on: who it went to, the subject, the words and the time. Nothing sent before you switch this on is copied. People who send mail see this setting.')}
      {line('Count opens', settings.track_opens, busy || !settings.enabled, (v) => save(settings.enabled, v),
        'Mail goes out with a tiny invisible picture; loading it counts as an opening. Mail the Raptor app writes as plain text then goes out as text plus an HTML copy of the same words. Counts are estimates: some mail apps load pictures ahead of time and some block them.')}
      {error && <div role="alert" className="cx-error">{error}</div>}
    </div>
  );
}

function Figure({ label, value, hint, on, onClick }: { label: string; value: number | string; hint?: string; on?: boolean; onClick: () => void }) {
  return <button type="button" onClick={onClick} aria-pressed={on}><div className="l">{label}</div><div className="n">{value}</div>{hint && <div className="s">{hint}</div>}</button>;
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
    <div className="cx-panel cx-read">
      {onBack && <button type="button" className="cx-btn small" style={{ marginBottom: 12 }} onClick={onBack}><Icon name="left" />Back to the list</button>}
      <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
        <h2 dir="auto" style={{ flex: 1 }}>{mail.subject || '(no subject)'}</h2>
        <button type="button" className="cx-btn plain icon small" aria-label={mail.starred ? 'Remove the star' : 'Star this mail'} title={mail.starred ? 'Remove the star' : 'Star this mail'} aria-pressed={mail.starred} onClick={star}
          style={mail.starred ? { color: 'var(--amber)' } : undefined}><Icon name="star" /></button>
      </div>
      <div className="cx-row" style={{ paddingBottom: 0 }}>
        <Avatar name={mail.company_name || mail.to_email} size={34} square={!!mail.company_name} />
        <div className="main"><div className="t">To {mail.to_email}{mail.company_name ? `, ${mail.company_name}` : ''}</div>
          <div className="d">Sent by {who(mail.created_by)} from {mail.from_email || 'the mailbox'} · {new Date(mail.sent_at).toLocaleString()} · {flowName(mail)}, {mail.source === 'server' ? 'from the server' : 'from a Raptor app'}</div></div>
      </div>
      <div className="acts" style={{ marginTop: 12 }}>
        <Pill tone={TONE[opens.tone]}>{opens.text}</Pill>
        {mail.replied_at && <Pill tone="good">Replied</Pill>}
        {mail.bounced_at && <Pill tone="bad">Bounced</Pill>}
        {mail.contact_id && <Link to={`/crm/contacts?open=${mail.contact_id}`} className="cx-link">Open the contact</Link>}
      </div>
      <div dir="auto" className="words">{mail.body || 'No text was kept for this mail.'}</div>

      <h3 className="cx-h3" style={{ marginBottom: 4 }}>What happened</h3>
      {timeline(mail, events).map((t, i) => (
        <div key={`${t.at}-${i}`} className="cx-row" style={{ padding: '7px 0' }}><span className={`main${t.kind === 'bounce' ? ' late' : t.kind === 'auto' ? ' soon' : ''}`}>{t.text}</span><span className="r">{new Date(t.at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}</span></div>
      ))}
      {mail.tracking && <p className="cx-note" style={{ margin: '6px 0 0' }}>{mail.opens === 0 && mail.early_opens === 0 ? 'No opening counted yet. A mail app that blocks pictures never reports one.' : 'Opens are estimates: some mail apps load pictures ahead of time, and some block them.'}</p>}

      <h3 className="cx-h3" style={{ margin: '18px 0 8px' }}>Labels</h3>
      <div className="acts">
        {(mail.labels || []).map((l) => (
          <span key={l} className="cx-tag">{l}<button type="button" className="cx-link" aria-label={`Remove the label ${l}`} onClick={() => labels(mail.labels.filter((x) => x !== l))} style={{ display: 'inline-flex' }}><Icon name="close" size={12} /></button></span>
        ))}
        {mail.labels.length < MAX_LABELS && (
          <form onSubmit={(e) => { e.preventDefault(); if (typed.trim()) { labels([...mail.labels, typed]); setTyped(''); } }} style={{ display: 'flex', gap: 6 }}>
            <input className="cx-input" list="mail-label-choices" aria-label="Add a label" placeholder="Add a label" value={typed} onChange={(e) => setTyped(e.target.value)} maxLength={30} style={{ width: 150 }} />
            <datalist id="mail-label-choices">{labelChoices.filter((l) => !mail.labels.includes(l)).map((l) => <option key={l} value={l} />)}</datalist>
            <button type="submit" className="cx-btn" disabled={!typed.trim()}>Add</button>
          </form>
        )}
      </div>
      {error && <div role="alert" className="cx-error" style={{ marginTop: 10 }}>{error}</div>}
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
  const [showSettings, setShowSettings] = useState(false);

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

  if (!installed) return <div className="cx-panel cx-lead">The company mail inbox needs a database update first: run <b>{MAIL_SQL}</b> in Supabase.</div>;
  const off = settings && !settings.enabled;
  const labelNames = allLabels(rows || []);
  if (query.label && !labelNames.includes(query.label)) labelNames.push(query.label);

  return (
    <div>
      {manage && settings && (off || showSettings) && <Switches settings={settings} onSaved={(s) => { setSettings(s); setShowSettings(true); refresh(effective); }} />}
      {off && <p className="cx-note">{manage ? 'Sharing is off, so nothing is stored here yet. Switch it on above.' : 'The company inbox is switched off. An owner or admin can switch it on here.'}</p>}

      <div className="cx-figs tight">
        <Figure label="Sent" value={stats?.sent ?? '…'} on={query.folder === 'all'} onClick={() => folder('all')} />
        <Figure label="Opened" value={stats?.opened ?? '…'} hint={stats && stats.tracked ? `of ${stats.tracked} tracked` : undefined} on={query.folder === 'opened'} onClick={() => folder('opened')} />
        <Figure label="Not opened" value={stats?.not_opened ?? '…'} on={query.folder === 'not_opened'} onClick={() => folder('not_opened')} />
        <Figure label="Replied" value={stats?.replied ?? '…'} on={query.folder === 'replied'} onClick={() => folder('replied')} />
        <Figure label="Bounced" value={stats?.bounced ?? '…'} on={query.folder === 'bounced'} onClick={() => folder('bounced')} />
        <Figure label="Not tracked" value={stats?.untracked ?? '…'} hint="no picture in them" on={query.folder === 'untracked'} onClick={() => folder('untracked')} />
      </div>

      <div className="crm-bar">
        <SearchBox value={typed} onChange={setTyped} placeholder="Search subject, person or words…" />
        <select aria-label="Period" value={query.days} onChange={(e) => set({ days: Number(e.target.value) })}>
          {PERIODS.map(([d, label]) => <option key={d} value={d}>{label}</option>)}
        </select>
        <select aria-label="Folder" value={query.folder} onChange={(e) => folder(e.target.value as Folder)}>
          {FOLDERS.map(([f, label]) => <option key={f} value={f}>{label}</option>)}
        </select>
        {managers.length > 0 && (
          <select aria-label="Team" value={team} onChange={(e) => { setTeam(e.target.value); setPerson(''); }}>
            <option value="">Every team</option>
            {managers.map((m) => <option key={m.user_id} value={m.user_id}>{m.is_me ? 'My team' : `${shortName(m.email)}’s team`}</option>)}
          </select>
        )}
        <select aria-label="Person" value={person} onChange={(e) => { setPerson(e.target.value); setTeam(''); }}>
          <option value="">Everyone I can see</option>
          {entries.map((e) => <option key={e.user_id} value={e.user_id}>{e.is_me ? 'Me' : shortName(e.email)}</option>)}
        </select>
        <select aria-label="Sent by" value={query.flow} onChange={(e) => set({ flow: e.target.value })}>
          <option value="">Every kind of mail</option>
          {flows.map((f) => <option key={f} value={f}>{FLOW_NAMES[f]}</option>)}
        </select>
        <select aria-label="Label" value={query.label} onChange={(e) => set({ label: e.target.value })}>
          <option value="">Every label</option>
          {labelNames.map((l) => <option key={l} value={l}>{l}</option>)}
        </select>
        <span className="cx-push" style={{ display: 'inline-flex', gap: 8 }}>
          <button type="button" className="cx-btn icon" aria-label="Refresh" title="Refresh" onClick={() => refresh(effective)}><Icon name="history" /></button>
          {manage && settings && !off && <button type="button" className={`cx-btn icon${showSettings ? ' on' : ''}`} aria-label="Sharing settings" title="Sharing settings" aria-pressed={showSettings} onClick={() => setShowSettings(!showSettings)}><Icon name="settings" /></button>}
        </span>
      </div>

      {stats && stats.by_sender.length > 1 && (
        <div className="cx-totals" data-testid="by-sender">
          {stats.by_sender.slice(0, 12).map((s) => (
            <button key={s.user_id || 'x'} type="button" className="cx-link" style={{ color: 'var(--dim)' }} onClick={() => { if (s.user_id) { setPerson(s.user_id); setTeam(''); } }}>
              <strong style={{ color: 'var(--white)', fontWeight: 600 }}>{who(s.user_id)}</strong>: {s.sent} sent, {s.opened} opened, {s.replied} replied
            </button>
          ))}
        </div>
      )}
      {error && <div role="alert" className="cx-error">{error}</div>}
      {rows === null && <Loading what="mail" />}

      {rows !== null && (
        <div className={`cx-split${narrow ? ' one' : ''}`}>
          {(!narrow || !picked) && (
            <div className="cx-list">
              {rows.length === 0 && <Empty icon="mail" title={off ? 'Nothing is stored yet' : 'No mail matches'}>{off ? '' : 'Mail appears here as the company’s Raptor apps send it.'}</Empty>}
              {rows.map((m) => {
                const o = opensText(m);
                return (
                  <button key={m.id} type="button" className="cx-mailrow" onClick={() => setOpenId(m.id)} aria-current={m.id === openId}>
                    <Avatar name={m.company_name || m.to_email} size={32} square={!!m.company_name} />
                    <span className="main">
                      <span className="l"><span className="n">{m.company_name || m.to_email}</span>{m.starred && <span style={{ color: 'var(--amber)', display: 'inline-flex', alignSelf: 'center' }}><Icon name="star" size={13} /></span>}<span className="w">{relativeTime(m.sent_at)}</span></span>
                      <span dir="auto" className="s">{m.subject || '(no subject)'}</span>
                      <span dir="auto" className="s d">{snippet(m.body, 90)}</span>
                      <span className="p">
                        <Pill tone={TONE[o.tone]}>{o.text}</Pill>
                        {m.replied_at && <Pill tone="good">Replied</Pill>}
                        {m.bounced_at && <Pill tone="bad">Bounced</Pill>}
                        {m.labels.map((l) => <span key={l} className="cx-tag">{l}</span>)}
                        <span>by {who(m.created_by)}</span>
                      </span>
                    </span>
                  </button>
                );
              })}
              {more && <div style={{ padding: 10 }}><button type="button" className="cx-btn" onClick={() => setQuery((q) => ({ ...q, limit: q.limit + PAGE }))}>Show more</button></div>}
            </div>
          )}
          {picked ? (
            <Reading mail={picked} who={who} onBack={narrow ? () => setOpenId('') : undefined} onChanged={(p) => patch(picked.id, p)} labelChoices={labelNames} />
          ) : !narrow && <div className="cx-panel cx-read"><Empty icon="mail" title="Choose a mail to read it">You also see who opened it and how many times, and can label it.</Empty></div>}
        </div>
      )}
    </div>
  );
}
