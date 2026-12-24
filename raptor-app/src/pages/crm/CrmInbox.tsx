import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../../lib/supabaseClient';
import { isNotInstalled } from '../../lib/dbMissing';
import { INBOX_SQL, INTENT_NAMES, inboxList, mailDraft, type InboxView, type ReplyNote, type TeamReply } from '../../lib/teamInbox';
import { useAuth } from '../../hooks/AuthContext';
import { useDirectory, useMemberLabels } from '../../hooks/useDirectory';
import { shortName } from '../../lib/team';
import { relativeTime } from '../../lib/crmHelpers';
import { useNarrow } from '../../hooks/useNarrow';
import Icon from '../../components/crm/Icon';
import { Avatar, Empty, Loading, Pill, Segmented, type Tone } from '../../components/crm/ui';

// CRM > Team inbox: replies to outreach, shared by the PC app of whoever switched it on.

const TONES: Record<string, Tone> = { meeting_request: 'good', interested: 'good', question: 'info', objection: 'warn', not_interested: 'bad', unsubscribe: 'bad' };
const VIEWS: Array<[InboxView, string]> = [['open', 'Open'], ['mine', 'Mine'], ['unassigned', 'Unassigned'], ['done', 'Done']];
const SHOWN = 50;

function Notes({ replyId, who }: { replyId: string; who: (id: string | null) => string }) {
  const [notes, setNotes] = useState<ReplyNote[]>([]);
  const [typed, setTyped] = useState('');
  const [error, setError] = useState('');
  const load = useCallback(() => Promise.resolve(supabase.from('team_reply_notes').select('*').eq('reply_id', replyId).order('created_at', { ascending: true }))
    .then((r) => { if (r.error) setError(r.error.message); else setNotes((r.data || []) as ReplyNote[]); }), [replyId]);
  useEffect(() => { load(); }, [load]);
  const add = async () => {
    if (!typed.trim()) return;
    setError('');
    const { error: failed } = await supabase.from('team_reply_notes').insert({ reply_id: replyId, body: typed.trim().slice(0, 2000) });
    if (failed) { setError(failed.message); return; }
    setTyped('');
    load();
  };
  return (
    <div style={{ marginTop: 18 }}>
      <h3 className="cx-h3" style={{ marginBottom: 6 }}>Notes for the team</h3>
      {notes.map((n) => <div key={n.id} className="cx-row"><Avatar name={who(n.created_by)} size={24} /><div className="main"><div className="d">{who(n.created_by)} · {relativeTime(n.created_at)}</div><div dir="auto">{n.body}</div></div></div>)}
      <form onSubmit={(e) => { e.preventDefault(); add(); }} style={{ display: 'flex', gap: 8, marginTop: 8 }}>
        <input className="cx-input" aria-label="Add a note for the team" placeholder="The customer does not see this" value={typed} onChange={(e) => setTyped(e.target.value)} style={{ flex: 1, minWidth: 0 }} />
        <button type="submit" className="cx-btn" disabled={!typed.trim()}>Add note</button>
      </form>
      {error && <div role="alert" className="cx-error" style={{ marginTop: 8 }}>{error}</div>}
    </div>
  );
}

export default function CrmInbox() {
  const { user } = useAuth();
  const { entries } = useDirectory();
  const narrow = useNarrow();
  const [rows, setRows] = useState<TeamReply[] | null>(null);
  const [installed, setInstalled] = useState(true);
  const [view, setView] = useState<InboxView>('open');
  const [openId, setOpenId] = useState('');
  const [error, setError] = useState('');
  const [shown, setShown] = useState(SHOWN);

  const load = useCallback(async () => {
    // everything still open, and the most recently finished
    const [open, done] = await Promise.all([
      supabase.from('team_replies').select('*').eq('status', 'open').order('received_at', { ascending: false }).limit(1000),
      supabase.from('team_replies').select('*').eq('status', 'done').order('handled_at', { ascending: false }).limit(200),
    ]);
    const failed = open.error || done.error;
    if (failed) {
      if (isNotInstalled(failed)) setInstalled(false); else setError(failed.message);
      setRows([]);
      return;
    }
    setRows([...(open.data || []), ...(done.data || [])] as TeamReply[]);
  }, []);
  useEffect(() => { load(); }, [load]);

  const names = useMemberLabels((rows || []).flatMap((r) => [r.created_by, r.assignee_id, r.handled_by]));
  const who = (id: string | null) => (!id ? '—' : id === user?.id ? 'me' : names[id] ? shortName(names[id]) : 'a teammate');

  const change = async (reply: TeamReply, patch: Partial<Pick<TeamReply, 'status' | 'assignee_id'>>) => {
    setError('');
    const { data, error: failed } = await supabase.from('team_replies').update(patch).eq('id', reply.id).select('id');
    if (failed) setError(failed.message);
    else if (!data?.length) setError('You may not change this reply.');
    load();
  };

  if (!installed) return <div className="cx-panel cx-lead">The team inbox needs a database update first: run <b>{INBOX_SQL}</b> in Supabase.</div>;
  const list = inboxList(rows || [], view, user?.id);
  const r = list.find((x) => x.id === openId) || null;
  const tone = (intent: string): Tone => TONES[intent] ?? '';

  return (
    <div>
      <div className="crm-bar">
        <Segmented label="Which replies" value={view} onChange={(v) => { setView(v); setShown(SHOWN); }} choices={VIEWS.map(([key, label]) => ({ key, label, count: rows ? inboxList(rows, key, user?.id).length : undefined }))} />
        <button type="button" className="cx-btn cx-push" onClick={load}><Icon name="history" />Refresh</button>
      </div>
      {error && <div role="alert" className="cx-error">{error}</div>}
      {rows === null && <Loading what="replies" />}
      {rows !== null && list.length === 0 && (
        <div className="cx-panel">
          <Empty title={view === 'open' ? 'No replies are waiting' : 'Nothing here'}>Replies appear when someone switches on “Share replies with the team inbox” in the Raptor PC app, under Email &gt; Mailbox.</Empty>
        </div>
      )}
      {list.length > 0 && (
        <div className={`cx-split${narrow ? ' one' : ''}`}>
          {(!narrow || !r) && (
            <div className="cx-list">
              {list.slice(0, shown).map((m) => (
                <button key={m.id} type="button" className="cx-mailrow" aria-current={openId === m.id} onClick={() => setOpenId(m.id)}>
                  <Avatar name={m.from_name || m.from_email} size={32} />
                  <span className="main">
                    <span className="l"><span className="n">{m.from_name || m.from_email}</span><span className="w" title={new Date(m.received_at).toLocaleString()}>{relativeTime(m.received_at)}</span></span>
                    {m.company_name && <span className="s d">{m.company_name}</span>}
                    <span className="s" dir="auto">{m.summary || m.subject}</span>
                    <span className="p"><Pill tone={tone(m.intent)}>{INTENT_NAMES[m.intent] || 'Not sorted'}</Pill>{m.assignee_id ? `With ${who(m.assignee_id)}` : m.status === 'done' ? (m.handled_by ? `Done by ${who(m.handled_by)}` : 'Done') : 'Nobody has it yet'}</span>
                  </span>
                </button>
              ))}
              {list.length > shown && <div style={{ padding: 10 }}><button type="button" className="cx-btn" onClick={() => setShown(shown + SHOWN)}>Show more</button></div>}
            </div>
          )}
          {r ? (
            <div className="cx-panel cx-read">
              {narrow && <button type="button" className="cx-btn small" style={{ marginBottom: 12 }} onClick={() => setOpenId('')}><Icon name="left" />Back to the list</button>}
              <h2 dir="auto">{r.subject || '(no subject)'}</h2>
              <div className="cx-row" style={{ paddingBottom: 0 }}>
                <Avatar name={r.from_name || r.from_email} size={34} />
                <div className="main"><div className="t">{r.from_name || r.from_email}{r.company_name ? `, ${r.company_name}` : ''}</div><div className="d">{r.from_email} · {new Date(r.received_at).toLocaleString()} · came to {r.created_by === user?.id ? 'my' : `${who(r.created_by)}’s`} mailbox</div></div>
                <Pill tone={tone(r.intent)}>{INTENT_NAMES[r.intent] || 'Not sorted'}</Pill>
              </div>
              <div dir="auto" className="words">{r.body || 'No text.'}</div>
              {r.draft && <><h3 className="cx-h3" style={{ marginBottom: 6 }}>Suggested answer</h3><p className="cx-note" style={{ marginBottom: 8 }}>Check it before sending.</p><div dir="auto" className="draft">{r.draft}</div></>}
              <div className="acts">
                <a href={mailDraft(r)} className="cx-btn primary"><Icon name="mail" />Answer in my mail program</a>
                <select className="cx-input" aria-label="Assigned to" value={r.assignee_id || ''} onChange={(e) => change(r, { assignee_id: e.target.value || null })}>
                  <option value="">Nobody</option>
                  {entries.map((e) => <option key={e.user_id} value={e.user_id}>{e.is_me ? 'Me' : shortName(e.email)}</option>)}
                </select>
                <button type="button" className="cx-btn" onClick={() => change(r, { status: r.status === 'open' ? 'done' : 'open' })}>{r.status === 'open' ? <><Icon name="check" />Mark done</> : 'Reopen'}</button>
              </div>
              <p className="cx-note" style={{ margin: '10px 0 0' }}>The person whose mailbox received it can also answer from the PC app, which keeps the email thread.</p>
              <Notes key={r.id} replyId={r.id} who={who} />
            </div>
          ) : !narrow && <div className="cx-panel cx-read"><Empty icon="mail" title="Choose a reply to read it" /></div>}
        </div>
      )}
    </div>
  );
}
